// web/app/telemetry/page.tsx — หน้า /telemetry (เฉพาะผู้ดูแลระบบ · G12) · DESIGN.md §6.5 · §7 ส่วนที่ 4
//
// - telemetry-pending = count(*) WHERE urgent = false AND status IN ('QUEUED','PROCESSING')  (= P_q ของ G6)
// - upstream-row 1 แถวต่อ upstream จากตาราง telemetry (Dispatcher เขียนตาม X-Upstream)
//   data-upstream · data-count = response_count · data-state:
//   "down" เมื่อ (ก) คำขอล่าสุดไป upstream นี้ล้มเหลว (last_fail_at > last_ok_at)
//            หรือ (ข) ไม่มีคำตอบจาก upstream นี้ใน 30 วินาทีล่าสุดขณะที่ upstream อื่นมี · มิฉะนั้น "up"

import type { CSSProperties } from 'react';

import { canViewTelemetry } from '../../lib/rules';
import AutoRefresh from '../_components/AutoRefresh';
import Header from '../_components/Header';
import { pool, requireAccount } from '../_lib/session';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const RECENT_SEC = 30;

interface UpstreamRow {
  upstream: string;
  response_count: number;
  last_response_at: Date | null;
  last_ok_at: Date | null;
  last_fail_at: Date | null;
  state: 'up' | 'down';
}

interface Snapshot {
  pending: number;
  paused: boolean | null;
  upstreams: UpstreamRow[];
  serverNow: Date;
}

async function loadSnapshot(): Promise<Snapshot> {
  const db = await pool();
  const [pendingRes, stateRes, upRes, nowRes] = await Promise.all([
    db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM items
        WHERE urgent = false AND status IN ('QUEUED','PROCESSING')`,
    ),
    db.query<{ paused: boolean }>('SELECT paused FROM dispatcher_state WHERE id = 1'),
    db.query<UpstreamRow>(
      `WITH t AS (
         SELECT upstream, response_count, last_response_at, last_ok_at, last_fail_at,
                (last_response_at IS NOT NULL AND last_response_at >= now() - make_interval(secs => $1)) AS recent
           FROM telemetry
       )
       SELECT upstream, response_count, last_response_at, last_ok_at, last_fail_at,
              CASE
                WHEN last_fail_at IS NOT NULL AND (last_ok_at IS NULL OR last_fail_at > last_ok_at) THEN 'down'
                WHEN NOT recent AND EXISTS (SELECT 1 FROM t o WHERE o.upstream <> t.upstream AND o.recent) THEN 'down'
                ELSE 'up'
              END AS state
         FROM t
        ORDER BY upstream`,
      [RECENT_SEC],
    ),
    db.query<{ now: Date }>('SELECT now() AS now'),
  ]);
  return {
    pending: pendingRes.rows[0]?.n ?? 0,
    paused: stateRes.rows[0]?.paused ?? null,
    upstreams: upRes.rows,
    serverNow: nowRes.rows[0]?.now ?? new Date(),
  };
}

const th: CSSProperties = { textAlign: 'left', borderBottom: '2px solid #cbd5e1', padding: '6px 10px' };
const td: CSSProperties = { borderBottom: '1px solid #e2e8f0', padding: '6px 10px' };
const fmt = (d: Date | null): string => (d ? new Date(d).toISOString().replace('T', ' ').slice(0, 19) + 'Z' : '—');

export default async function TelemetryPage() {
  const user = await requireAccount(canViewTelemetry);

  let snap: Snapshot | null = null;
  try {
    snap = await loadSnapshot();
  } catch (e) {
    console.error('[telemetry] query failed', e);
  }

  return (
    <>
      <Header user={user} />
      <AutoRefresh intervalMs={3000} />
      <main style={{ padding: '16px 20px' }}>
        <h1 style={{ marginTop: 0 }}>สถานะระบบ</h1>
        {!snap ? (
          <p role="alert" style={{ color: '#b91c1c' }}>
            โหลดสถานะไม่สำเร็จ (ฐานข้อมูลไม่พร้อม)
          </p>
        ) : (
          <>
            <p style={{ fontSize: 16 }}>
              รูปปกติที่รอประมวลผล (QUEUED + PROCESSING):{' '}
              <strong data-testid="telemetry-pending" data-count={snap.pending}>
                {snap.pending}
              </strong>
              {snap.paused !== null ? (
                <span style={{ marginLeft: 16, color: snap.paused ? '#b45309' : '#15803d' }}>
                  Dispatcher: {snap.paused ? 'หยุดชั่วคราว' : 'ทำงาน'}
                </span>
              ) : null}
            </p>
            <table style={{ borderCollapse: 'collapse', fontSize: 14, minWidth: 640 }}>
              <thead>
                <tr>
                  <th style={th}>Upstream</th>
                  <th style={th}>สถานะ</th>
                  <th style={th}>จำนวนคำตอบ</th>
                  <th style={th}>ตอบล่าสุด (UTC)</th>
                  <th style={th}>สำเร็จล่าสุด (UTC)</th>
                  <th style={th}>ล้มเหลวล่าสุด (UTC)</th>
                </tr>
              </thead>
              <tbody>
                {snap.upstreams.map((u) => (
                  <tr
                    key={u.upstream}
                    data-testid="upstream-row"
                    data-upstream={u.upstream}
                    data-state={u.state}
                    data-count={u.response_count}
                  >
                    <td style={{ ...td, fontFamily: 'ui-monospace, monospace' }}>{u.upstream}</td>
                    <td style={{ ...td, color: u.state === 'up' ? '#15803d' : '#b91c1c', fontWeight: 600 }}>
                      {u.state}
                    </td>
                    <td style={td}>{u.response_count}</td>
                    <td style={td}>{fmt(u.last_response_at)}</td>
                    <td style={td}>{fmt(u.last_ok_at)}</td>
                    <td style={td}>{fmt(u.last_fail_at)}</td>
                  </tr>
                ))}
                {snap.upstreams.length === 0 ? (
                  <tr>
                    <td style={{ ...td, color: '#64748b' }} colSpan={6}>
                      ยังไม่มีคำตอบจาก upstream ตั้งแต่ reset
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
            <p style={{ color: '#64748b', fontSize: 12 }}>เวลาเซิร์ฟเวอร์ (UTC): {fmt(snap.serverNow)} · รีเฟรชทุก 3 วินาที</p>
          </>
        )}
      </main>
    </>
  );
}
