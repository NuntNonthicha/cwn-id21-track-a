// GET /api/health — 200 {"status":"ok"} once the DB is reachable and schema.sql (migrate + seed) is applied.
// DESIGN.md §7 part 1 · REQUIREMENTS FR-11 · NFR-04

import { json } from '../../../lib/api';
import { db } from '../../../lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  try {
    await (await db()).query('SELECT 1');
    return json({ status: 'ok' }, 200);
  } catch (e) {
    console.error('[api/health] not ready', e);
    return json({ status: 'error', error: 'database not ready' }, 503);
  }
}
