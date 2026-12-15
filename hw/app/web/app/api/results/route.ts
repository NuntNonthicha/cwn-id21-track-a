// GET /api/results — item list for /results (REQUIREMENTS FR-06 · G12)
//   staff    -> own unit only · reviewer -> every unit · admin / anonymous -> 403 / 401
//   newest first, no paging (≥ 300 rows). Each item carries its override history (G8, append-only).
//   Optional ?batch=<uuid> narrows to one batch.

import { json, requireRole, dbUnavailable } from '../../../lib/api';
import { db } from '../../../lib/db';
import { canViewResults, resultsUnitFilter } from '../../../lib/rules';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ItemRow {
  id: string;
  batch_id: string;
  unit: string;
  filename: string;
  urgent: boolean;
  status: string;
  original_status: string | null;
  seq: number | null;
  attempts: number;
  p: number;
  nh: number;
  nm: number;
  nv: number;
  upstream: string | null;
  request_id: string | null;
  last_error: string | null;
  submit_date: string;
  created_at: string;
  finished_at: string | null;
}

interface OverrideRow {
  item_id: string;
  status_before: string;
  status_after: string;
  reason: string;
  edited_by: string;
  edited_at: string;
}

export async function GET(req: Request): Promise<Response> {
  const auth = await requireRole(req, canViewResults, 'api/results');
  if (auth.res) return auth.res;
  const unit = resultsUnitFilter(auth.user);
  if (unit === false) return json({ error: 'ไม่มีสิทธิ์', rule: 'G12' }, 403);

  const batch = new URL(req.url).searchParams.get('batch');
  if (batch && !UUID_RE.test(batch)) return json({ error: 'batch ไม่ถูกต้อง' }, 400);

  try {
    const pool = await db();
    const { rows: items } = await pool.query<ItemRow>(
      `SELECT id, batch_id, unit_code AS unit, filename, urgent, status, original_status, seq, attempts,
              cnt_p AS p, cnt_nh AS nh, cnt_nm AS nm, cnt_nv AS nv,
              x_upstream AS upstream, request_id, last_error,
              to_char(submit_date, 'YYYY-MM-DD') AS submit_date, created_at, finished_at
         FROM items
        WHERE ($1::text IS NULL OR unit_code = $1)
          AND ($2::uuid IS NULL OR batch_id = $2)
        ORDER BY created_at DESC, enqueue_order DESC`,
      [unit, batch || null],
    );

    const history = new Map<string, Omit<OverrideRow, 'item_id'>[]>();
    if (items.length) {
      const { rows } = await pool.query<OverrideRow>(
        `SELECT o.item_id, o.status_before, o.status_after, o.reason, a.username AS edited_by, o.edited_at
           FROM overrides o JOIN accounts a ON a.id = o.edited_by
          WHERE o.item_id = ANY($1::uuid[])
          ORDER BY o.edited_at, o.id`,
        [items.map((i) => i.id)],
      );
      for (const { item_id, ...o } of rows) {
        const list = history.get(item_id) ?? [];
        list.push(o);
        history.set(item_id, list);
      }
    }

    return json({
      unit: unit ?? 'ALL',
      count: items.length,
      items: items.map((i) => ({ ...i, overrides: history.get(i.id) ?? [] })),
    });
  } catch (e) {
    return dbUnavailable('api/results', e);
  }
}
