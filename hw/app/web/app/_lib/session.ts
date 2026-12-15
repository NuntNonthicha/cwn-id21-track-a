// web/app/_lib/session.ts — page-side session helpers (F3)
//
// Thin wrapper over web/lib/auth.ts (cookie "sg_session", same contract as /api/auth/* and /api/submit)
// and web/lib/db.ts (shared pool + auto migrate). Role/unit are re-read from the accounts table.

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Pool } from 'pg';

import { SESSION_COOKIE, accountFromToken, type Account } from '../../lib/auth';
import { db } from '../../lib/db';
import type { SessionUser } from '../../lib/rules';

export type { Account };

/** Shared pool (schema ensured). */
export function pool(): Promise<Pool> {
  return db();
}

/** Current logged-in account, or null (also null when the DB is unreachable). */
export async function currentAccount(): Promise<Account | null> {
  const jar = await cookies();
  try {
    return await accountFromToken(jar.get(SESSION_COOKIE)?.value);
  } catch (e) {
    console.error('[session] account lookup failed', e);
    return null;
  }
}

/** G12 page guard: not logged in or role not allowed -> redirect /login. */
export async function requireAccount(allowed: (u: SessionUser | null) => boolean): Promise<Account> {
  const user = await currentAccount();
  if (!user || !allowed(user)) redirect('/login');
  return user;
}
