// web/app/report/page.tsx — หน้า /report (เฉพาะผู้ตรวจทาน · G12) · G9 · G10 · G11
//
// - เปิดมาเป็นวันนี้ตาม Asia/Bangkok · ?date=YYYY-MM-DD เลือกวันอื่น
// - report-row 1 แถวต่อไซต์ (ทุกหน่วยงานในตาราง units) นับจาก items.status ปัจจุบัน (รวมผลที่แก้แล้ว)
//   เฉพาะสถานะสุดท้าย OK/WARN/ALERT/INVALID/ERROR ของ submit_date นั้น
// - อัตรา OK และธงแดงคิดด้วย buildReportRow จาก lib/rules.ts (ไม่นับ INVALID/ERROR ในตัวหาร)
// - report-export-csv -> /api/report.csv?date=... (API เป็นของบล็อกอื่น)

import type { CSSProperties } from 'react';

import {
  bangkokDate,
  buildReportRow,
  canViewReport,
  isValidDateString,
  type ReportRow,
  type StatusCounts,
} from '../../lib/rules';
import Header from '../_components/Header';
import { pool, requireAccount } from '../_lib/session';
import DatePicker from './DatePicker';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface CountRow {
  unit: string;
  name: string;
  ok: number;
  warn: number;
  alert: number;
  invalid: number;
  error: number;
}

async function loadReport(date: string): Promise<Array<ReportRow & { name: string }>> {
  const { rows } = await (await pool()).query<CountRow>(
    `SELECT u.code AS unit, u.name,
            count(i.id) FILTER (WHERE i.status = 'OK')::int      AS ok,
            count(i.id) FILTER (WHERE i.status = 'WARN')::int    AS warn,
            count(i.id) FILTER (WHERE i.status = 'ALERT')::int   AS alert,
            count(i.id) FILTER (WHERE i.status = 'INVALID')::int AS invalid,
            count(i.id) FILTER (WHERE i.status = 'ERROR')::int   AS error
       FROM units u
       LEFT JOIN items i ON i.unit_code = u.code AND i.submit_date = $1::date
      GROUP BY u.code, u.name
      ORDER BY u.code`,
    [date],
  );
  return rows.map((r) => {
    const c: StatusCounts = { ok: r.ok, warn: r.warn, alert: r.alert, invalid: r.invalid, error: r.error };
    return { ...buildReportRow(date, r.unit, c), name: r.name };
  });
}

const th: CSSProperties = { textAlign: 'left', borderBottom: '2px solid #cbd5e1', padding: '6px 10px' };
const td: CSSProperties = { borderBottom: '1px solid #e2e8f0', padding: '6px 10px' };

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ date?: string | string[] }> }) {
  const user = await requireAccount(canViewReport);
  const sp = await searchParams;
  const raw = Array.isArray(sp.date) ? sp.date[0] : sp.date;
  const date = raw && isValidDateString(raw) ? raw : bangkokDate();

  let rows: Array<ReportRow & { name: string }> = [];
  let loadError: string | null = null;
  try {
    rows = await loadReport(date);
  } catch (e) {
    console.error('[report] query failed', e);
    loadError = 'โหลดรายงานไม่สำเร็จ';
  }

  return (
    <>
      <Header user={user} />
      <main style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <h1 style={{ margin: 0 }}>รายงานรายวัน</h1>
          <DatePicker value={date} />
          <a
            data-testid="report-export-csv"
            href={`/api/report.csv?date=${encodeURIComponent(date)}`}
            download={`sitegate-report-${date}.csv`}
            style={{ marginLeft: 'auto' }}
          >
            ส่งออก CSV
          </a>
        </div>
        {raw && raw !== date ? (
          <p style={{ color: '#b45309' }}>วันที่ไม่ถูกต้อง แสดงรายงานของวันนี้แทน</p>
        ) : null}
        {loadError ? (
          <p role="alert" style={{ color: '#b91c1c' }}>
            {loadError}
          </p>
        ) : null}
        <p style={{ color: '#475569', fontSize: 14 }}>
          อัตรา OK = OK ÷ (OK + WARN + ALERT) ไม่นับ INVALID และ ERROR · ต่ำกว่า 90.0% แสดงธงแดง · NA เมื่อไม่มีรายการที่นับได้
        </p>
        <table style={{ borderCollapse: 'collapse', fontSize: 14, minWidth: 640 }}>
          <thead>
            <tr>
              <th style={th}>ไซต์</th>
              <th style={th}>รวม</th>
              <th style={th}>OK</th>
              <th style={th}>WARN</th>
              <th style={th}>ALERT</th>
              <th style={th}>INVALID</th>
              <th style={th}>ERROR</th>
              <th style={th}>อัตรา OK (%)</th>
              <th style={th}>ธง</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.unit}
                data-testid="report-row"
                data-unit={r.unit}
                data-date={r.date}
                data-ok-rate={r.okRate}
                data-alert={r.alert_flag}
                data-total={r.total}
                data-n-ok={r.ok}
                data-n-warn={r.warn}
                data-n-alert={r.alert}
                data-n-invalid={r.invalid}
                data-n-error={r.error}
                style={r.alert_flag === 'red' ? { background: '#fee2e2' } : undefined}
              >
                <td style={td}>
                  {r.unit} · {r.name}
                </td>
                <td style={td}>{r.total}</td>
                <td style={td}>{r.ok}</td>
                <td style={td}>{r.warn}</td>
                <td style={td}>{r.alert}</td>
                <td style={td}>{r.invalid}</td>
                <td style={td}>{r.error}</td>
                <td style={td}>{r.okRate}</td>
                <td style={{ ...td, color: r.alert_flag === 'red' ? '#b91c1c' : '#475569', fontWeight: 600 }}>
                  {r.alert_flag === 'red' ? 'แดง' : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </main>
    </>
  );
}
