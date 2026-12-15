// web/app/api/submit/route.ts — POST /api/submit (B07)
//
// DESIGN.md §3 (steps 1–4) · §6.1 (G1 · G3 · G2) · §6.2 (G6 + 429 + Retry-After) · §7 part 4
//
// Order of checks (no row is written unless every check passes):
//   1. G12  not logged in -> 401 · not a staff with a unit -> 403
//   2. G1   1 ≤ n ≤ 30                                    -> 400 {error, rule:'G1'}
//   3. G3   urgent and n > 5                              -> 400 {error, rule:'G3'}
//   4. G2   every file: extension + magic bytes JPEG/PNG and size ≤ 5,242,880 -> 400 {error, rule:'G2'}
//   5. G6   normal batch: advisory lock 7006, P_q = normal QUEUED+PROCESSING,
//           P_q + n > 200 -> ROLLBACK, 429 + Retry-After + {error, retry_after}
//           urgent batch: skips G6 and is not counted in P_q
//   6. INSERT batches + items (status QUEUED, attempts 0, seq NULL) -> COMMIT -> 201
//
// Every number and rule comes from web/lib/rules.ts (BUG_MODE is handled there).
//
// Request: multipart/form-data
//   files  : one or more File parts (any field name holding a File is accepted, e.g. "files")
//   urgent : "true" | "1" | "on" | "yes" (anything else / missing = normal batch)
//
// Session contract (stateless, signed cookie; no sessions table in schema.sql):
//   cookie "sg_session" = <payload>.<sig>
//     payload = base64url(JSON {"u": username, "exp": unix-seconds})   (extra fields are ignored)
//     sig     = base64url(HMAC-SHA256(SESSION_SECRET, payload))
//   Role and unit are always re-read from the accounts table, so the DB is the source of truth.
//
// Uploaded files: written to UPLOAD_DIR/.tmp/<batch> first, renamed to UPLOAD_DIR/<batch> inside the
// transaction before COMMIT (rows become visible to the Dispatcher only after the file is in place),
// and deleted on any ROLLBACK. items.storage_path holds the absolute path of the stored file.

import { NextResponse } from 'next/server';
import { Pool, type PoolClient } from 'pg';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import {
  apiGuard,
  canSubmit,
  checkQueueCap,
  kindFromMagic,
  validateBatch,
  type SessionUser,
  type UploadFileInfo,
} from '../../../lib/rules';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/* ------------------------------------------------------------------ */
/* Config                                                              */
/* ------------------------------------------------------------------ */

const SESSION_COOKIE = 'sg_session';
const G6_ADVISORY_LOCK_KEY = 7006; // DESIGN.md §6.2
const HEAD_BYTES = 16; // magic-byte sniffing needs ≥ 8

const sessionSecret = (): string => process.env.SESSION_SECRET || 'sitegate-mock-session-secret';
const uploadDir = (): string => path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads'));

/* ------------------------------------------------------------------ */
/* DB pool (shared across hot reloads / route modules via globalThis)  */
/* ------------------------------------------------------------------ */

const g = globalThis as unknown as { __sitegatePgPool?: Pool };

function pool(): Pool {
  if (!g.__sitegatePgPool) {
    g.__sitegatePgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: Number(process.env.PG_POOL_MAX || 10),
    });
  }
  return g.__sitegatePgPool;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const json = (body: unknown, status: number, headers?: Record<string, string>) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

function readCookie(req: Request, name: string): string | null {
  const raw = req.headers.get('cookie');
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) {
      const v = part.slice(i + 1).trim();
      try {
        return decodeURIComponent(v);
      } catch {
        return v;
      }
    }
  }
  return null;
}

/** Verify the signed session cookie and return the username, or null. */
function sessionUsername(req: Request): string | null {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return null;
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return null;
  const payload = token.slice(0, dot);
  const sig = Buffer.from(token.slice(dot + 1), 'base64url');
  const want = createHmac('sha256', sessionSecret()).update(payload).digest();
  if (sig.length !== want.length || !timingSafeEqual(sig, want)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { u?: unknown; exp?: unknown };
    if (typeof data.u !== 'string' || !data.u) return null;
    if (typeof data.exp === 'number' && data.exp * 1000 < Date.now()) return null;
    return data.u;
  } catch {
    return null;
  }
}

interface Account extends SessionUser {
  id: number;
}

async function currentAccount(req: Request): Promise<Account | null> {
  const username = sessionUsername(req);
  if (!username) return null;
  const { rows } = await pool().query<Account>(
    'SELECT id, username, role, unit_code FROM accounts WHERE username = $1',
    [username],
  );
  return rows[0] ?? null;
}

const TRUTHY = new Set(['true', '1', 'on', 'yes']);
const isTruthy = (v: FormDataEntryValue | string | null | undefined): boolean =>
  typeof v === 'string' && TRUTHY.has(v.trim().toLowerCase());

const baseName = (name: string): string => (name ?? '').split(/[\\/]/).pop() ?? '';

interface Upload {
  file: File;
  name: string;
  head: Uint8Array;
}

/* ------------------------------------------------------------------ */
/* POST /api/submit                                                    */
/* ------------------------------------------------------------------ */

export async function POST(req: Request): Promise<Response> {
  // 1. G12
  let user: Account | null;
  try {
    user = await currentAccount(req);
  } catch (e) {
    console.error('[api/submit] session lookup failed', e);
    return json({ error: 'ระบบฐานข้อมูลไม่พร้อม' }, 503);
  }
  const guard = apiGuard(user, canSubmit);
  if (!guard.ok || !user || !user.unit_code) {
    return json({ error: guard.error ?? 'ไม่มีสิทธิ์', rule: 'G12' }, guard.ok ? 403 : guard.httpStatus);
  }

  // Parse multipart body
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json({ error: 'ต้องส่งแบบ multipart/form-data พร้อมไฟล์รูป', rule: 'G1' }, 400);
  }
  const urgent = isTruthy(form.get('urgent')) || isTruthy(new URL(req.url).searchParams.get('urgent'));

  const uploads: Upload[] = [];
  for (const [, v] of form.entries()) {
    if (typeof v === 'string') continue;
    const file = v as File;
    const head = new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer());
    uploads.push({ file, name: baseName(file.name), head });
  }

  // 2–4. G1 -> G3 -> G2 (whole batch rejected, nothing written)
  const infos: UploadFileInfo[] = uploads.map((u) => ({ name: u.name, size: u.file.size, head: u.head }));
  const check = validateBatch(infos, urgent);
  if (!check.ok) return json({ error: check.error, rule: check.rule }, check.httpStatus);

  const n = uploads.length;
  const batchId = randomUUID();
  const root = uploadDir();
  const tmpDir = path.join(root, '.tmp', batchId);
  const finalDir = path.join(root, batchId);

  // Stage files before the transaction (§6.2)
  const staged: Array<Upload & { id: string; mime: string; fileName: string }> = [];
  try {
    await mkdir(tmpDir, { recursive: true });
    for (const u of uploads) {
      const id = randomUUID();
      const kind = kindFromMagic(u.head); // validated above: 'jpeg' | 'png'
      const mime = kind === 'png' ? 'image/png' : 'image/jpeg';
      const fileName = `${id}${kind === 'png' ? '.png' : '.jpg'}`;
      await writeFile(path.join(tmpDir, fileName), Buffer.from(await u.file.arrayBuffer()));
      staged.push({ ...u, id, mime, fileName });
    }
  } catch (e) {
    console.error('[api/submit] staging upload failed', e);
    await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    return json({ error: 'บันทึกไฟล์ไม่สำเร็จ' }, 500);
  }

  // 5–6. G6 + INSERT in one transaction
  let client: PoolClient | null = null;
  let moved = false;
  try {
    client = await pool().connect();
    await client.query('BEGIN');

    if (!urgent) {
      await client.query('SELECT pg_advisory_xact_lock($1)', [G6_ADVISORY_LOCK_KEY]);
      const { rows } = await client.query<{ p_q: number }>(
        `SELECT count(*)::int AS p_q FROM items
          WHERE urgent = false AND status IN ('QUEUED','PROCESSING')`,
      );
      const cap = checkQueueCap(rows[0]?.p_q ?? 0, n, urgent);
      if (!cap.ok) {
        await client.query('ROLLBACK');
        await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
        const s = cap.retryAfterSec ?? 60;
        return json({ error: cap.error, rule: cap.rule, retry_after: s }, 429, { 'Retry-After': String(s) });
      }
    }

    await client.query(
      `INSERT INTO batches (id, unit_code, submitted_by, urgent, item_count) VALUES ($1, $2, $3, $4, $5)`,
      [batchId, user.unit_code, user.id, urgent, n],
    );
    // One INSERT per item, in upload order, so enqueue_order follows the order of the files.
    for (const s of staged) {
      await client.query(
        `INSERT INTO items (id, batch_id, unit_code, filename, mime_type, size_bytes, storage_path, urgent)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [s.id, batchId, user.unit_code, s.name, s.mime, s.file.size, path.join(finalDir, s.fileName), urgent],
      );
    }

    // Files reach their final place before rows become visible to the Dispatcher.
    await rename(tmpDir, finalDir);
    moved = true;
    await client.query('COMMIT');
  } catch (e) {
    console.error('[api/submit] transaction failed', e);
    if (client) await client.query('ROLLBACK').catch(() => {});
    await rm(moved ? finalDir : tmpDir, { recursive: true, force: true }).catch(() => {});
    return json({ error: 'บันทึกชุดงานไม่สำเร็จ' }, 500);
  } finally {
    client?.release();
  }

  return json(
    {
      ok: true,
      batch_id: batchId,
      unit: user.unit_code,
      urgent,
      count: n,
      items: staged.map((s) => ({ id: s.id, filename: s.name, status: 'QUEUED' })),
    },
    201,
  );
}
