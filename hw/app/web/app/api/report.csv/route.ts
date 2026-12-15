// GET /api/report.csv?date=YYYY-MM-DD — G11 CSV: date,unit,total,ok,warn,alert,invalid,error,ok_rate
// Same numbers as report-row (lib/report.ts + buildCsv from lib/rules.ts). G12: reviewer only.

import { json, requireRole, dbUnavailable } from '../../../lib/api';
import { db } from '../../../lib/db';
import { loadReportRows } from '../../../lib/report';
import { bangkokDate, buildCsv, canViewReport, isValidDateString } from '../../../lib/rules';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  const auth = await requireRole(req, canViewReport, 'api/report.csv');
  if (auth.res) return auth.res;

  const date = new URL(req.url).searchParams.get('date')?.trim() || bangkokDate();
  if (!isValidDateString(date)) return json({ error: 'วันที่ต้องเป็นรูปแบบ YYYY-MM-DD' }, 400);

  try {
    const csv = buildCsv(await loadReportRows(await db(), date));
    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="sitegate-report-${date}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (e) {
    return dbUnavailable('api/report.csv', e);
  }
}
