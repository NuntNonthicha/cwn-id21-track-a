// web/lib/rules.ts — SiteGate Rule Engine (single source of truth for every rule number)
//
// R1–R4 + G7 (status) · G1/G2/G3/G6 (submit) · G4 (dispatch order) · G5 (retry)
// G8 (override reason) · G9/G10 (daily OK rate + red flag) · G11 (CSV) · G12 (roles)
// BUG_MODE=1 changes exactly 3 boundaries (see BUGS-SECRET.md): R3 · R4 · G6.
//
// All boundary comparisons use integers only. Character counts use Unicode code points
// after trimming. Dates use Asia/Bangkok (UTC+7, no DST).
//
// Self-test (no extra files / deps; Node >= 22.6):
//   node --experimental-strip-types -e "import('./web/lib/rules.ts').then(m=>process.exit(m.runSelfTest().failed?1:0))"
//
// NOTE: only erasable TypeScript syntax is used (no enum/namespace) so the file runs under
// Node type-stripping as well as in Next.js.

/* ------------------------------------------------------------------ */
/* BUG_MODE (read per call so tests can toggle it)                     */
/* ------------------------------------------------------------------ */

declare const process: { env: Record<string, string | undefined> };

export function isBugMode(): boolean {
  return typeof process !== 'undefined' && process.env?.BUG_MODE?.trim() === '1';
}

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */

// R1–R4
export const HARDHAT_ALERT_MIN = 1; // R1: NH >= 1 -> ALERT
export const MASK_WARN_EQ = 1; // R2: NM == 1 -> WARN
export const MASK_ALERT_MIN = 2; // R2: NM >= 2 -> ALERT
export const VEST_WARN_MAX_PCT = 50; // R3: NV*100 <= 50*P -> WARN, else ALERT
export const MIN_PERSONS = 1; // R4: P < 1 -> INVALID
export const MAX_PERSONS = 15; // R4: P > 15 (P >= 16) -> INVALID

// G1–G6
export const MIN_BATCH = 1; // G1
export const MAX_BATCH = 30; // G1
export const MAX_BYTES = 5 * 1024 * 1024; // G2: 5,242,880
export const MAX_URGENT_BATCH = 5; // G3
export const URGENT_STREAK_MAX = 4; // G4
export const MAX_ATTEMPTS = 3; // G5
export const ATTEMPT_TIMEOUT_MS = 60_000; // G5
export const QUEUE_CAP = 200; // G6
export const RETRY_AFTER_MIN_SEC = 60; // G6
export const RETRY_AFTER_DIVISOR = 8; // G6

// G8–G10
export const MIN_REASON_CHARS = 10; // G8
export const RED_RATE10_BELOW = 900; // G10: rate10 < 900 (i.e. < 90.0%) -> red

// G11
export const CSV_COLUMNS = ['date', 'unit', 'total', 'ok', 'warn', 'alert', 'invalid', 'error', 'ok_rate'] as const;
export const CSV_HEADER = CSV_COLUMNS.join(',');

// Mock
export const MOCK_DEFAULT = { P: 3, NH: 0, NM: 0, NV: 0 } as const;
export const MOCK_MAX_COUNT = 999;
export const MOCK_NAME_RE = /^p(\d+)_nh(\d+)_nm(\d+)_nv(\d+)(_.*)?$/i;

export const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type Status = 'OK' | 'WARN' | 'ALERT' | 'INVALID';
export type FinalStatus = Status | 'ERROR';
export type ItemStatus = 'QUEUED' | 'PROCESSING' | FinalStatus;
export const STATUSES: readonly Status[] = ['OK', 'WARN', 'ALERT', 'INVALID'];
export const FINAL_STATUSES: readonly FinalStatus[] = ['OK', 'WARN', 'ALERT', 'INVALID', 'ERROR'];

export interface Answer {
  P: number;
  NH: number;
  NM: number;
  NV: number;
}

export type Role = 'staff' | 'reviewer' | 'admin';
export interface SessionUser {
  username: string;
  role: Role;
  unit_code: string | null; // staff: 'U1' / 'U2' · reviewer/admin: null
}

export interface RuleResult<T = undefined> {
  ok: boolean;
  httpStatus: number; // 200/201 when ok
  error?: string;
  rule?: string; // which rule rejected (G1, G2, ...)
  retryAfterSec?: number; // G6 only
  value?: T;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const isNonNegInt = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0;

/** Unicode code-point length after trimming leading/trailing whitespace. */
export function codePointLength(s: string): number {
  return [...(s ?? '').trim()].length;
}

/* ------------------------------------------------------------------ */
/* R1–R4 + G7                                                          */
/* ------------------------------------------------------------------ */

/** G7 rank: INVALID > ALERT > WARN > OK */
export const STATUS_RANK: Record<Status, number> = { OK: 0, WARN: 1, ALERT: 2, INVALID: 3 };

export function maxStatus(...xs: Status[]): Status {
  return xs.reduce<Status>((a, b) => (STATUS_RANK[b] > STATUS_RANK[a] ? b : a), 'OK');
}

/** R1: NH >= 1 -> ALERT */
export function ruleR1(a: Answer): Status {
  return a.NH >= HARDHAT_ALERT_MIN ? 'ALERT' : 'OK';
}

/** R2: NM == 1 -> WARN · NM >= 2 -> ALERT */
export function ruleR2(a: Answer): Status {
  if (a.NM >= MASK_ALERT_MIN) return 'ALERT';
  if (a.NM === MASK_WARN_EQ) return 'WARN';
  return 'OK';
}

// BUG-01 · R3: <= becomes < at exactly 50%
const vestIsWarn = (nv: number, p: number): boolean =>
  isBugMode() ? nv * 100 < VEST_WARN_MAX_PCT * p : nv * 100 <= VEST_WARN_MAX_PCT * p;

/** R3: NV >= 1 and NV*100 <= 50*P -> WARN · NV >= 1 and NV*100 > 50*P -> ALERT */
export function ruleR3(a: Answer): Status {
  if (a.NV < 1) return 'OK';
  return vestIsWarn(a.NV, a.P) ? 'WARN' : 'ALERT';
}

// BUG-02 · R4: upper line moves from 16 to 17
const tooManyPersons = (p: number): boolean => p > MAX_PERSONS + (isBugMode() ? 1 : 0);

/** R4: P == 0 or P >= 16 -> INVALID */
export function ruleR4(a: Answer): Status {
  return a.P < MIN_PERSONS || tooManyPersons(a.P) ? 'INVALID' : 'OK';
}

/** Validates an `answer` object (integers 0..999). */
export function isValidAnswer(a: unknown): a is Answer {
  if (!a || typeof a !== 'object') return false;
  const o = a as Record<string, unknown>;
  return (['P', 'NH', 'NM', 'NV'] as const).every((k) => isNonNegInt(o[k]) && (o[k] as number) <= MOCK_MAX_COUNT);
}

/** FR-05: answer -> status (R1–R4 combined via G7). Throws on invalid input. */
export function evaluateStatus(a: Answer): Status {
  if (!isValidAnswer(a)) throw new Error('invalid answer');
  return maxStatus(ruleR1(a), ruleR2(a), ruleR3(a), ruleR4(a));
}

/* ------------------------------------------------------------------ */
/* Mock filename -> answer (AS-2)                                      */
/* ------------------------------------------------------------------ */

export function stripExtension(filename: string): string {
  const base = (filename ?? '').split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(0, dot) : base;
}

export function parseMockFilename(filename: string): Answer {
  const m = MOCK_NAME_RE.exec(stripExtension(filename));
  if (!m) return { ...MOCK_DEFAULT };
  const [P, NH, NM, NV] = [m[1], m[2], m[3], m[4]].map((x) => parseInt(x, 10));
  if ([P, NH, NM, NV].some((v) => !Number.isFinite(v) || v > MOCK_MAX_COUNT)) return { ...MOCK_DEFAULT };
  return { P, NH, NM, NV };
}

/* ------------------------------------------------------------------ */
/* G1 · G2 · G3 · G6 (POST /api/submit)                                */
/* ------------------------------------------------------------------ */

/** G1: 1..30 items per batch */
export function checkBatchSize(n: number): RuleResult {
  if (!isNonNegInt(n) || n < MIN_BATCH || n > MAX_BATCH)
    return { ok: false, httpStatus: 400, rule: 'G1', error: `ส่งได้ชุดละ ${MIN_BATCH}–${MAX_BATCH} รูป` };
  return { ok: true, httpStatus: 200 };
}

/** G3: urgent batch <= 5 items */
export function checkUrgentSize(n: number, urgent: boolean): RuleResult {
  if (urgent && n > MAX_URGENT_BATCH)
    return { ok: false, httpStatus: 400, rule: 'G3', error: `ชุดด่วนส่งได้ไม่เกิน ${MAX_URGENT_BATCH} รูป` };
  return { ok: true, httpStatus: 200 };
}

export type ImageKind = 'jpeg' | 'png';
const JPEG_MAGIC = [0xff, 0xd8, 0xff];
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export function kindFromExtension(filename: string): ImageKind | null {
  const m = /\.([^.\\/]+)$/.exec(filename ?? '');
  const ext = m ? m[1].toLowerCase() : '';
  if (ext === 'jpg' || ext === 'jpeg') return 'jpeg';
  if (ext === 'png') return 'png';
  return null;
}

export function kindFromMagic(head: ArrayLike<number> | null | undefined): ImageKind | null {
  if (!head) return null;
  const starts = (sig: number[]) => head.length >= sig.length && sig.every((b, i) => head[i] === b);
  if (starts(JPEG_MAGIC)) return 'jpeg';
  if (starts(PNG_MAGIC)) return 'png';
  return null;
}

export interface UploadFileInfo {
  name: string;
  size: number; // bytes
  head: ArrayLike<number>; // first >= 8 bytes of the file
}

/** G2 for one file: extension AND magic bytes must agree on JPEG/PNG (AS-4) · size <= 5,242,880 */
export function checkFile(f: UploadFileInfo): RuleResult {
  const byExt = kindFromExtension(f.name);
  const byMagic = kindFromMagic(f.head);
  if (!byExt || !byMagic || byExt !== byMagic)
    return { ok: false, httpStatus: 400, rule: 'G2', error: `ไฟล์ ${f.name} ไม่ใช่ภาพ JPG หรือ PNG` };
  if (!isNonNegInt(f.size) || f.size > MAX_BYTES)
    return { ok: false, httpStatus: 400, rule: 'G2', error: `ไฟล์ ${f.name} ใหญ่เกิน 5 MB` };
  return { ok: true, httpStatus: 200 };
}

/** G1 -> G3 -> G2 (whole batch rejected on any failure). G6 is checked separately inside the DB lock. */
export function validateBatch(files: UploadFileInfo[], urgent: boolean): RuleResult {
  const n = files?.length ?? 0;
  const g1 = checkBatchSize(n);
  if (!g1.ok) return g1;
  const g3 = checkUrgentSize(n, urgent);
  if (!g3.ok) return g3;
  for (const f of files) {
    const g2 = checkFile(f);
    if (!g2.ok) return g2;
  }
  return { ok: true, httpStatus: 200 };
}

// BUG-03 · G6: accept ceiling moves from 200 to 201 · Retry-After still computed from QUEUE_CAP
/** G6: normal batch accepted when P_q + n <= 200 */
export const acceptsNormalBatch = (pQ: number, n: number): boolean => pQ + n <= QUEUE_CAP + (isBugMode() ? 1 : 0);

/** G6: Retry-After = max(60, ceil((P_q + n - 200) / 8) * 60) */
export const retryAfterSec = (pQ: number, n: number): number =>
  Math.max(RETRY_AFTER_MIN_SEC, Math.ceil((pQ + n - QUEUE_CAP) / RETRY_AFTER_DIVISOR) * 60);

/** G6 full check. Urgent batches are never counted nor rejected by this rule. */
export function checkQueueCap(pQ: number, n: number, urgent: boolean): RuleResult {
  if (urgent || acceptsNormalBatch(pQ, n)) return { ok: true, httpStatus: 201 };
  const s = retryAfterSec(pQ, n);
  return { ok: false, httpStatus: 429, rule: 'G6', retryAfterSec: s, error: `คิวรูปปกติเต็ม ลองใหม่ใน ${s} วินาที` };
}

/* ------------------------------------------------------------------ */
/* G4 · urgent 4 : normal 1                                            */
/* ------------------------------------------------------------------ */

export interface DispatchState {
  consecutiveUrgent: number; // urgent picks since the last normal pick
  hasUrgent: boolean; // any urgent QUEUED
  hasNormal: boolean; // any normal QUEUED
}

/** G4: which queue to pick next ('urgent' | 'normal' | null when nothing is queued). */
export function nextPickKind(s: DispatchState): 'urgent' | 'normal' | null {
  if (s.hasNormal && s.consecutiveUrgent >= URGENT_STREAK_MAX) return 'normal';
  if (s.hasUrgent) return 'urgent';
  if (s.hasNormal) return 'normal';
  return null;
}

export function nextConsecutiveUrgent(prev: number, pickedUrgent: boolean): number {
  return pickedUrgent ? prev + 1 : 0;
}

/** Pure simulation of G4 over arrival-ordered items (used by tests / dispatcher reasoning). */
export function simulateDispatchOrder<T extends { urgent: boolean }>(items: T[], startStreak = 0): T[] {
  const urgentQ = items.filter((i) => i.urgent);
  const normalQ = items.filter((i) => !i.urgent);
  const out: T[] = [];
  let streak = startStreak;
  for (;;) {
    const kind = nextPickKind({ consecutiveUrgent: streak, hasUrgent: urgentQ.length > 0, hasNormal: normalQ.length > 0 });
    if (!kind) break;
    const it = (kind === 'urgent' ? urgentQ : normalQ).shift() as T;
    out.push(it);
    streak = nextConsecutiveUrgent(streak, kind === 'urgent');
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* G5 · at most 3 attempts                                             */
/* ------------------------------------------------------------------ */

/** Success = HTTP 200 within 60 s (exceeding 60 s counts as a failure). */
export function isAttemptSuccess(httpStatus: number | null, elapsedMs: number): boolean {
  return httpStatus === 200 && elapsedMs <= ATTEMPT_TIMEOUT_MS;
}

/** After a failed attempt number `attempts` (1-based): retry or give up with ERROR. Never a 4th attempt. */
export function afterFailure(attempts: number): 'RETRY' | 'ERROR' {
  return attempts < MAX_ATTEMPTS ? 'RETRY' : 'ERROR';
}

/* ------------------------------------------------------------------ */
/* G8 · override                                                       */
/* ------------------------------------------------------------------ */

/** G8: reason >= 10 code points after trim */
export function isValidOverrideReason(reason: string): boolean {
  return typeof reason === 'string' && codePointLength(reason) >= MIN_REASON_CHARS;
}

/** G8 + G12 + AS-7: full override check. */
export function checkOverride(
  user: SessionUser | null,
  currentStatus: ItemStatus,
  newStatus: string,
  reason: string,
): RuleResult {
  if (!user) return { ok: false, httpStatus: 401, rule: 'G12', error: 'กรุณาเข้าสู่ระบบ' };
  if (!canOverride(user)) return { ok: false, httpStatus: 403, rule: 'G12', error: 'ไม่มีสิทธิ์แก้ผล' };
  if (!(STATUSES as readonly string[]).includes(currentStatus))
    return { ok: false, httpStatus: 409, rule: 'G8', error: 'แก้ได้เฉพาะรายการที่มีผล OK/WARN/ALERT/INVALID' };
  if (!(STATUSES as readonly string[]).includes(newStatus))
    return { ok: false, httpStatus: 400, rule: 'G8', error: 'สถานะใหม่ต้องเป็น OK/WARN/ALERT/INVALID' };
  if (!isValidOverrideReason(reason))
    return { ok: false, httpStatus: 400, rule: 'G8', error: `เหตุผลต้องมีอย่างน้อย ${MIN_REASON_CHARS} ตัวอักษร` };
  return { ok: true, httpStatus: 200 };
}

/* ------------------------------------------------------------------ */
/* G9 · G10 · G11 · report                                             */
/* ------------------------------------------------------------------ */

export interface StatusCounts {
  ok: number;
  warn: number;
  alert: number;
  invalid: number;
  error: number;
}

/** G9: rate in units of 0.1% rounded half-up; null when denominator is 0. */
export function okRate10(ok: number, warn: number, alert: number): number | null {
  const d = ok + warn + alert;
  if (d <= 0) return null;
  return Math.floor((2000 * ok + d) / (2 * d));
}

/** "90.0" or "NA" */
export function formatRate10(rate10: number | null): string {
  if (rate10 === null) return 'NA';
  return `${Math.floor(rate10 / 10)}.${rate10 % 10}`;
}

export function okRateText(ok: number, warn: number, alert: number): string {
  return formatRate10(okRate10(ok, warn, alert));
}

/** G10: red when rate < 90.0 (rate10 < 900) · NA is not red */
export function isRed(rate10: number | null): boolean {
  return rate10 !== null && rate10 < RED_RATE10_BELOW;
}

export function alertFlag(rate10: number | null): 'red' | 'none' {
  return isRed(rate10) ? 'red' : 'none';
}

export function countStatuses(statuses: Iterable<string>): StatusCounts {
  const c: StatusCounts = { ok: 0, warn: 0, alert: 0, invalid: 0, error: 0 };
  for (const s of statuses) {
    if (s === 'OK') c.ok++;
    else if (s === 'WARN') c.warn++;
    else if (s === 'ALERT') c.alert++;
    else if (s === 'INVALID') c.invalid++;
    else if (s === 'ERROR') c.error++;
  }
  return c;
}

export interface ReportRow extends StatusCounts {
  date: string;
  unit: string;
  total: number;
  rate10: number | null;
  okRate: string; // "90.0" | "NA"
  alert_flag: 'red' | 'none';
}

/** Build one report row from final statuses (after overrides) of a unit on a Bangkok date. */
export function buildReportRow(date: string, unit: string, c: StatusCounts): ReportRow {
  const rate10 = okRate10(c.ok, c.warn, c.alert);
  return {
    date,
    unit,
    ...c,
    total: c.ok + c.warn + c.alert + c.invalid + c.error,
    rate10,
    okRate: formatRate10(rate10),
    alert_flag: alertFlag(rate10),
  };
}

const csvCell = (v: string | number): string => {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** G11: one CSV line in CSV_COLUMNS order */
export function csvLine(r: ReportRow): string {
  return [r.date, r.unit, r.total, r.ok, r.warn, r.alert, r.invalid, r.error, r.okRate].map(csvCell).join(',');
}

export function buildCsv(rows: ReportRow[]): string {
  return [CSV_HEADER, ...rows.map(csvLine)].join('\n') + '\n';
}

/* ------------------------------------------------------------------ */
/* Asia/Bangkok date                                                   */
/* ------------------------------------------------------------------ */

/** 'YYYY-MM-DD' in Asia/Bangkok (UTC+7, no DST) */
export function bangkokDate(d: Date = new Date()): string {
  return new Date(d.getTime() + BANGKOK_OFFSET_MS).toISOString().slice(0, 10);
}

export function isValidDateString(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s ?? '')) return false;
  const t = Date.parse(`${s}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s;
}

/* ------------------------------------------------------------------ */
/* G12 · permissions                                                   */
/* ------------------------------------------------------------------ */

export type Page = '/submit' | '/results' | '/report' | '/telemetry';

export const canSubmit = (u: SessionUser | null): boolean => !!u && u.role === 'staff' && !!u.unit_code;
export const canViewResults = (u: SessionUser | null): boolean => !!u && (u.role === 'staff' || u.role === 'reviewer');
export const canOverride = (u: SessionUser | null): boolean => !!u && u.role === 'reviewer';
export const canViewReport = (u: SessionUser | null): boolean => !!u && u.role === 'reviewer';
export const canViewTelemetry = (u: SessionUser | null): boolean => !!u && u.role === 'admin';

/** Item visibility: staff sees own unit only · reviewer sees all · admin sees none */
export function canSeeItem(u: SessionUser | null, itemUnit: string): boolean {
  if (!u) return false;
  if (u.role === 'reviewer') return true;
  if (u.role === 'staff') return !!u.unit_code && u.unit_code === itemUnit;
  return false;
}

/** Unit filter for SQL: null = all units · string = only that unit · false = nothing */
export function resultsUnitFilter(u: SessionUser | null): string | null | false {
  if (!u) return false;
  if (u.role === 'reviewer') return null;
  if (u.role === 'staff' && u.unit_code) return u.unit_code;
  return false;
}

export function canAccessPage(u: SessionUser | null, page: Page): boolean {
  switch (page) {
    case '/submit':
      return canSubmit(u);
    case '/results':
      return canViewResults(u);
    case '/report':
      return canViewReport(u);
    case '/telemetry':
      return canViewTelemetry(u);
    default:
      return false;
  }
}

/** API guard: 401 when not logged in, 403 when role lacks permission. */
export function apiGuard(u: SessionUser | null, allowed: (u: SessionUser | null) => boolean): RuleResult {
  if (!u) return { ok: false, httpStatus: 401, rule: 'G12', error: 'กรุณาเข้าสู่ระบบ' };
  if (!allowed(u)) return { ok: false, httpStatus: 403, rule: 'G12', error: 'ไม่มีสิทธิ์' };
  return { ok: true, httpStatus: 200 };
}

/** Landing page after login per role. */
export function homePath(u: SessionUser): Page {
  if (u.role === 'admin') return '/telemetry';
  if (u.role === 'reviewer') return '/results';
  return '/submit';
}

/* ================================================================== */
/* Unit tests (embedded; boundary values from TEST-DATA.md)            */
/* ================================================================== */

/** TEST-DATA.md §2.1 + §2.2 (26 rows): [filename, P, NH, NM, NV, expected] */
export const STATUS_CASES: ReadonlyArray<readonly [string, number, number, number, number, Status]> = [
  ['p5_nh0_nm0_nv0_r1.jpg', 5, 0, 0, 0, 'OK'], // TC-R1-1
  ['p5_nh1_nm0_nv0.jpg', 5, 1, 0, 0, 'ALERT'], // TC-R1-2
  ['p5_nh2_nm0_nv0.jpg', 5, 2, 0, 0, 'ALERT'], // TC-R1-3
  ['p5_nh0_nm0_nv0_r2.jpg', 5, 0, 0, 0, 'OK'], // TC-R2-1
  ['p5_nh0_nm1_nv0.jpg', 5, 0, 1, 0, 'WARN'], // TC-R2-2
  ['p5_nh0_nm2_nv0.jpg', 5, 0, 2, 0, 'ALERT'], // TC-R2-3
  ['p5_nh0_nm3_nv0.jpg', 5, 0, 3, 0, 'ALERT'], // TC-R2-4
  ['p4_nh0_nm0_nv1.jpg', 4, 0, 0, 1, 'WARN'], // TC-R3-1
  ['p4_nh0_nm0_nv2.jpg', 4, 0, 0, 2, 'WARN'], // TC-R3-2 (BUG-01)
  ['p4_nh0_nm0_nv3.jpg', 4, 0, 0, 3, 'ALERT'], // TC-R3-3
  ['p0_nh0_nm0_nv0.jpg', 0, 0, 0, 0, 'INVALID'], // TC-R4-1
  ['p1_nh0_nm0_nv0.jpg', 1, 0, 0, 0, 'OK'], // TC-R4-2
  ['p2_nh0_nm0_nv0.jpg', 2, 0, 0, 0, 'OK'], // TC-R4-3
  ['p15_nh0_nm0_nv0.jpg', 15, 0, 0, 0, 'OK'], // TC-R4-4
  ['p16_nh0_nm0_nv0.jpg', 16, 0, 0, 0, 'INVALID'], // TC-R4-5 (BUG-02)
  ['p17_nh0_nm0_nv0.jpg', 17, 0, 0, 0, 'INVALID'], // TC-R4-6
  ['p16_nh1_nm0_nv0.jpg', 16, 1, 0, 0, 'INVALID'], // TC-PRI-1 (BUG-02 -> ALERT)
  ['gate.jpg', 3, 0, 0, 0, 'OK'], // TC-MOCK-1
  ['p5_nh0_nm1_nv3.jpg', 5, 0, 1, 3, 'ALERT'], // TC-PRI-2
  ['p0_nh0_nm0_nv1.jpg', 0, 0, 0, 1, 'INVALID'], // TC-PRI-3
  ['p5_nh1_nm1_nv1.jpg', 5, 1, 1, 1, 'ALERT'], // TC-PRI-4
  ['p15_nh0_nm1_nv0.jpg', 15, 0, 1, 0, 'WARN'], // TC-PRI-5
  ['p1_nh0_nm0_nv1.jpg', 1, 0, 0, 1, 'ALERT'], // TC-R3-4
  ['p2_nh0_nm0_nv1.jpg', 2, 0, 0, 1, 'WARN'], // TC-R3-5
  ['p6_nh0_nm1_nv3_a.jpg', 6, 0, 1, 3, 'WARN'], // TC-MOCK-2
  ['p1000_nh0_nm0_nv0.jpg', 3, 0, 0, 0, 'OK'], // TC-MOCK-3
];

/** Expected changes under BUG_MODE=1 (all other STATUS_CASES must stay the same). */
export const BUG_STATUS_OVERRIDES: Readonly<Record<string, Status>> = {
  'p4_nh0_nm0_nv2.jpg': 'ALERT', // BUG-01 (exactly 50%)
  'p2_nh0_nm0_nv1.jpg': 'ALERT', // BUG-01 (exactly 50%, same R3 line)
  'p6_nh0_nm1_nv3_a.jpg': 'ALERT', // BUG-01 (exactly 50%, same R3 line)
  'p16_nh0_nm0_nv0.jpg': 'OK', // BUG-02
  'p16_nh1_nm0_nv0.jpg': 'ALERT', // BUG-02 via G7
};

export interface SelfTestReport {
  passed: number;
  failed: number;
  failures: string[];
}

export function runSelfTest(log: (s: string) => void = (s) => console.log(s)): SelfTestReport {
  const failures: string[] = [];
  let passed = 0;
  const eq = (name: string, got: unknown, want: unknown) => {
    const g = JSON.stringify(got);
    const w = JSON.stringify(want);
    if (g === w) passed++;
    else failures.push(`${name}: got ${g} want ${w}`);
  };
  const savedBug = process.env.BUG_MODE;
  const jpegHead = [0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46];
  const pngHead = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const gifHead = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0];
  const textHead = [...'not an image'].map((c) => c.charCodeAt(0));
  const jpg = (name: string, size = 15_000) => ({ name, size, head: jpegHead });
  const many = (n: number) => Array.from({ length: n }, (_, i) => jpg(`p5_nh0_nm0_nv0_${i + 1}.jpg`));
  const staff1: SessionUser = { username: 'staff1', role: 'staff', unit_code: 'U1' };
  const staff2: SessionUser = { username: 'staff2', role: 'staff', unit_code: 'U2' };
  const reviewer1: SessionUser = { username: 'reviewer1', role: 'reviewer', unit_code: null };
  const admin1: SessionUser = { username: 'admin1', role: 'admin', unit_code: null };

  try {
    for (const bug of [false, true]) {
      process.env.BUG_MODE = bug ? '1' : '0';
      const tag = bug ? '[BUG]' : '[OK]';

      // R1–R4 + G7 + mock parsing (26 rows)
      for (const [file, P, NH, NM, NV, want] of STATUS_CASES) {
        const a = parseMockFilename(file);
        eq(`${tag} parse ${file}`, a, { P, NH, NM, NV });
        const expected = bug && BUG_STATUS_OVERRIDES[file] ? BUG_STATUS_OVERRIDES[file] : want;
        eq(`${tag} status ${file}`, evaluateStatus(a), expected);
      }

      // G1: 0 reject · 1 accept · 30 accept · 31 reject (unchanged in BUG_MODE)
      eq(`${tag} G1 0`, validateBatch([], false).ok, false);
      eq(`${tag} G1 1`, validateBatch(many(1), false).ok, true);
      eq(`${tag} G1 30`, validateBatch(many(30), false).ok, true);
      eq(`${tag} G1 31`, validateBatch(many(31), false).rule, 'G1');

      // G2 size: 5,242,879 / 5,242,880 accept · 5,242,881 reject whole batch
      eq(`${tag} G2 MAX_BYTES`, MAX_BYTES, 5_242_880);
      eq(`${tag} G2 79`, validateBatch([jpg('p5_nh0_nm0_nv0_sz79.jpg', 5_242_879), jpg('a.jpg')], false).ok, true);
      eq(`${tag} G2 80`, validateBatch([jpg('p5_nh0_nm0_nv0_sz80.jpg', 5_242_880), jpg('a.jpg')], false).ok, true);
      eq(`${tag} G2 81`, validateBatch([jpg('p5_nh0_nm0_nv0_sz81.jpg', 5_242_881), jpg('a.jpg')], false).rule, 'G2');
      // G2 type
      eq(`${tag} G2 png`, checkFile({ name: 'p5_nh0_nm0_nv0_png.png', size: 9000, head: pngHead }).ok, true);
      eq(`${tag} G2 JPEG upper ext`, checkFile({ name: 'X.JPEG', size: 9000, head: jpegHead }).ok, true);
      eq(`${tag} G2 fake jpg`, validateBatch([jpg('ok.jpg'), { name: 'p5_nh0_nm0_nv0_fake.jpg', size: 12, head: textHead }], false).rule, 'G2');
      eq(`${tag} G2 gif`, checkFile({ name: 'p5_nh0_nm0_nv0.gif', size: 9000, head: gifHead }).ok, false);
      eq(`${tag} G2 gif renamed`, checkFile({ name: 'x.jpg', size: 9000, head: gifHead }).ok, false);
      eq(`${tag} G2 png bytes as .jpg`, checkFile({ name: 'x.jpg', size: 9000, head: pngHead }).ok, false);
      eq(`${tag} G2 no ext`, checkFile({ name: 'jpg', size: 9000, head: jpegHead }).ok, false);

      // G3: urgent 4 / 5 accept · 6 reject · normal 6 accept
      eq(`${tag} G3 4`, validateBatch(many(4), true).ok, true);
      eq(`${tag} G3 5`, validateBatch(many(5), true).ok, true);
      eq(`${tag} G3 6`, validateBatch(many(6), true).rule, 'G3');
      eq(`${tag} G3 normal 6`, validateBatch(many(6), false).ok, true);
      eq(`${tag} G3 urgent 0 -> G1`, validateBatch([], true).rule, 'G1');

      // G4: TEST-DATA §3 scenario (normal 10, urgent 10) and no-normal scenario
      const items = [
        ...Array.from({ length: 10 }, (_, i) => ({ id: `n${String(i + 1).padStart(2, '0')}`, urgent: false })),
        ...Array.from({ length: 10 }, (_, i) => ({ id: `u${String(i + 1).padStart(2, '0')}`, urgent: true })),
      ];
      eq(
        `${tag} G4 order`,
        simulateDispatchOrder(items).map((x) => x.id),
        ['u01', 'u02', 'u03', 'u04', 'n01', 'u05', 'u06', 'u07', 'u08', 'n02', 'u09', 'u10',
          'n03', 'n04', 'n05', 'n06', 'n07', 'n08', 'n09', 'n10'],
      );
      eq(`${tag} G4 streak3+normal`, nextPickKind({ consecutiveUrgent: 3, hasUrgent: true, hasNormal: true }), 'urgent');
      eq(`${tag} G4 streak4+normal`, nextPickKind({ consecutiveUrgent: 4, hasUrgent: true, hasNormal: true }), 'normal');
      eq(`${tag} G4 streak4 no normal`, nextPickKind({ consecutiveUrgent: 4, hasUrgent: true, hasNormal: false }), 'urgent');
      eq(`${tag} G4 streak9 no normal`, nextPickKind({ consecutiveUrgent: 9, hasUrgent: true, hasNormal: false }), 'urgent');
      eq(`${tag} G4 empty`, nextPickKind({ consecutiveUrgent: 0, hasUrgent: false, hasNormal: false }), null);
      eq(
        `${tag} G4 6 urgent only`,
        simulateDispatchOrder(Array.from({ length: 6 }, (_, i) => ({ id: i + 1, urgent: true }))).map((x) => x.id),
        [1, 2, 3, 4, 5, 6],
      );

      // G5: fail 2 then success on 3rd · fail 3 -> ERROR · timeout 59s ok / >60s fail
      eq(`${tag} G5 after fail 1`, afterFailure(1), 'RETRY');
      eq(`${tag} G5 after fail 2`, afterFailure(2), 'RETRY');
      eq(`${tag} G5 after fail 3`, afterFailure(3), 'ERROR');
      eq(`${tag} G5 MAX_ATTEMPTS`, MAX_ATTEMPTS, 3);
      eq(`${tag} G5 200@59s`, isAttemptSuccess(200, 59_000), true);
      eq(`${tag} G5 200@60.001s`, isAttemptSuccess(200, 60_001), false);
      eq(`${tag} G5 500`, isAttemptSuccess(500, 100), false);
      eq(`${tag} G5 no response`, isAttemptSuccess(null, 100), false);

      // G6: 199 / 200 accept · 201 -> 429 + 60 (BUG-03: 201 accepted) · 202 / 208 -> 60 · 209 -> 120 · urgent never rejected
      eq(`${tag} G6 199`, checkQueueCap(180, 19, false).ok, true);
      eq(`${tag} G6 200`, checkQueueCap(199, 1, false).ok, true);
      const r201 = checkQueueCap(200, 1, false);
      if (bug) eq(`${tag} G6 201 (bug accepts)`, r201.ok, true);
      else eq(`${tag} G6 201`, [r201.ok, r201.httpStatus, r201.retryAfterSec], [false, 429, 60]);
      const r202 = checkQueueCap(200, 2, false);
      eq(`${tag} G6 202`, [r202.ok, r202.httpStatus, r202.retryAfterSec], [false, 429, 60]);
      eq(`${tag} G6 208`, checkQueueCap(200, 8, false).retryAfterSec, 60);
      eq(`${tag} G6 209`, checkQueueCap(200, 9, false).retryAfterSec, 120);
      eq(`${tag} G6 216/217`, [retryAfterSec(200, 16), retryAfterSec(200, 17)], [120, 180]);
      eq(`${tag} G6 urgent at cap`, checkQueueCap(200, 5, true).ok, true);

      // G7 ordering
      eq(`${tag} G7 rank`, maxStatus('OK', 'WARN', 'ALERT', 'INVALID'), 'INVALID');
      eq(`${tag} G7 alert>warn`, maxStatus('WARN', 'ALERT'), 'ALERT');

      // G8: 9 reject · 10 (after trim) accept · 11 accept · 'ผ่าน' reject · staff -> 403 · ERROR item not editable
      eq(`${tag} G8 len9`, codePointLength('คนยืนไกลๆ'), 9);
      eq(`${tag} G8 len10`, codePointLength('  เงาบังหมวก  '), 10);
      eq(`${tag} G8 len11`, codePointLength('หมวกเห็นชัด'), 11);
      eq(`${tag} G8 9`, checkOverride(reviewer1, 'WARN', 'OK', 'คนยืนไกลๆ').ok, false);
      eq(`${tag} G8 10`, checkOverride(reviewer1, 'WARN', 'OK', '  เงาบังหมวก  ').ok, true);
      eq(`${tag} G8 11`, checkOverride(reviewer1, 'WARN', 'OK', 'หมวกเห็นชัด').ok, true);
      eq(`${tag} G8 ผ่าน`, checkOverride(reviewer1, 'WARN', 'OK', 'ผ่าน').ok, false);
      eq(`${tag} G8 spaces only`, isValidOverrideReason('            '), false);
      eq(`${tag} G8 staff1`, checkOverride(staff1, 'WARN', 'OK', 'หมวกเห็นชัด').httpStatus, 403);
      eq(`${tag} G8 admin1`, checkOverride(admin1, 'WARN', 'OK', 'หมวกเห็นชัด').httpStatus, 403);
      eq(`${tag} G8 anon`, checkOverride(null, 'WARN', 'OK', 'หมวกเห็นชัด').httpStatus, 401);
      eq(`${tag} G8 ERROR item`, checkOverride(reviewer1, 'ERROR', 'OK', 'หมวกเห็นชัด').ok, false);
      eq(`${tag} G8 bad new status`, checkOverride(reviewer1, 'WARN', 'ERROR', 'หมวกเห็นชัด').ok, false);
      eq(`${tag} G8 re-override`, checkOverride(reviewer1, 'OK', 'ALERT', 'หมวกเห็นชัด').ok, true);

      // G9: NA · 1/16 -> 6.3 · 2/3 -> 66.7 · 9/10 -> 90.0 · 10/10 -> 100.0
      eq(`${tag} G9 NA`, buildReportRow('2026-12-15', 'U1', countStatuses(['INVALID', 'ERROR'])).okRate, 'NA');
      eq(`${tag} G9 NA total`, buildReportRow('2026-12-15', 'U1', countStatuses(['INVALID', 'ERROR'])).total, 2);
      eq(`${tag} G9 1/16`, okRateText(1, 15, 0), '6.3');
      eq(`${tag} G9 2/3`, okRateText(2, 1, 0), '66.7');
      eq(`${tag} G9 9/10`, okRateText(9, 1, 0), '90.0');
      eq(`${tag} G9 10/10`, okRateText(10, 0, 0), '100.0');
      eq(`${tag} G9 0/5`, okRateText(0, 2, 3), '0.0');
      eq(`${tag} G9 1/8 half-up`, okRateText(1, 7, 0), '12.5');
      eq(`${tag} G9 1/3`, okRateText(1, 2, 0), '33.3');

      // G10: 89.9 red · 90.0 none · 90.1 none · NA none (80/89 · 9/10 · 91/101 · 899/1000 · 900/1000 · 901/1000)
      eq(`${tag} G10 80/89`, [okRateText(80, 9, 0), alertFlag(okRate10(80, 9, 0))], ['89.9', 'red']);
      eq(`${tag} G10 9/10`, [okRateText(9, 1, 0), alertFlag(okRate10(9, 1, 0))], ['90.0', 'none']);
      eq(`${tag} G10 91/101`, [okRateText(91, 10, 0), alertFlag(okRate10(91, 10, 0))], ['90.1', 'none']);
      eq(`${tag} G10 899/1000`, [okRateText(899, 101, 0), alertFlag(okRate10(899, 101, 0))], ['89.9', 'red']);
      eq(`${tag} G10 900/1000`, [okRateText(900, 100, 0), alertFlag(okRate10(900, 100, 0))], ['90.0', 'none']);
      eq(`${tag} G10 901/1000`, [okRateText(901, 99, 0), alertFlag(okRate10(901, 99, 0))], ['90.1', 'none']);
      eq(`${tag} G10 NA`, alertFlag(okRate10(0, 0, 0)), 'none');

      // G11: header + U1 row after override (10 OK, 1 INVALID, 1 ERROR)
      const row = buildReportRow('2026-12-15', 'U1', { ok: 10, warn: 0, alert: 0, invalid: 1, error: 1 });
      eq(`${tag} G11 csv`, buildCsv([row]),
        'date,unit,total,ok,warn,alert,invalid,error,ok_rate\n2026-12-15,U1,12,10,0,0,1,1,100.0\n');
      const before = buildReportRow('2026-12-15', 'U1', { ok: 9, warn: 1, alert: 0, invalid: 1, error: 1 });
      eq(`${tag} G9 before override`, [before.okRate, before.total], ['90.0', 12]);

      // G12
      eq(`${tag} G12 staff2 sees U1`, canSeeItem(staff2, 'U1'), false);
      eq(`${tag} G12 staff1 sees U1`, canSeeItem(staff1, 'U1'), true);
      eq(`${tag} G12 reviewer sees U1/U2`, [canSeeItem(reviewer1, 'U1'), canSeeItem(reviewer1, 'U2')], [true, true]);
      eq(`${tag} G12 admin sees items`, canSeeItem(admin1, 'U1'), false);
      eq(`${tag} G12 filters`, [resultsUnitFilter(staff1), resultsUnitFilter(reviewer1), resultsUnitFilter(admin1)], ['U1', null, false]);
      eq(`${tag} G12 staff1 pages`, (['/submit', '/results', '/report', '/telemetry'] as Page[]).map((p) => canAccessPage(staff1, p)), [true, true, false, false]);
      eq(`${tag} G12 reviewer pages`, (['/submit', '/results', '/report', '/telemetry'] as Page[]).map((p) => canAccessPage(reviewer1, p)), [false, true, true, false]);
      eq(`${tag} G12 admin pages`, (['/submit', '/results', '/report', '/telemetry'] as Page[]).map((p) => canAccessPage(admin1, p)), [false, false, false, true]);
      eq(`${tag} G12 admin submit api`, apiGuard(admin1, canSubmit).httpStatus, 403);
      eq(`${tag} G12 anon api`, apiGuard(null, canSubmit).httpStatus, 401);
      eq(`${tag} G12 staff submit api`, apiGuard(staff1, canSubmit).httpStatus, 200);

      // Asia/Bangkok date
      eq(`${tag} BKK 16:59Z`, bangkokDate(new Date('2026-12-15T16:59:59Z')), '2026-12-15');
      eq(`${tag} BKK 17:00Z`, bangkokDate(new Date('2026-12-15T17:00:00Z')), '2026-12-16');
      eq(`${tag} date valid`, [isValidDateString('2026-12-15'), isValidDateString('2026-02-30'), isValidDateString('x')], [true, false, false]);

      // answer validation
      eq(`${tag} answer invalid`, [isValidAnswer({ P: 1, NH: 0, NM: 0 }), isValidAnswer({ P: -1, NH: 0, NM: 0, NV: 0 }), isValidAnswer({ P: 1.5, NH: 0, NM: 0, NV: 0 })], [false, false, false]);
    }
  } finally {
    if (savedBug === undefined) delete process.env.BUG_MODE;
    else process.env.BUG_MODE = savedBug;
  }

  for (const f of failures) log(`FAIL ${f}`);
  log(`rules self-test: ${passed} passed, ${failures.length} failed`);
  return { passed, failed: failures.length, failures };
}
