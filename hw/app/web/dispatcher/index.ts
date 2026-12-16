// web/dispatcher/index.ts — SiteGate Outbox Dispatcher (block B06)
//
// G4 · claim order urgent 4 : normal 1 (FOR UPDATE SKIP LOCKED, serialized by dispatcher_state row lock)
// G5 · at most 3 sends per item, then ERROR (no 4th attempt) · timeout 60 s per send
// G6 · not decided here (POST /api/submit), but PROCESSING rows still count in P_q until finished
// Telemetry · X-Upstream / X-Request-Id stored as received · per-upstream stats in table `telemetry`
//
// Runs inside the `web` process (no extra service). Start once from Next.js instrumentation:
//   if (process.env.NEXT_RUNTIME === 'nodejs') {
//     const { startDispatcher } = await import('./dispatcher/index.ts');
//     startDispatcher();
//   }
//
// Environment: DATABASE_URL · AI_BASE_URL (http://nginx:8080) · AI_API_KEY · UPLOAD_DIR (relative
// storage_path base, default /data/uploads) · DISPATCHER_WORKERS (4) · DISPATCHER_IDLE_MS (200)
// · DISPATCHER_ENABLED (set 0 to disable).
//
// Self-test for G4 + G5 (no DB, no network, no deps; Node >= 22.6):
//   node --experimental-strip-types -e "import('./web/dispatcher/index.ts').then(m=>m.runSelfTest()).then(r=>process.exit(r.failed?1:0))"
//
// Only erasable TypeScript syntax is used (no enum/namespace/parameter properties).

import {
  ATTEMPT_TIMEOUT_MS,
  MAX_ATTEMPTS,
  afterFailure,
  evaluateStatus,
  isAttemptSuccess,
  isValidAnswer,
  nextConsecutiveUrgent,
  nextPickKind,
  parseMockFilename,
} from '../lib/rules.ts';
import type { Answer, FinalStatus, Status } from '../lib/rules.ts';

declare const process: { env: Record<string, string | undefined> };

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

/** A row claimed for sending (status already PROCESSING, attempts already counted for this send). */
export interface ClaimedItem {
  id: string;
  filename: string;
  mime_type: string;
  storage_path: string;
  urgent: boolean;
  seq: number;
  attempts: number; // 1..3 = number of the send about to happen (= X-Attempt)
}

export interface Detection {
  cls: string;
  conf: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** Result of one POST /v1/detect. */
export interface AttemptResult {
  ok: boolean;
  httpStatus: number | null; // null = timeout / connect error / file read error
  elapsedMs: number;
  upstream: string | null; // X-Upstream exactly as received
  requestId: string | null; // X-Request-Id exactly as received
  answer?: Answer;
  detections?: Detection[];
  error?: string;
}

export interface SuccessRecord {
  status: Status;
  answer: Answer;
  detections: Detection[];
  upstream: string | null;
  requestId: string | null;
}

export type ClaimResult = ClaimedItem | null | 'paused';

/** Storage used by the dispatcher. PgStore = production, MemoryStore = unit tests. */
export interface DispatcherStore {
  /** Restart recovery: PROCESSING with attempts < 3 -> QUEUED (seq kept) · attempts = 3 -> ERROR. */
  recoverStale(): Promise<{ requeued: number; errored: number }>;
  /** G4 claim. Returns 'paused' when dispatcher_state.paused, null when nothing to claim. */
  claimNext(): Promise<ClaimResult>;
  /** Failed send `attempts - 1` recorded and attempts bumped to `attempts`. false = row vanished (reset). */
  recordRetry(id: string, attempts: number, failed: AttemptResult): Promise<boolean>;
  /** Third failure: status = original_status = ERROR. */
  recordError(id: string, failed: AttemptResult): Promise<boolean>;
  recordSuccess(id: string, rec: SuccessRecord): Promise<boolean>;
  /** §6.5: last address in X-Upstream = responder, earlier addresses = failed over. */
  recordTelemetry(upstreamHeader: string | null, httpStatus: number | null): Promise<void>;
}

export type FetchLike = (url: string, init: any) => Promise<{
  status: number;
  headers: { get(name: string): string | null };
  text(): Promise<string>;
}>;

export interface DispatcherDeps {
  store: DispatcherStore;
  baseUrl: string;
  apiKey: string;
  fetch: FetchLike;
  readFile: (storagePath: string) => Promise<Uint8Array>;
  timeoutMs: number;
  now: () => number;
  log: (msg: string) => void;
}

export type ItemOutcome = { id: string; status: FinalStatus | 'GONE'; attempts: number };

/* ------------------------------------------------------------------ */
/* Pure helpers                                                        */
/* ------------------------------------------------------------------ */

/** Splits NGINX `$upstream_addr` ("a:1, b:2" and "a:1 : b:2" for internal redirects). Drops "-" and group names. */
export function parseUpstreams(header: string | null | undefined): string[] {
  if (!header) return [];
  return header
    .split(/\s*,\s*|\s+:\s+/)
    .map((s) => s.trim())
    .filter((s) => s !== '' && s !== '-' && s.includes(':'));
}

const sanitizeHeader = (v: string | null | undefined): string | null => {
  if (v == null) return null;
  const t = v.trim();
  return t === '' ? null : t.slice(0, 500);
};

const INT32_MAX = 2_147_483_647;
const clampInt = (n: number) => Math.max(-INT32_MAX, Math.min(INT32_MAX, Math.round(n)));

/** Keeps only well-formed boxes that satisfy the detections table CHECKs. */
export function sanitizeDetections(raw: unknown): Detection[] {
  const boxes = (raw as { boxes?: unknown } | null)?.boxes;
  if (!Array.isArray(boxes)) return [];
  const out: Detection[] = [];
  for (const b of boxes.slice(0, 2000)) {
    if (!b || typeof b !== 'object') continue;
    const { cls, conf, xyxy } = b as { cls?: unknown; conf?: unknown; xyxy?: unknown };
    if (typeof cls !== 'string' || cls.trim() === '' || cls.length > 64) continue;
    if (typeof conf !== 'number' || !Number.isFinite(conf) || conf < 0 || conf > 1) continue;
    if (!Array.isArray(xyxy) || xyxy.length !== 4 || !xyxy.every((v) => typeof v === 'number' && Number.isFinite(v))) continue;
    const [a, b2, c, d] = (xyxy as number[]).map(clampInt);
    out.push({
      cls,
      conf: Math.round(conf * 10_000) / 10_000,
      x1: Math.min(a, c),
      y1: Math.min(b2, d),
      x2: Math.max(a, c),
      y2: Math.max(b2, d),
    });
  }
  return out;
}

const shortError = (e: unknown): string => {
  const err = e as { name?: string; message?: string; cause?: { code?: string; message?: string } };
  const cause = err?.cause?.code || err?.cause?.message;
  return `${err?.name ?? 'Error'}: ${err?.message ?? String(e)}${cause ? ` (${cause})` : ''}`.slice(0, 300);
};

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/* ------------------------------------------------------------------ */
/* One send · POST /v1/detect                                          */
/* ------------------------------------------------------------------ */

let warned401 = false;

export async function sendDetect(item: ClaimedItem, attempt: number, deps: DispatcherDeps): Promise<AttemptResult> {
  const fail = (partial: Partial<AttemptResult>, error: string): AttemptResult => ({
    ok: false,
    httpStatus: null,
    elapsedMs: 0,
    upstream: null,
    requestId: null,
    ...partial,
    error,
  });

  let bytes: Uint8Array;
  try {
    bytes = await deps.readFile(item.storage_path);
  } catch (e) {
    return fail({}, `file read failed: ${shortError(e)}`);
  }

  const form = new FormData();
  form.append('file', new Blob([bytes as any], { type: item.mime_type || 'application/octet-stream' }), item.filename);

  const controller = new AbortController();
  const started = deps.now();
  // G5: only a reply slower than the limit ("เกิน 60 วินาที") fails, so abort 1 ms after it.
  const timer = setTimeout(() => controller.abort(), deps.timeoutMs + 1);
  let httpStatus: number | null = null;
  let upstream: string | null = null;
  let requestId: string | null = null;
  let body = '';
  try {
    const res = await deps.fetch(`${deps.baseUrl}/v1/detect`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${deps.apiKey}`,
        'X-Attempt': String(attempt),
        'X-Item-Id': item.id,
      },
      body: form,
      signal: controller.signal,
    });
    httpStatus = res.status;
    upstream = sanitizeHeader(res.headers.get('x-upstream'));
    requestId = sanitizeHeader(res.headers.get('x-request-id'));
    body = await res.text(); // still under the same 60 s abort signal (counted until fully received)
  } catch (e) {
    const elapsedMs = deps.now() - started;
    const aborted = controller.signal.aborted;
    // Timeout -> X-Upstream / X-Request-Id stay empty (DESIGN §5.4)
    return fail(
      aborted ? { elapsedMs } : { elapsedMs, httpStatus, upstream, requestId },
      aborted ? `timeout after ${deps.timeoutMs} ms` : `request failed: ${shortError(e)}`,
    );
  } finally {
    clearTimeout(timer);
  }
  const elapsedMs = deps.now() - started;
  const base = { httpStatus, elapsedMs, upstream, requestId };

  if (httpStatus !== 200) {
    if (httpStatus === 401 && !warned401) {
      warned401 = true;
      deps.log('[dispatcher] upstream answered 401: check AI_API_KEY in .env (value not logged)');
    }
    return fail(base, `HTTP ${httpStatus}${body ? `: ${body.slice(0, 160).replace(/\s+/g, ' ')}` : ''}`);
  }
  if (!isAttemptSuccess(httpStatus, elapsedMs)) return fail(base, `timeout: answered after ${elapsedMs} ms`);

  let json: { answer?: unknown; raw?: unknown };
  try {
    json = JSON.parse(body);
  } catch {
    return fail(base, 'invalid JSON body');
  }
  const ans = json?.answer as Record<string, unknown> | undefined;
  if (!isValidAnswer(ans)) return fail(base, 'answer schema invalid (need P/NH/NM/NV integers 0-999)');
  const answer: Answer = { P: ans.P as number, NH: ans.NH as number, NM: ans.NM as number, NV: ans.NV as number };
  return { ok: true, ...base, answer, detections: sanitizeDetections(json.raw) };
}

/* ------------------------------------------------------------------ */
/* G5 · process one claimed item (≤ 3 sends)                           */
/* ------------------------------------------------------------------ */

export async function processItem(item: ClaimedItem, deps: DispatcherDeps): Promise<ItemOutcome> {
  const { store } = deps;
  let attempts = item.attempts;
  for (;;) {
    if (attempts < 1 || attempts > MAX_ATTEMPTS) throw new Error(`attempts out of range: ${attempts}`);
    const r = await sendDetect(item, attempts, deps);
    try {
      await store.recordTelemetry(r.upstream, r.httpStatus);
    } catch (e) {
      deps.log(`[dispatcher] telemetry update failed: ${shortError(e)}`);
    }

    if (r.ok && r.answer) {
      const status = evaluateStatus(r.answer);
      const kept = await store.recordSuccess(item.id, {
        status,
        answer: r.answer,
        detections: r.detections ?? [],
        upstream: r.upstream,
        requestId: r.requestId,
      });
      return { id: item.id, status: kept ? status : 'GONE', attempts };
    }

    if (afterFailure(attempts) === 'ERROR') {
      const kept = await store.recordError(item.id, r);
      deps.log(`[dispatcher] item ${item.id} ERROR after ${attempts} attempts: ${r.error}`);
      return { id: item.id, status: kept ? 'ERROR' : 'GONE', attempts };
    }
    attempts += 1;
    const kept = await store.recordRetry(item.id, attempts, r);
    if (!kept) return { id: item.id, status: 'GONE', attempts: attempts - 1 };
  }
}

/* ------------------------------------------------------------------ */
/* PostgreSQL store                                                    */
/* ------------------------------------------------------------------ */

interface PgClient {
  query(text: string, params?: unknown[]): Promise<{ rows: any[]; rowCount: number | null }>;
  release(err?: unknown): void;
}
export interface PgPoolLike {
  query(text: string, params?: unknown[]): Promise<{ rows: any[]; rowCount: number | null }>;
  connect(): Promise<PgClient>;
}

export const SQL = {
  lockState: 'SELECT paused, consecutive_urgent, next_seq FROM dispatcher_state WHERE id = 1 FOR UPDATE',
  queuedKinds: `SELECT EXISTS (SELECT 1 FROM items WHERE status = 'QUEUED' AND urgent = true)  AS has_urgent,
                       EXISTS (SELECT 1 FROM items WHERE status = 'QUEUED' AND urgent = false) AS has_normal`,
  pickOldest: `SELECT id, filename, mime_type, storage_path, urgent, seq FROM items
                WHERE status = 'QUEUED' AND urgent = $1
                ORDER BY enqueue_order LIMIT 1 FOR UPDATE SKIP LOCKED`,
  markProcessing: `UPDATE items SET status = 'PROCESSING', seq = $2, attempts = attempts + 1,
                          picked_at = COALESCE(picked_at, now())
                    WHERE id = $1 RETURNING attempts, seq`,
  bumpState: 'UPDATE dispatcher_state SET next_seq = $1, consecutive_urgent = $2 WHERE id = 1',
  recoverError: `UPDATE items SET status = 'ERROR', original_status = COALESCE(original_status, 'ERROR'),
                        finished_at = now(),
                        last_error = COALESCE(last_error, 'dispatcher restarted during attempt 3')
                  WHERE status = 'PROCESSING' AND attempts >= 3`,
  recoverQueue: `UPDATE items SET status = 'QUEUED' WHERE status = 'PROCESSING' AND attempts < 3`,
  retry: `UPDATE items SET attempts = $2, last_error = $3, x_upstream = $4, request_id = $5
           WHERE id = $1 AND status = 'PROCESSING' AND attempts = $2 - 1`,
  error: `UPDATE items SET status = 'ERROR', original_status = COALESCE(original_status, 'ERROR'),
                 last_error = $2, x_upstream = $3, request_id = $4, finished_at = now()
           WHERE id = $1 AND status = 'PROCESSING'`,
  success: `UPDATE items SET status = $2, original_status = COALESCE(original_status, $2),
                   cnt_p = $3, cnt_nh = $4, cnt_nm = $5, cnt_nv = $6,
                   x_upstream = $7, request_id = $8, finished_at = now()
             WHERE id = $1 AND status = 'PROCESSING'`,
  clearDetections: 'DELETE FROM detections WHERE item_id = $1',
  insertDetections: `INSERT INTO detections (item_id, cls, conf, x1, y1, x2, y2)
                     SELECT $1, d.cls, d.conf, d.x1, d.y1, d.x2, d.y2
                       FROM unnest($2::text[], $3::numeric[], $4::int[], $5::int[], $6::int[], $7::int[])
                            AS d(cls, conf, x1, y1, x2, y2)`,
  telemetryResponder: `INSERT INTO telemetry (upstream, response_count, last_response_at, last_ok_at, last_fail_at)
                       VALUES ($1, 1, now(), CASE WHEN $2::boolean THEN now() END, CASE WHEN $2::boolean THEN NULL ELSE now() END)
                       ON CONFLICT (upstream) DO UPDATE SET
                         response_count   = telemetry.response_count + 1,
                         last_response_at = now(),
                         last_ok_at   = COALESCE(EXCLUDED.last_ok_at, telemetry.last_ok_at),
                         last_fail_at = COALESCE(EXCLUDED.last_fail_at, telemetry.last_fail_at)`,
  telemetryFailedOver: `INSERT INTO telemetry (upstream, response_count, last_fail_at) VALUES ($1, 0, now())
                        ON CONFLICT (upstream) DO UPDATE SET last_fail_at = now()`,
} as const;

async function inTx<T>(pool: PgPoolLike, fn: (c: PgClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const out = await fn(c);
    await c.query('COMMIT');
    c.release();
    return out;
  } catch (e) {
    try {
      await c.query('ROLLBACK');
      c.release();
    } catch (e2) {
      c.release(e2);
    }
    throw e;
  }
}

export function createPgStore(pool: PgPoolLike): DispatcherStore {
  return {
    async recoverStale() {
      return inTx(pool, async (c) => {
        const errored = (await c.query(SQL.recoverError)).rowCount ?? 0;
        const requeued = (await c.query(SQL.recoverQueue)).rowCount ?? 0;
        return { requeued, errored };
      });
    },

    async claimNext() {
      return inTx(pool, async (c): Promise<ClaimResult> => {
        const st = (await c.query(SQL.lockState)).rows[0];
        if (!st || st.paused) return 'paused';
        const k = (await c.query(SQL.queuedKinds)).rows[0];
        const kind = nextPickKind({
          consecutiveUrgent: Number(st.consecutive_urgent),
          hasUrgent: !!k.has_urgent,
          hasNormal: !!k.has_normal,
        });
        if (!kind) return null;
        const row = (await c.query(SQL.pickOldest, [kind === 'urgent'])).rows[0];
        if (!row) return null; // only row-locked candidates left; try again later
        const firstClaim = row.seq == null;
        const seq = firstClaim ? Number(st.next_seq) + 1 : Number(row.seq);
        const upd = (await c.query(SQL.markProcessing, [row.id, seq])).rows[0];
        if (firstClaim) {
          await c.query(SQL.bumpState, [seq, nextConsecutiveUrgent(Number(st.consecutive_urgent), !!row.urgent)]);
        }
        return {
          id: String(row.id),
          filename: row.filename,
          mime_type: row.mime_type,
          storage_path: row.storage_path,
          urgent: !!row.urgent,
          seq,
          attempts: Number(upd.attempts),
        };
      });
    },

    async recordRetry(id, attempts, f) {
      const r = await pool.query(SQL.retry, [id, attempts, f.error ?? 'failed', f.upstream, f.requestId]);
      return (r.rowCount ?? 0) > 0;
    },

    async recordError(id, f) {
      const r = await pool.query(SQL.error, [id, f.error ?? 'failed', f.upstream, f.requestId]);
      return (r.rowCount ?? 0) > 0;
    },

    async recordSuccess(id, rec) {
      return inTx(pool, async (c) => {
        const a = rec.answer;
        const r = await c.query(SQL.success, [id, rec.status, a.P, a.NH, a.NM, a.NV, rec.upstream, rec.requestId]);
        if ((r.rowCount ?? 0) === 0) return false;
        await c.query(SQL.clearDetections, [id]);
        const d = rec.detections;
        if (d.length) {
          await c.query(SQL.insertDetections, [
            id,
            d.map((x) => x.cls),
            d.map((x) => x.conf),
            d.map((x) => x.x1),
            d.map((x) => x.y1),
            d.map((x) => x.x2),
            d.map((x) => x.y2),
          ]);
        }
        return true;
      });
    },

    async recordTelemetry(header, httpStatus) {
      const addrs = parseUpstreams(header);
      if (!addrs.length) return;
      const responder = addrs[addrs.length - 1];
      for (const a of addrs.slice(0, -1)) await pool.query(SQL.telemetryFailedOver, [a]);
      await pool.query(SQL.telemetryResponder, [responder, httpStatus === 200]);
    },
  };
}

/* ------------------------------------------------------------------ */
/* In-memory store (same G4/G5 semantics, used by the self-test)       */
/* ------------------------------------------------------------------ */

export interface MemItem {
  id: string;
  filename: string;
  mime_type: string;
  storage_path: string;
  urgent: boolean;
  enqueue_order: number;
  status: string;
  original_status: string | null;
  seq: number | null;
  attempts: number;
  answer: Answer | null;
  detections: Detection[];
  x_upstream: string | null;
  request_id: string | null;
  last_error: string | null;
}
export interface MemTelemetry {
  response_count: number;
  last_ok_at: number | null;
  last_fail_at: number | null;
}

export function createMemoryStore() {
  let clock = 0;
  const tick = () => ++clock;
  const state = { paused: false, consecutive_urgent: 0, next_seq: 0 };
  const items: MemItem[] = [];
  const telemetry = new Map<string, MemTelemetry>();
  let order = 0;
  const find = (id: string) => items.find((i) => i.id === id);

  const store: DispatcherStore = {
    async recoverStale() {
      let requeued = 0;
      let errored = 0;
      for (const i of items) {
        if (i.status !== 'PROCESSING') continue;
        if (i.attempts >= MAX_ATTEMPTS) {
          i.status = 'ERROR';
          i.original_status ??= 'ERROR';
          errored++;
        } else {
          i.status = 'QUEUED';
          requeued++;
        }
      }
      return { requeued, errored };
    },
    async claimNext() {
      // no await inside -> atomic, like the dispatcher_state row lock
      if (state.paused) return 'paused';
      const queued = items.filter((i) => i.status === 'QUEUED').sort((a, b) => a.enqueue_order - b.enqueue_order);
      const kind = nextPickKind({
        consecutiveUrgent: state.consecutive_urgent,
        hasUrgent: queued.some((i) => i.urgent),
        hasNormal: queued.some((i) => !i.urgent),
      });
      if (!kind) return null;
      const row = queued.find((i) => i.urgent === (kind === 'urgent'));
      if (!row) return null;
      const firstClaim = row.seq == null;
      const seq = firstClaim ? state.next_seq + 1 : (row.seq as number);
      row.status = 'PROCESSING';
      row.seq = seq;
      row.attempts += 1;
      if (row.attempts > MAX_ATTEMPTS) throw new Error('CHECK attempts BETWEEN 0 AND 3 violated');
      if (firstClaim) {
        state.next_seq = seq;
        state.consecutive_urgent = nextConsecutiveUrgent(state.consecutive_urgent, row.urgent);
      }
      const { id, filename, mime_type, storage_path, urgent, attempts } = row;
      return { id, filename, mime_type, storage_path, urgent, seq, attempts };
    },
    async recordRetry(id, attempts, f) {
      const i = find(id);
      if (!i || i.status !== 'PROCESSING' || i.attempts !== attempts - 1) return false;
      if (attempts > MAX_ATTEMPTS) throw new Error('CHECK attempts BETWEEN 0 AND 3 violated');
      Object.assign(i, { attempts, last_error: f.error ?? 'failed', x_upstream: f.upstream, request_id: f.requestId });
      return true;
    },
    async recordError(id, f) {
      const i = find(id);
      if (!i || i.status !== 'PROCESSING') return false;
      Object.assign(i, { status: 'ERROR', last_error: f.error ?? 'failed', x_upstream: f.upstream, request_id: f.requestId });
      i.original_status ??= 'ERROR';
      return true;
    },
    async recordSuccess(id, rec) {
      const i = find(id);
      if (!i || i.status !== 'PROCESSING') return false;
      Object.assign(i, {
        status: rec.status,
        answer: rec.answer,
        detections: rec.detections,
        x_upstream: rec.upstream,
        request_id: rec.requestId,
      });
      i.original_status ??= rec.status;
      return true;
    },
    async recordTelemetry(header, httpStatus) {
      const addrs = parseUpstreams(header);
      if (!addrs.length) return;
      const get = (a: string) => {
        let t = telemetry.get(a);
        if (!t) telemetry.set(a, (t = { response_count: 0, last_ok_at: null, last_fail_at: null }));
        return t;
      };
      for (const a of addrs.slice(0, -1)) get(a).last_fail_at = tick();
      const t = get(addrs[addrs.length - 1]);
      t.response_count += 1;
      if (httpStatus === 200) t.last_ok_at = tick();
      else t.last_fail_at = tick();
    },
  };

  return {
    store,
    state,
    items,
    telemetry,
    enqueue(filename: string, urgent: boolean, extra: Partial<MemItem> = {}): MemItem {
      order += 1;
      const it: MemItem = {
        id: `item-${order}`,
        filename,
        mime_type: 'image/jpeg',
        storage_path: `/mem/${order}/${filename}`,
        urgent,
        enqueue_order: order,
        status: 'QUEUED',
        original_status: null,
        seq: null,
        attempts: 0,
        answer: null,
        detections: [],
        x_upstream: null,
        request_id: null,
        last_error: null,
        ...extra,
      };
      items.push(it);
      return it;
    },
  };
}

/* ------------------------------------------------------------------ */
/* Worker loop + singleton                                             */
/* ------------------------------------------------------------------ */

export interface DispatcherHandle {
  stop(): Promise<void>;
  /** Resolves when every queued item has been processed (or `paused`). Test helper. */
  idle(): Promise<void>;
  readonly running: boolean;
}

export interface RunOptions {
  workers?: number;
  idleMs?: number;
  pausedMs?: number;
  /** Stop each worker once the store has nothing to claim (tests). */
  exitWhenEmpty?: boolean;
  recover?: boolean;
}

export function runDispatcher(deps: DispatcherDeps, opts: RunOptions = {}): DispatcherHandle {
  const workers = Math.max(1, opts.workers ?? 4);
  const idleMs = opts.idleMs ?? 200;
  const pausedMs = opts.pausedMs ?? 100;
  let stopped = false;

  const worker = async (n: number) => {
    while (!stopped) {
      try {
        const c = await deps.store.claimNext();
        if (c === 'paused') {
          if (opts.exitWhenEmpty) return;
          await sleep(pausedMs);
          continue;
        }
        if (c === null) {
          if (opts.exitWhenEmpty) return;
          await sleep(idleMs);
          continue;
        }
        await processItem(c, deps);
      } catch (e) {
        deps.log(`[dispatcher] worker ${n} error: ${shortError(e)}`);
        await sleep(1000);
      }
    }
  };

  const start = async () => {
    if (opts.recover !== false) {
      for (;;) {
        try {
          const r = await deps.store.recoverStale();
          if (r.requeued || r.errored) deps.log(`[dispatcher] recovered PROCESSING rows: requeued=${r.requeued} error=${r.errored}`);
          break;
        } catch (e) {
          if (stopped) return;
          deps.log(`[dispatcher] recovery failed (DB not ready?): ${shortError(e)}`);
          await sleep(2000);
        }
      }
    }
    await Promise.all(Array.from({ length: workers }, (_, i) => worker(i + 1)));
  };

  const done = start();
  return {
    async stop() {
      stopped = true;
      await done;
    },
    idle: () => done,
    get running() {
      return !stopped;
    },
  };
}

const KEY = '__sitegateDispatcher__';

/** Starts the in-process dispatcher once per Node process (safe under Next.js dev reloads). */
export function startDispatcher(overrides: Partial<DispatcherDeps> & RunOptions = {}): DispatcherHandle | null {
  const g = globalThis as Record<string, unknown>;
  if (g[KEY]) return g[KEY] as DispatcherHandle;
  if (process.env.DISPATCHER_ENABLED === '0') return null;

  const baseUrl = (overrides.baseUrl ?? process.env.AI_BASE_URL ?? 'http://nginx:8080').replace(/\/+$/, '');
  const apiKey = overrides.apiKey ?? process.env.AI_API_KEY ?? '';
  const log = overrides.log ?? ((m: string) => console.log(m));
  if (!apiKey) log('[dispatcher] AI_API_KEY is empty: requests will get 401');

  const uploadDir = process.env.UPLOAD_DIR ?? '/data/uploads';
  const readFile =
    overrides.readFile ??
    (async (p: string) => {
      const [{ readFile: rf }, path] = await Promise.all([import('node:fs/promises'), import('node:path')]);
      return new Uint8Array(await rf(path.isAbsolute(p) ? p : path.join(uploadDir, p)));
    });

  const store = overrides.store ?? createPgStore(lazyPool());
  const handle = runDispatcher(
    {
      store,
      baseUrl,
      apiKey,
      fetch: overrides.fetch ?? (globalThis.fetch as unknown as FetchLike),
      readFile,
      timeoutMs: overrides.timeoutMs ?? ATTEMPT_TIMEOUT_MS,
      now: overrides.now ?? (() => Date.now()),
      log,
    },
    {
      workers: overrides.workers ?? Number(process.env.DISPATCHER_WORKERS ?? 4),
      idleMs: overrides.idleMs ?? Number(process.env.DISPATCHER_IDLE_MS ?? 200),
      pausedMs: overrides.pausedMs,
      recover: overrides.recover,
    },
  );
  g[KEY] = handle;
  log(`[dispatcher] started: ${baseUrl} workers=${overrides.workers ?? process.env.DISPATCHER_WORKERS ?? 4}`);
  return handle;
}

export async function stopDispatcher(): Promise<void> {
  const g = globalThis as Record<string, unknown>;
  const h = g[KEY] as DispatcherHandle | undefined;
  delete g[KEY];
  if (h) await h.stop();
}

/** pg.Pool created on first use (the `pg` package is a dependency of web). */
function lazyPool(): PgPoolLike {
  let pool: Promise<PgPoolLike> | null = null;
  const get = () =>
    (pool ??= (async () => {
      const g = globalThis as Record<string, unknown>;
      if (g.__sitegatePgPool__) return g.__sitegatePgPool__ as PgPoolLike;
      const pg: any = await import('pg');
      const Pool = pg.Pool ?? pg.default?.Pool;
      const p = new Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
      p.on?.('error', (e: unknown) => console.log(`[dispatcher] pg pool error: ${shortError(e)}`));
      return p as PgPoolLike;
    })());
  return {
    query: async (t, p) => (await get()).query(t, p),
    connect: async () => (await get()).connect(),
  };
}

/* ------------------------------------------------------------------ */
/* Self-test · G4 + G5                                                 */
/* ------------------------------------------------------------------ */

export interface SelfTestReport {
  passed: number;
  failed: number;
  failures: string[];
}

type FakeReq = { url: string; headers: Record<string, string>; attempt: number; filename: string | null };

/** Fake NGINX + mock-ai: answers from the filename like mock-ai (poison/fail2/timeout/bad). */
function fakeAi(opts: { delayMs?: () => number; upstreams?: string[] } = {}) {
  const calls: FakeReq[] = [];
  let n = 0;
  const fetch: FetchLike = async (url, init) => {
    const file = (init.body as FormData).get('file') as File | null;
    const filename = file && typeof (file as File).name === 'string' ? (file as File).name : null;
    const attempt = Number(init.headers['X-Attempt']);
    calls.push({ url, headers: { ...init.headers }, attempt, filename });
    const signal: AbortSignal = init.signal;
    const name = filename ?? '';
    const ups = opts.upstreams ?? ['10.0.0.1:8101', '10.0.0.2:8101'];
    const upstream = name.includes('failover') ? `${ups[1]}, ${ups[0]}` : ups[n++ % ups.length];
    const wait = (ms: number) =>
      new Promise<void>((res, rej) => {
        const t = setTimeout(res, ms);
        signal.addEventListener('abort', () => {
          clearTimeout(t);
          rej(Object.assign(new Error('This operation was aborted'), { name: 'AbortError' }));
        });
      });
    if (name.includes('conn') && attempt === 1) throw new TypeError('fetch failed');
    if (name.includes('hang') && attempt === 1) await wait(10_000);
    else await wait(opts.delayMs ? opts.delayMs() : 0);
    const headers = new Map([
      ['x-upstream', upstream],
      ['x-request-id', `${'0'.repeat(30)}${String(calls.length).padStart(2, '0')}`],
    ]);
    let status = 200;
    let body: string;
    if (init.headers.Authorization !== 'Bearer test-key') status = 401;
    else if (name.includes('poison')) status = 500;
    else if (name.includes('fail2') && attempt <= 2) status = 500;
    if (status !== 200) body = JSON.stringify({ error: 'fail' });
    else if (name.includes('badschema') && attempt === 1) body = JSON.stringify({ answer: { P: 1, NH: 0, NM: 0, NV: 1000 } });
    else {
      const answer = parseMockFilename(name);
      body = JSON.stringify({
        server: 'mock',
        answer,
        raw: {
          boxes: [
            { cls: 'Person', conf: 0.93121, xyxy: [40, 88, 170, 610] },
            { cls: 'NO-Hardhat', conf: 0.5, xyxy: [290, 160, 222, 95] },
            { cls: 'bad', conf: 7, xyxy: [0, 0, 1, 1] },
          ],
          conf_threshold: 0.35,
        },
      });
    }
    return { status, headers: { get: (k: string) => headers.get(k.toLowerCase()) ?? null }, text: async () => body };
  };
  return { fetch, calls };
}

export async function runSelfTest(log: (s: string) => void = (s) => console.log(s)): Promise<SelfTestReport> {
  const failures: string[] = [];
  let passed = 0;
  const eq = (name: string, got: unknown, want: unknown) => {
    const g = JSON.stringify(got);
    const w = JSON.stringify(want);
    if (g === w) passed++;
    else failures.push(`${name}: got ${g} want ${w}`);
  };
  const savedBug = process.env.BUG_MODE;
  process.env.BUG_MODE = '0';
  const logs: string[] = [];

  const mkDeps = (store: DispatcherStore, fetch: FetchLike, extra: Partial<DispatcherDeps> = {}): DispatcherDeps => ({
    store,
    baseUrl: 'http://nginx:8080',
    apiKey: 'test-key',
    fetch,
    readFile: async () => new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
    timeoutMs: 50,
    now: () => Date.now(),
    log: (m) => logs.push(m),
    ...extra,
  });
  const drain = async (deps: DispatcherDeps, workers = 4) =>
    runDispatcher(deps, { workers, exitWhenEmpty: true, recover: false }).idle();
  const kindsBySeq = (items: MemItem[]) =>
    [...items].filter((i) => i.seq != null).sort((a, b) => (a.seq as number) - (b.seq as number)).map((i) => (i.urgent ? 'U' : 'N')).join('');

  try {
    /* ---------- G4 ---------- */
    // V9: pause -> 10 normal -> urgent 5 + 5 -> resume (4 concurrent workers, random latency)
    {
      const m = createMemoryStore();
      m.state.paused = true;
      for (let i = 1; i <= 10; i++) m.enqueue(`p3_nh0_nm0_nv0_n${i}.jpg`, false);
      for (let i = 1; i <= 10; i++) m.enqueue(`p3_nh0_nm0_nv0_u${i}.jpg`, true);
      const ai = fakeAi({ delayMs: () => Math.floor(Math.random() * 5) });
      eq('G4 paused -> no claim', await m.store.claimNext(), 'paused');
      m.state.paused = false;
      await drain(mkDeps(m.store, ai.fetch), 4);
      eq('G4 V9 order by seq', kindsBySeq(m.items), 'UUUUNUUUUNUUNNNNNNNN');
      eq('G4 seq unique 1..20', m.items.map((i) => i.seq).sort((a, b) => (a as number) - (b as number)), Array.from({ length: 20 }, (_, i) => i + 1));
      eq('G4 urgent FIFO', m.items.filter((i) => i.urgent).sort((a, b) => a.seq! - b.seq!).map((i) => i.enqueue_order), [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
      eq('G4 normal FIFO', m.items.filter((i) => !i.urgent).sort((a, b) => a.seq! - b.seq!).map((i) => i.enqueue_order), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      eq('G4 urgent 10 done before 3rd normal (seq 13)', m.items.find((i) => i.enqueue_order === 3)!.seq, 13);
      eq('G4 all OK attempts 1', m.items.every((i) => i.status === 'OK' && i.attempts === 1), true);
      eq('G4 next_seq', m.state.next_seq, 20);
    }
    // Boundaries: streak 3 + normal waiting -> urgent · streak 4 + normal waiting -> normal
    {
      const m = createMemoryStore();
      m.enqueue('n.jpg', false);
      m.enqueue('u.jpg', true);
      m.state.consecutive_urgent = 3;
      const c = (await m.store.claimNext()) as ClaimedItem;
      eq('G4 streak 3 + normal -> urgent', c.urgent, true);
      eq('G4 streak becomes 4', m.state.consecutive_urgent, 4);
      m.enqueue('u2.jpg', true);
      const c2 = (await m.store.claimNext()) as ClaimedItem;
      eq('G4 streak 4 + normal -> normal', c2.urgent, false);
      eq('G4 normal resets streak', m.state.consecutive_urgent, 0);
      eq('G4 seq 1,2', [c.seq, c2.seq], [1, 2]);
    }
    // No normal waiting -> any number of consecutive urgents; streak above 4 then normal arrives -> normal next
    {
      const m = createMemoryStore();
      for (let i = 0; i < 7; i++) m.enqueue(`u${i}.jpg`, true);
      const got: boolean[] = [];
      for (let i = 0; i < 6; i++) got.push(((await m.store.claimNext()) as ClaimedItem).urgent);
      eq('G4 no normal -> 6 urgents in a row', got, [true, true, true, true, true, true]);
      m.enqueue('n.jpg', false);
      eq('G4 streak 6 + normal arrives -> normal', ((await m.store.claimNext()) as ClaimedItem).urgent, false);
      eq('G4 then remaining urgent', ((await m.store.claimNext()) as ClaimedItem).urgent, true);
      eq('G4 empty -> null', await m.store.claimNext(), null);
    }
    // Only normals -> FIFO, streak stays 0
    {
      const m = createMemoryStore();
      for (let i = 0; i < 3; i++) m.enqueue(`n${i}.jpg`, false);
      const seqs: number[] = [];
      for (let i = 0; i < 3; i++) seqs.push(((await m.store.claimNext()) as ClaimedItem).seq);
      eq('G4 normals only', [seqs, m.state.consecutive_urgent], [[1, 2, 3], 0]);
    }
    // Restart recovery keeps seq and does not touch the 4:1 counter
    {
      const m = createMemoryStore();
      m.enqueue('p3_nh0_nm0_nv0_a.jpg', false, { status: 'PROCESSING', seq: 7, attempts: 1 });
      m.enqueue('p3_nh0_nm0_nv0_b.jpg', true, { status: 'PROCESSING', seq: 8, attempts: 3 });
      m.state.next_seq = 8;
      m.state.consecutive_urgent = 2;
      eq('G5 recovery counts', await m.store.recoverStale(), { requeued: 1, errored: 1 });
      eq('G5 recovery attempts 3 -> ERROR', [m.items[1].status, m.items[1].original_status], ['ERROR', 'ERROR']);
      const c = (await m.store.claimNext()) as ClaimedItem;
      eq('G4 recovered item keeps seq, next attempt = 2', [c.seq, c.attempts], [7, 2]);
      eq('G4 recovered claim leaves counters', [m.state.next_seq, m.state.consecutive_urgent], [8, 2]);
    }

    /* ---------- G5 ---------- */
    {
      const m = createMemoryStore();
      const fail2 = m.enqueue('p3_nh0_nm0_nv0_fail2.jpg', false);
      const poison = m.enqueue('p3_nh0_nm0_nv0_poison.jpg', false);
      const ok = m.enqueue('p4_nh0_nm0_nv2.jpg', false);
      const hang = m.enqueue('p2_nh1_nm0_nv0_hang.jpg', false);
      const conn = m.enqueue('p3_nh0_nm1_nv0_conn.jpg', false);
      const bad = m.enqueue('p5_nh0_nm0_nv0_badschema.jpg', false);
      const fo = m.enqueue('p0_nh0_nm0_nv0_failover.jpg', false);
      const ai = fakeAi();
      await drain(mkDeps(m.store, ai.fetch), 2);

      eq('G5 fail2 -> normal result attempts 3', [fail2.status, fail2.original_status, fail2.attempts], ['OK', 'OK', 3]);
      eq('G5 poison -> ERROR attempts 3', [poison.status, poison.original_status, poison.attempts], ['ERROR', 'ERROR', 3]);
      eq('G5 poison sent exactly 3 times (no 4th)', ai.calls.filter((c) => c.filename === poison.filename).map((c) => c.attempt), [1, 2, 3]);
      eq('G5 fail2 X-Attempt 1,2,3', ai.calls.filter((c) => c.filename === fail2.filename).map((c) => c.attempt), [1, 2, 3]);
      eq('G5 poison last_error', poison.last_error?.startsWith('HTTP 500'), true);
      eq('G5 first try OK + rules.ts status (R3 50% -> WARN)', [ok.status, ok.attempts, ok.answer], ['WARN', 1, { P: 4, NH: 0, NM: 0, NV: 2 }]);
      eq('G5 timeout counts as failure then OK', [hang.status, hang.attempts], ['ALERT', 2]);
      eq('G5 connect error counts as failure', [conn.status, conn.attempts], ['WARN', 2]);
      eq('G5 bad answer schema counts as failure', [bad.status, bad.attempts], ['OK', 2]);
      eq('G5 R4 P=0 -> INVALID', fo.status, 'INVALID');
      eq('G5 every attempts <= 3', m.items.every((i) => i.attempts >= 1 && i.attempts <= 3), true);
      eq('G5 no item left PROCESSING/QUEUED', m.items.filter((i) => i.status === 'QUEUED' || i.status === 'PROCESSING').length, 0);

      // request contract
      const c0 = ai.calls[0];
      eq('API POST url', c0.url, 'http://nginx:8080/v1/detect');
      eq('API Bearer + X-Item-Id', [c0.headers.Authorization, typeof c0.headers['X-Item-Id']], ['Bearer test-key', 'string']);
      eq('API multipart field file keeps filename', ai.calls.some((c) => c.filename === 'p4_nh0_nm0_nv2.jpg'), true);

      // X-Upstream / X-Request-Id recorded exactly as received
      const okCall = ai.calls.filter((c) => c.filename === ok.filename).length;
      eq('Trace one call for ok', okCall, 1);
      eq('Trace X-Request-Id stored (32 hex)', /^[0-9]{32}$/.test(ok.request_id ?? ''), true);
      eq('Trace X-Upstream stored', ['10.0.0.1:8101', '10.0.0.2:8101'].includes(ok.x_upstream ?? ''), true);
      eq('Trace X-Upstream with failover kept verbatim', fo.x_upstream, '10.0.0.2:8101, 10.0.0.1:8101');
      eq('Detections sanitized (bad conf dropped, box normalized, conf 4dp)', ok.detections, [
        { cls: 'Person', conf: 0.9312, x1: 40, y1: 88, x2: 170, y2: 610 },
        { cls: 'NO-Hardhat', conf: 0.5, x1: 222, y1: 95, x2: 290, y2: 160 },
      ]);

      // telemetry: count every response, responder = last address
      const total = [...m.telemetry.values()].reduce((s, t) => s + t.response_count, 0);
      const sent = ai.calls.length;
      const noResponse = 2; // hang attempt 1 (timeout) + conn attempt 1 (throws before response)
      eq('Telemetry response_count = responses received', total, sent - noResponse);
      const t2 = m.telemetry.get('10.0.0.2:8101')!;
      eq('Telemetry failed-over address marked fail', t2.last_fail_at != null, true);
    }
    // timeout: X-Upstream / X-Request-Id empty, 3 timeouts -> ERROR
    {
      const m = createMemoryStore();
      const it = m.enqueue('p3_nh0_nm0_nv0.jpg', false);
      let calls = 0;
      const never: FetchLike = (_u, init) =>
        new Promise((_r, rej) => {
          calls++;
          (init.signal as AbortSignal).addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' })));
        });
      await drain(mkDeps(m.store, never, { timeoutMs: 20 }), 1);
      eq('G5 3 timeouts -> ERROR attempts 3, 3 calls', [it.status, it.attempts, calls], ['ERROR', 3, 3]);
      eq('G5 timeout leaves trace empty', [it.x_upstream, it.request_id], [null, null]);
      eq('G5 timeout last_error', it.last_error, 'timeout after 20 ms');
    }
    // 200 that arrives after 60 s (fake clock) is a failure; 401 is a failure
    {
      const m = createMemoryStore();
      const it = m.enqueue('p3_nh0_nm0_nv0.jpg', false);
      let t = 0;
      const ai = fakeAi();
      const slowClock = () => (t += 60_001); // every response appears 60,001 ms after start
      await drain(mkDeps(m.store, ai.fetch, { now: slowClock, timeoutMs: 1_000 }), 1);
      eq('G5 200 after >60 s counts as failure', [it.status, it.attempts], ['ERROR', 3]);

      const m2 = createMemoryStore();
      const it2 = m2.enqueue('p3_nh0_nm0_nv0.jpg', false);
      await drain(mkDeps(m2.store, fakeAi().fetch, { apiKey: 'wrong' }), 1);
      eq('G5 401 x3 -> ERROR', [it2.status, it2.attempts, it2.last_error?.startsWith('HTTP 401')], ['ERROR', 3, true]);
      eq('401 warning does not leak key', logs.some((l) => l.includes('wrong') || l.includes('test-key')), false);
    }
    // file read failure is a failed attempt
    {
      const m = createMemoryStore();
      const it = m.enqueue('p3_nh0_nm0_nv0.jpg', false);
      const ai = fakeAi();
      await drain(mkDeps(m.store, ai.fetch, { readFile: async () => { throw new Error('ENOENT'); } }), 1);
      eq('G5 unreadable file -> ERROR, no HTTP', [it.status, it.attempts, ai.calls.length], ['ERROR', 3, 0]);
    }
    // item deleted mid-flight (test reset) -> GONE, no crash
    {
      const m = createMemoryStore();
      m.enqueue('p3_nh0_nm0_nv0_fail2.jpg', false);
      const c = (await m.store.claimNext()) as ClaimedItem;
      m.items.length = 0;
      const out = await processItem(c, mkDeps(m.store, fakeAi().fetch));
      eq('G5 row removed during retry -> GONE', [out.status, out.attempts], ['GONE', 1]);
    }

    /* ---------- helpers ---------- */
    eq('parseUpstreams', parseUpstreams('127.0.0.1:8101, 127.0.0.1:8201'), ['127.0.0.1:8101', '127.0.0.1:8201']);
    eq('parseUpstreams empty/-/group', [parseUpstreams(null), parseUpstreams('-'), parseUpstreams('mock_ai')], [[], [], []]);
    eq('parseUpstreams redirect', parseUpstreams('a:1 : b:2, c:3'), ['a:1', 'b:2', 'c:3']);
  } catch (e) {
    failures.push(`exception: ${shortError(e)}\n${(e as Error)?.stack ?? ''}`);
  } finally {
    if (savedBug === undefined) delete process.env.BUG_MODE;
    else process.env.BUG_MODE = savedBug;
  }

  for (const f of failures) log(`FAIL ${f}`);
  log(`dispatcher self-test: ${passed} passed, ${failures.length} failed`);
  return { passed, failed: failures.length, failures };
}
