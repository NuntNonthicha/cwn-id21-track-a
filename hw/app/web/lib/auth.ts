// web/lib/auth.ts — session cookie + current account (G12 source of identity)
//
// Session contract (identical to app/api/submit/route.ts and app/results/page.tsx):
//   cookie "sg_session" = <payload>.<sig>
//     payload = base64url(JSON {"u": username, "exp": unix-seconds})
//     sig     = base64url(HMAC-SHA256(SESSION_SECRET, payload))
//   Role and unit are always re-read from the accounts table (DB is the source of truth).
//   Cookie is HttpOnly · SameSite=Lax · Path=/ (REQUIREMENTS FR-01).

import { createHmac, timingSafeEqual } from 'node:crypto';

import type { SessionUser } from './rules';
import { db } from './db';

export const SESSION_COOKIE = 'sg_session';
export const SESSION_TTL_SEC = 12 * 60 * 60;
/** Documented test password; only valid in mock mode (DESIGN.md §7 part 2). */
export const MOCK_TEST_PASSWORD = 'Hw-test-pass';

export interface Account extends SessionUser {
  id: number;
}

const sessionSecret = (): string => process.env.SESSION_SECRET || 'sitegate-mock-session-secret';

export function signSession(username: string, ttlSec = SESSION_TTL_SEC): string {
  const payload = Buffer.from(
    JSON.stringify({ u: username, exp: Math.floor(Date.now() / 1000) + ttlSec }),
    'utf8',
  ).toString('base64url');
  const sig = createHmac('sha256', sessionSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

/** Verify a cookie value and return the username, or null. */
export function usernameFromToken(token: string | null | undefined): string | null {
  if (!token) return null;
  let t = token;
  try {
    t = decodeURIComponent(token);
  } catch {
    /* keep raw */
  }
  const dot = t.lastIndexOf('.');
  if (dot <= 0) return null;
  const payload = t.slice(0, dot);
  const sig = Buffer.from(t.slice(dot + 1), 'base64url');
  const want = createHmac('sha256', sessionSecret()).update(payload).digest();
  if (sig.length !== want.length || !timingSafeEqual(sig, want)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { u?: unknown; exp?: unknown };
    if (typeof data.u !== 'string' || !data.u) return null;
    if (typeof data.exp === 'number' && data.exp * 1000 < Date.now()) return null;
    return data.u;
  } catch {
    return null;
  }
}

export function readCookie(req: Request, name: string): string | null {
  const raw = req.headers.get('cookie');
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

export async function accountByUsername(username: string): Promise<Account | null> {
  const { rows } = await (await db()).query<Account>(
    'SELECT id, username, role, unit_code FROM accounts WHERE username = $1',
    [username],
  );
  return rows[0] ?? null;
}

/** Account for a raw cookie value (usable from Server Components via cookies().get(SESSION_COOKIE)?.value). */
export async function accountFromToken(token: string | null | undefined): Promise<Account | null> {
  const username = usernameFromToken(token);
  return username ? accountByUsername(username) : null;
}

/** Account of the request's session cookie, or null when not logged in. */
export async function currentAccount(req: Request): Promise<Account | null> {
  return accountFromToken(readCookie(req, SESSION_COOKIE));
}

/** Check username + password (bcrypt via pgcrypto crypt()). Returns the account or null. */
export async function verifyLogin(username: string, password: string): Promise<Account | null> {
  if (!username || !password) return null;
  const mode = (process.env.AI_MODE || 'mock').trim().toLowerCase();
  if (mode !== 'mock' && password === MOCK_TEST_PASSWORD) return null;
  const { rows } = await (await db()).query<Account>(
    `SELECT id, username, role, unit_code FROM accounts
      WHERE username = $1 AND password_hash = crypt($2, password_hash)`,
    [username, password],
  );
  return rows[0] ?? null;
}

export function sessionCookie(token: string, maxAgeSec = SESSION_TTL_SEC): string {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}`;
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}
