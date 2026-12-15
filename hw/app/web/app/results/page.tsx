// web/app/results/page.tsx — หน้า /results (B08)
//
// DESIGN.md §7 ส่วนที่ 4 · REQUIREMENTS FR-06 · FR-07 · FR-10 (G12) · G8
//
// - Server Component: อ่านจาก PostgreSQL ตรง (ตาราง items / overrides / accounts ตาม db/schema.sql)
// - สิทธิ์ (G12): ไม่ได้ล็อกอิน หรือบทบาทดูผลไม่ได้ (admin) -> redirect /login
//   staff เห็นเฉพาะหน่วยงานตัวเอง · reviewer เห็นทุกหน่วยงาน (resultsUnitFilter จาก lib/rules)
// - หน้าเดียวไม่แบ่งหน้า (≥ 300 แถว) · ใหม่อยู่บน
// - result-row: data-item · data-unit · data-urgent · data-status · data-original-status ·
//   data-seq (ว่างเมื่อยังไม่ถูกหยิบ) · data-attempts (0–3) · data-upstream · data-request-id · แสดง P NH NM NV
// - override-open (เฉพาะ reviewer) เป็นปุ่มของฟอร์ม GET -> /results?override=<item id>
//   จึงมีกล่องแก้ผลเพียงกล่องเดียวในหน้า (data-testid ไม่ซ้ำ) และใช้ได้โดยไม่ต้องพึ่ง JS ฝั่งเบราว์เซอร์
// - กล่องแก้ผล: override-status · override-reason · override-submit · override-error
//   ส่งด้วย Server Action -> checkOverride (G8) -> INSERT overrides (เพิ่มอย่างเดียว) + UPDATE items.status
//   original_status ไม่ถูกแตะ · ผิดกติกา -> redirect กลับพร้อมข้อความใน override-error และไม่บันทึกอะไร
// - build-stamp อยู่ใน footer ของ app/layout.tsx (ทุกหน้า) จึงไม่ใส่ซ้ำที่นี่ (กัน data-testid ซ้ำ)
//
// Session: cookie "sg_session" = base64url(JSON{u,exp}).base64url(HMAC-SHA256(SESSION_SECRET, payload))
// เหมือน web/app/api/submit/route.ts · บทบาท/หน่วยงานอ่านใหม่จากตาราง accounts ทุกครั้ง

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Pool, type PoolClient } from 'pg';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { CSSProperties } from 'react';

import {
  STATUSES,
  canOverride,
  canSeeItem,
  canViewResults,
  checkOverride,
  resultsUnitFilter,
  type ItemStatus,
  type SessionUser,
} from '../../lib/rules';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

/* ------------------------------------------------------------------ */
/* DB + session (same contract as api/submit/route.ts)                 */
/* ------------------------------------------------------------------ */

const SESSION_COOKIE = 'sg_session';
const sessionSecret = (): string => process.env.SESSION_SECRET || 'sitegate-mock-session-secret';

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

interface Account extends SessionUser {
  id: number;
}

function usernameFromToken(token: string | undefined): string | null {
  if (!token) return null;
  let t = token;
  try {
    t = decodeURIComponent(token);
  } catch {
    /* keep raw */
  }
  const dot = t.lastIndexOf('.');
  if (dot <= 0) return null;
  const payload = t.slice(0, dot);
  const sig = Buffer.from(t.slice(dot + 1), 'base64url');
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

async function currentAccount(): Promise<Account | null> {
  const jar = await cookies();
  const username = usernameFromToken(jar.get(SESSION_COOKIE)?.value);
  if (!username) return null;
  const { rows } = await pool().query<Account>(
    'SELECT id, username, role, unit_code FROM accounts WHERE username = $1',
    [username],
  );
  return rows[0] ?? null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* ------------------------------------------------------------------ */
/* Server Action: override (G8 · G12)                                  */
/* ------------------------------------------------------------------ */

async function overrideAction(formData: FormData): Promise<void> {
  'use server';

  const itemId = String(formData.get('item_id') ?? '');
  const newStatus = String(formData.get('status') ?? '');
  const reason = String(formData.get('reason') ?? '');

  const back = (err?: string): string => {
    if (!err) return `/results?saved=${encodeURIComponent(itemId)}`;
    const q = new URLSearchParams({ override: itemId, err, st: newStatus, reason });
    return `/results?${q.toString()}`;
  };

  let user: Account | null;
  try {
    user = await currentAccount();
  } catch (e) {
    console.error('[results/override] session lookup failed', e);
    redirect(back('ระบบฐานข้อมูลไม่พร้อม'));
  }
  if (!user) redirect('/login');
  if (!canOverride(user)) redirect(back('ไม่มีสิทธิ์แก้ผล (เฉพาะผู้ตรวจทาน)'));
  if (!UUID_RE.test(itemId)) redirect(back('ไม่พบรายการ'));

  let error: string | undefined;
  let client: PoolClient | null = null;
  try {
    client = await pool().connect();
    await client.query('BEGIN');
    const { rows } = await client.query<{ status: ItemStatus; unit_code: string }>(
      'SELECT status, unit_code FROM items WHERE id = $1 FOR UPDATE',
      [itemId],
    );
    const item = rows[0];
    if (!item || !canSeeItem(user, item.unit_code)) {
      error = 'ไม่พบรายการ';
    } else {
      const check = checkOverride(user, item.status, newStatus, reason);
      if (!check.ok) {
        error = check.error ?? 'แก้ผลไม่สำเร็จ';
      } else {
        await client.query(
          `INSERT INTO overrides (item_id, edited_by, status_before, status_after, reason)
           VALUES ($1, $2, $3, $4, $5)`,
          [itemId, user.id, item.status, newStatus, reason.trim()],
        );
        // original_status is written once by the Dispatcher and never touched here.
        await client.query('UPDATE items SET status = $2 WHERE id = $1', [itemId, newStatus]);
      }
    }
    await client.query(error ? 'ROLLBACK' : 'COMMIT');
  } catch (e) {
    console.error('[results/override] transaction failed', e);
    if (client) await client.query('ROLLBACK').catch(() => {});
    error = 'บันทึกการแก้ผลไม่สำเร็จ';
  } finally {
    client?.release();
  }

  redirect(back(error));
}

/* ------------------------------------------------------------------ */
/* Data                                                                */
/* ------------------------------------------------------------------ */

interface OverrideHist {
  before: string;
  after: string;
  by: string;
  at: string;
  reason: string;
}

interface ResultRow {
  id: string;
  filename: string;
  unit_code: string;
  urgent: boolean;
  status: ItemStatus;
  original_status: string | null;
  seq: number | null;
  attempts: number;
  cnt_p: number;
  cnt_nh: number;
  cnt_nm: number;
  cnt_nv: number;
  x_upstream: string | null;
  request_id: string | null;
  last_error: string | null;
  created_at: Date;
  history: OverrideHist[] | null;
}

async function loadRows(unit: string | null): Promise<ResultRow[]> {
  const { rows } = await pool().query<ResultRow>(
    `SELECT i.id, i.filename, i.unit_code, i.urgent, i.status, i.original_status, i.seq, i.attempts,
            i.cnt_p, i.cnt_nh, i.cnt_nm, i.cnt_nv, i.x_upstream, i.request_id, i.last_error, i.created_at,
            (SELECT json_agg(json_build_object(
                      'before', o.status_before, 'after', o.status_after, 'by', a.username,
                      'at', to_char(o.edited_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI:SS'),
                      'reason', o.reason) ORDER BY o.edited_at, o.id)
               FROM overrides o JOIN accounts a ON a.id = o.edited_by
              WHERE o.item_id = i.id) AS history
       FROM items i
      WHERE ($1::text IS NULL OR i.unit_code = $1::text)
      ORDER BY i.created_at DESC, i.enqueue_order DESC`,
    [unit],
  );
  return rows;
}

/* ------------------------------------------------------------------ */
/* View                                                                */
/* ------------------------------------------------------------------ */

const STATUS_COLOR: Record<string, string> = {
  OK: '#15803d',
  WARN: '#b45309',
  ALERT: '#b91c1c',
  INVALID: '#6b21a8',
  ERROR: '#374151',
  QUEUED: '#2563eb',
  PROCESSING: '#0891b2',
};

const th: CSSProperties = { textAlign: 'left', padding: '6px 8px', borderBottom: '2px solid #cbd5e1', whiteSpace: 'nowrap' };
const td: CSSProperties = { padding: '6px 8px', borderBottom: '1px solid #e2e8f0', verticalAlign: 'top' };
const num: CSSProperties = { ...td, textAlign: 'right', fontVariantNumeric: 'tabular-nums' };
const btn: CSSProperties = { padding: '4px 10px', borderRadius: 6, border: '1px solid #94a3b8', background: '#f8fafc', cursor: 'pointer' };

const fmtTime = (d: Date): string =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(d);

function Badge({ s }: { s: string }) {
  return (
    <span style={{ color: '#fff', background: STATUS_COLOR[s] ?? '#64748b', borderRadius: 4, padding: '1px 6px', fontWeight: 600, fontSize: 12 }}>
      {s}
    </span>
  );
}

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined): string => (Array.isArray(v) ? v[0] ?? '' : v ?? '');

export default async function ResultsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;

  const user = await currentAccount();
  if (!user || !canViewResults(user)) redirect('/login');
  const filter = resultsUnitFilter(user);
  if (filter === false) redirect('/login');

  const rows = await loadRows(filter);
  const reviewer = canOverride(user);

  const overrideId = one(sp.override);
  const target = reviewer && overrideId ? rows.find((r) => r.id === overrideId) : undefined;
  const err = one(sp.err);
  const saved = one(sp.saved);
  const presetStatus = (STATUSES as readonly string[]).includes(one(sp.st)) ? one(sp.st) : target?.status;
  const presetReason = one(sp.reason);

  return (
    <main style={{ padding: '16px 20px', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, flexWrap: 'wrap' }}>
        <h1 style={{ margin: 0 }}>ผลการตรวจ</h1>
        <span style={{ color: '#475569' }}>
          {user.username} · {reviewer ? 'ผู้ตรวจทาน (ทุกไซต์)' : `ไซต์ ${user.unit_code}`} · {rows.length} รายการ
        </span>
        <a href="/results" style={{ marginLeft: 'auto' }}>รีเฟรช</a>
      </div>

      {saved && !target && (
        <p data-testid="override-saved" role="status" style={{ color: '#15803d' }}>
          บันทึกการแก้ผลแล้ว
        </p>
      )}

      {target && (
        <dialog
          open
          aria-labelledby="override-title"
          style={{ position: 'fixed', top: 80, zIndex: 50, border: '1px solid #94a3b8', borderRadius: 10, padding: 20, minWidth: 360, boxShadow: '0 10px 30px rgba(0,0,0,.2)' }}
        >
          <form action={overrideAction} style={{ display: 'grid', gap: 10 }}>
            <h2 id="override-title" style={{ margin: 0, fontSize: 18 }}>แก้ผล · {target.filename}</h2>
            <div style={{ color: '#475569', fontSize: 14 }}>
              ไซต์ {target.unit_code} · สถานะปัจจุบัน <Badge s={target.status} />
              {target.original_status && <> · ผลเดิมจากระบบ <Badge s={target.original_status} /></>}
            </div>
            <input type="hidden" name="item_id" value={target.id} />
            <label style={{ display: 'grid', gap: 4 }}>
              สถานะใหม่
              <select data-testid="override-status" name="status" defaultValue={presetStatus ?? 'OK'}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <label style={{ display: 'grid', gap: 4 }}>
              เหตุผล (อย่างน้อย 10 ตัวอักษร)
              <textarea data-testid="override-reason" name="reason" rows={3} defaultValue={presetReason} />
            </label>
            {err && (
              <p data-testid="override-error" role="alert" style={{ color: '#b91c1c', margin: 0 }}>
                {err}
              </p>
            )}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <a href="/results" style={{ ...btn, textDecoration: 'none', color: 'inherit' }}>ยกเลิก</a>
              <button type="submit" data-testid="override-submit" style={{ ...btn, background: '#1e40af', color: '#fff', borderColor: '#1e40af' }}>
                บันทึก
              </button>
            </div>
          </form>
        </dialog>
      )}

      <div style={{ overflowX: 'auto', marginTop: 12 }}>
        <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 14 }}>
          <thead>
            <tr>
              <th style={th}>ลำดับหยิบ</th>
              <th style={th}>ไฟล์</th>
              <th style={th}>ไซต์</th>
              <th style={th}>ด่วน</th>
              <th style={th}>สถานะ</th>
              <th style={th}>P</th>
              <th style={th}>NH</th>
              <th style={th}>NM</th>
              <th style={th}>NV</th>
              <th style={th}>ครั้งที่ส่ง</th>
              <th style={th}>Upstream</th>
              <th style={th}>Request ID</th>
              <th style={th}>เวลาส่ง</th>
              <th style={th}>ประวัติการแก้</th>
              {reviewer && <th style={th}></th>}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td style={td} colSpan={reviewer ? 15 : 14}>ยังไม่มีรายการ</td>
              </tr>
            )}
            {rows.map((r) => (
              <tr
                key={r.id}
                data-testid="result-row"
                data-id={r.id}
                data-item={r.filename}
                data-unit={r.unit_code}
                data-urgent={r.urgent ? 'true' : 'false'}
                data-status={r.status}
                data-original-status={r.original_status ?? ''}
                data-seq={r.seq == null ? '' : String(r.seq)}
                data-attempts={String(r.attempts)}
                data-upstream={r.x_upstream ?? ''}
                data-request-id={r.request_id ?? ''}
                style={r.id === target?.id ? { background: '#eff6ff' } : undefined}
              >
                <td style={num}>{r.seq ?? ''}</td>
                <td style={td}>{r.filename}</td>
                <td style={td}>{r.unit_code}</td>
                <td style={td}>{r.urgent ? 'ด่วน' : ''}</td>
                <td style={td}>
                  <Badge s={r.status} />
                  {r.original_status && r.original_status !== r.status && (
                    <span style={{ color: '#64748b', fontSize: 12 }}> (เดิม {r.original_status})</span>
                  )}
                  {r.status === 'ERROR' && r.last_error && (
                    <div style={{ color: '#64748b', fontSize: 12 }}>{r.last_error}</div>
                  )}
                </td>
                <td style={num} data-col="P">{r.cnt_p}</td>
                <td style={num} data-col="NH">{r.cnt_nh}</td>
                <td style={num} data-col="NM">{r.cnt_nm}</td>
                <td style={num} data-col="NV">{r.cnt_nv}</td>
                <td style={num}>{r.attempts}</td>
                <td style={{ ...td, fontFamily: 'monospace', fontSize: 12 }}>{r.x_upstream ?? ''}</td>
                <td style={{ ...td, fontFamily: 'monospace', fontSize: 12 }}>{r.request_id ?? ''}</td>
                <td style={{ ...td, whiteSpace: 'nowrap' }}>{fmtTime(new Date(r.created_at))}</td>
                <td style={{ ...td, fontSize: 12 }}>
                  {r.history?.length ? (
                    <ul data-testid="override-history" style={{ margin: 0, paddingLeft: 16 }}>
                      {r.history.map((h, i) => (
                        <li key={i}>
                          {h.before} → {h.after} · {h.by} · {h.at} · {h.reason}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </td>
                {reviewer && (
                  <td style={td}>
                    <form method="get" action="/results" style={{ margin: 0 }}>
                      <input type="hidden" name="override" value={r.id} />
                      <button type="submit" data-testid="override-open" style={btn}>
                        แก้ผล
                      </button>
                    </form>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
