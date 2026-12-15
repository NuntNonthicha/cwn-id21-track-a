// GET /api/telemetry — admin only (G12) · DESIGN.md §6.5
//   pending   = normal items QUEUED + PROCESSING (same value as P_q of G6) -> telemetry-pending
//   upstreams = one per address seen in X-Upstream (table `telemetry`) -> upstream-row
//     state "down" when (a) the latest request to it failed (last_fail_at > last_ok_at, or failed and never ok)
//                   or (b) it had no response in the last 30 s while another upstream did · otherwise "up"
//   paused    = dispatcher_state.paused

import { json, requireRole, dbUnavailable } from '../../../lib/api';
import { db } from '../../../lib/db';
import { canViewTelemetry } from '../../../lib/rules';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const RECENT_SEC = 30;

interface Row {
  upstream: string;
  count: number;
  last_response_at: string | null;
  last_ok_at: string | null;
  last_fail_at: string | null;
  failed_last: boolean;
  recent: boolean;
}

export async function GET(req: Request): Promise<Response> {
  const auth = await requireRole(req, canViewTelemetry, 'api/telemetry');
  if (auth.res) return auth.res;

  try {
    const pool = await db();
    const [pending, ups, state] = await Promise.all([
      pool.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM items WHERE urgent = false AND status IN ('QUEUED','PROCESSING')`,
      ),
      pool.query<Row>(
        `SELECT upstream, response_count AS count, last_response_at, last_ok_at, last_fail_at,
                (last_fail_at IS NOT NULL AND (last_ok_at IS NULL OR last_fail_at > last_ok_at)) AS failed_last,
                (last_response_at IS NOT NULL AND last_response_at > now() - make_interval(secs => $1)) AS recent
           FROM telemetry ORDER BY upstream`,
        [RECENT_SEC],
      ),
      pool.query<{ paused: boolean }>('SELECT paused FROM dispatcher_state WHERE id = 1'),
    ]);

    const anyRecent = ups.rows.some((r) => r.recent);
    return json({
      pending: pending.rows[0]?.n ?? 0,
      paused: state.rows[0]?.paused ?? false,
      upstreams: ups.rows.map((r) => ({
        upstream: r.upstream,
        state: r.failed_last || (anyRecent && !r.recent) ? 'down' : 'up',
        count: r.count,
        last_response_at: r.last_response_at,
        last_ok_at: r.last_ok_at,
        last_fail_at: r.last_fail_at,
      })),
    });
  } catch (e) {
    return dbUnavailable('api/telemetry', e);
  }
}
