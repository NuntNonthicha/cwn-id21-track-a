// POST /api/items/:id/override — reviewer changes a final status (G8 · G12 · REQUIREMENTS FR-07)
//
// Body: JSON {"status": "OK|WARN|ALERT|INVALID", "reason": "..."} (also accepts new_status / status_after,
//       or the same fields from an HTML form).
// Order: G12 (401/403) -> item exists (404) -> checkOverride from lib/rules.ts (409 not final-with-result ·
//        400 bad status · 400 reason < 10 code points after trim) -> one transaction:
//        INSERT overrides (append-only, status_before/after, editor, time, reason) + UPDATE items.status.
//        items.original_status is never touched.

import type { PoolClient } from 'pg';

import { json, readBody, requireRole, str, dbUnavailable } from '../../../../../lib/api';
import { db } from '../../../../../lib/db';
import { canOverride, checkOverride, type ItemStatus } from '../../../../../lib/rules';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const auth = await requireRole(req, canOverride, 'api/items/override');
  if (auth.res) return auth.res;
  const user = auth.user;

  const { id } = await ctx.params;
  if (!UUID_RE.test(id ?? '')) return json({ error: 'ไม่พบรายการ' }, 404);

  const { data } = await readBody(req);
  const newStatus = str(data.status ?? data.new_status ?? data.status_after).trim().toUpperCase();
  const reason = str(data.reason);

  let client: PoolClient | null = null;
  try {
    client = await (await db()).connect();
    await client.query('BEGIN');
    const { rows } = await client.query<{ status: ItemStatus; original_status: string | null }>(
      'SELECT status, original_status FROM items WHERE id = $1 FOR UPDATE',
      [id],
    );
    const item = rows[0];
    if (!item) {
      await client.query('ROLLBACK');
      return json({ error: 'ไม่พบรายการ' }, 404);
    }

    const check = checkOverride(user, item.status, newStatus, reason);
    if (!check.ok) {
      await client.query('ROLLBACK');
      return json({ error: check.error, rule: check.rule }, check.httpStatus);
    }

    const ins = await client.query<{ id: string; edited_at: string }>(
      `INSERT INTO overrides (item_id, edited_by, status_before, status_after, reason)
       VALUES ($1, $2, $3, $4, $5) RETURNING id::text, edited_at`,
      [id, user.id, item.status, newStatus, reason.trim()],
    );
    await client.query('UPDATE items SET status = $2 WHERE id = $1', [id, newStatus]);
    await client.query('COMMIT');

    return json({
      ok: true,
      item: { id, status: newStatus, original_status: item.original_status },
      override: {
        id: ins.rows[0]?.id,
        status_before: item.status,
        status_after: newStatus,
        reason: reason.trim(),
        edited_by: user.username,
        edited_at: ins.rows[0]?.edited_at,
      },
    });
  } catch (e) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    return dbUnavailable('api/items/override', e);
  } finally {
    client?.release();
  }
}
