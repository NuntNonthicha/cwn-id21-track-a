// POST /api/test/dispatcher — Test API (DESIGN.md §7 part 3 · needs ENABLE_TEST_API=1 + X-Test-Key)
// Body {"paused": true|false} -> dispatcher_state.paused -> 200 {"paused": <value>}
// The Dispatcher reads `paused` inside every claim transaction (DESIGN.md §6.3), so it takes effect
// before the next claim. GET returns the current value.

import { json, readBody, testApiGuard, dbUnavailable } from '../../../../lib/api';
import { db } from '../../../../lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function toBool(v: unknown): boolean | null {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') {
    const s = v.trim().toLowerCase();
    if (s === 'true' || s === '1') return true;
    if (s === 'false' || s === '0') return false;
  }
  return null;
}

export async function POST(req: Request): Promise<Response> {
  const denied = testApiGuard(req);
  if (denied) return denied;

  const { data } = await readBody(req);
  const paused = toBool(data.paused);
  if (paused === null) return json({ error: 'body ต้องเป็น {"paused": true} หรือ {"paused": false}' }, 400);

  try {
    const { rows } = await (await db()).query<{ paused: boolean }>(
      `INSERT INTO dispatcher_state (id, paused) VALUES (1, $1)
       ON CONFLICT (id) DO UPDATE SET paused = EXCLUDED.paused
       RETURNING paused`,
      [paused],
    );
    return json({ paused: rows[0]?.paused ?? paused });
  } catch (e) {
    return dbUnavailable('api/test/dispatcher', e);
  }
}

export async function GET(req: Request): Promise<Response> {
  const denied = testApiGuard(req);
  if (denied) return denied;
  try {
    const { rows } = await (await db()).query<{ paused: boolean }>('SELECT paused FROM dispatcher_state WHERE id = 1');
    return json({ paused: rows[0]?.paused ?? false });
  } catch (e) {
    return dbUnavailable('api/test/dispatcher', e);
  }
}
