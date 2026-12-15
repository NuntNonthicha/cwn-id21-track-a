// web/lib/report.ts — daily report rows (G9 · G10 · G11), shared by /api/report, /api/report.csv
// and the /report page. One row per unit (every unit in `units`, even with no items).
// Counts use the current status (after overrides) of items whose submit_date (Asia/Bangkok) = date;
// only final statuses are counted (QUEUED / PROCESSING are excluded) — DESIGN.md §7 part 4.

import type { Pool } from 'pg';

import { buildReportRow, type ReportRow, type StatusCounts } from './rules';

export async function loadReportRows(pool: Pool, date: string): Promise<ReportRow[]> {
  const { rows } = await pool.query<{ code: string } & StatusCounts>(
    `SELECT u.code,
            count(i.id) FILTER (WHERE i.status = 'OK')::int      AS ok,
            count(i.id) FILTER (WHERE i.status = 'WARN')::int    AS warn,
            count(i.id) FILTER (WHERE i.status = 'ALERT')::int   AS alert,
            count(i.id) FILTER (WHERE i.status = 'INVALID')::int AS invalid,
            count(i.id) FILTER (WHERE i.status = 'ERROR')::int   AS error
       FROM units u
       LEFT JOIN items i ON i.unit_code = u.code AND i.submit_date = $1::date
      GROUP BY u.code
      ORDER BY u.code`,
    [date],
  );
  return rows.map((r) =>
    buildReportRow(date, r.code, { ok: r.ok, warn: r.warn, alert: r.alert, invalid: r.invalid, error: r.error }),
  );
}
