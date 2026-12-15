// POST /api/test/reset — Test API (DESIGN.md §7 part 3 · needs ENABLE_TEST_API=1 + X-Test-Key)
// Clears items, batches, detections, overrides, upstream stats (table `telemetry`) and uploaded files.
// Accounts and units are kept. dispatcher_state = paused=false, consecutive_urgent=0, next_seq=0
// (so the next claimed item gets seq 1). -> 200 {"ok":true}

import { readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import type { PoolClient } from 'pg';

import { json, testApiGuard, dbUnavailable } from '../../../../lib/api';
import { db } from '../../../../lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const uploadDir = (): string => path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads'));

async function clearUploads(): Promise<void> {
  const root = uploadDir();
  let names: string[] = [];
  try {
    names = await readdir(root);
  } catch {
    return; // nothing uploaded yet
  }
  // Empty the directory but keep it (it may be a mounted volume).
  await Promise.all(names.map((n) => rm(path.join(root, n), { recursive: true, force: true })));
}

export async function POST(req: Request): Promise<Response> {
  const denied = testApiGuard(req);
  if (denied) return denied;

  // Lock order matches the Dispatcher claim transaction (dispatcher_state row first, then items),
  // so a reset never deadlocks with a worker; a rare deadlock with a finishing worker is retried.
  for (let attempt = 1; ; attempt++) {
    let client: PoolClient | null = null;
    try {
      client = await (await db()).connect();
      await client.query('BEGIN');
      await client.query('SELECT 1 FROM dispatcher_state WHERE id = 1 FOR UPDATE');
      // Same lock as POST /api/submit's G6 check, so a reset never interleaves with an accepted batch.
      await client.query('SELECT pg_advisory_xact_lock(7006)');
      await client.query('TRUNCATE detections, overrides, items, batches, telemetry RESTART IDENTITY CASCADE');
      await client.query(
        `INSERT INTO dispatcher_state (id, paused, consecutive_urgent, next_seq) VALUES (1, false, 0, 0)
         ON CONFLICT (id) DO UPDATE SET paused = false, consecutive_urgent = 0, next_seq = 0`,
      );
      await client.query('COMMIT');
      break;
    } catch (e) {
      if (client) await client.query('ROLLBACK').catch(() => {});
      const code = (e as { code?: string }).code;
      if ((code === '40P01' || code === '40001') && attempt < 5) continue;
      return dbUnavailable('api/test/reset', e);
    } finally {
      client?.release();
    }
  }

  try {
    await clearUploads();
  } catch (e) {
    console.error('[api/test/reset] clearing uploads failed', e);
  }
  return json({ ok: true });
}
