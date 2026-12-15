// web/lib/db.ts — shared PostgreSQL pool + one-time migrate/seed from web/db/schema.sql
//
// - The pool lives on globalThis.__sitegatePgPool, the same key used by app/api/submit/route.ts and
//   app/results/page.tsx, so every module in the process shares one pool.
// - ensureSchema() applies db/schema.sql (idempotent: CREATE ... IF NOT EXISTS + ON CONFLICT DO NOTHING)
//   once per process under a PostgreSQL advisory lock, so several processes/requests never race.
//   DESIGN.md §7 part 1: "web waits for db healthy, then migrates + seeds by itself".

import { Pool } from 'pg';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const MIGRATE_LOCK_KEY = 7000;

const g = globalThis as unknown as {
  __sitegatePgPool?: Pool;
  __sitegateSchemaReady?: Promise<void> | null;
};

export function pool(): Pool {
  if (!g.__sitegatePgPool) {
    g.__sitegatePgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: Number(process.env.PG_POOL_MAX || 10),
    });
  }
  return g.__sitegatePgPool;
}

async function loadSchemaSql(): Promise<string> {
  // Static path so Next.js output file tracing copies db/schema.sql into the standalone build.
  const candidates = [
    path.join(process.cwd(), 'db', 'schema.sql'),
    path.join(process.cwd(), 'web', 'db', 'schema.sql'),
    process.env.SCHEMA_SQL_PATH || '',
  ].filter(Boolean);
  let lastErr: unknown = null;
  for (const p of candidates) {
    try {
      return await readFile(p, 'utf8');
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error(`schema.sql not found (${candidates.join(', ')}): ${String(lastErr)}`);
}

async function migrate(): Promise<void> {
  const sql = await loadSchemaSql();
  const client = await pool().connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATE_LOCK_KEY]);
    try {
      await client.query(sql); // simple query protocol: multi-statement file in one round trip
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [MIGRATE_LOCK_KEY]).catch(() => {});
    }
  } finally {
    client.release();
  }
}

/** Apply schema.sql once per process. A failure is not cached, so the next call retries. */
export function ensureSchema(): Promise<void> {
  if (!g.__sitegateSchemaReady) {
    g.__sitegateSchemaReady = migrate().catch((e) => {
      g.__sitegateSchemaReady = null;
      throw e;
    });
  }
  return g.__sitegateSchemaReady;
}

/** Pool after the schema is in place — use this from API routes. */
export async function db(): Promise<Pool> {
  await ensureSchema();
  return pool();
}
