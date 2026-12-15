// GET /api/report?date=YYYY-MM-DD — daily report rows as JSON (G9 · G10 · G12: reviewer only)
// date defaults to today in Asia/Bangkok. One row per unit.

import { json, requireRole, dbUnavailable } from '../../../lib/api';
import { db } from '../../../lib/db';
import { loadReportRows } from '../../../lib/report';
import { bangkokDate, canViewReport, isValidDateString } from '../../../lib/rules';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  const auth = await requireRole(req, canViewReport, 'api/report');
  if (auth.res) return auth.res;

  const date = new URL(req.url).searchParams.get('date')?.trim() || bangkokDate();
  if (!isValidDateString(date)) return json({ error: 'วันที่ต้องเป็นรูปแบบ YYYY-MM-DD' }, 400);

  try {
    const rows = await loadReportRows(await db(), date);
    return json({
      date,
      rows: rows.map((r) => ({
        date: r.date,
        unit: r.unit,
        total: r.total,
        ok: r.ok,
        warn: r.warn,
        alert: r.alert,
        invalid: r.invalid,
        error: r.error,
        ok_rate: r.okRate,
        alert_flag: r.alert_flag,
      })),
    });
  } catch (e) {
    return dbUnavailable('api/report', e);
  }
}
