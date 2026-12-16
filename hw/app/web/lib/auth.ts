// web/lib/auth.ts — session cookie + current account (G12 source of identity)
//
// Session contract (identical to app/api/submit/route.ts and app/results/page.tsx):
//   cookie "sg_session" = <payload>.<sig>
//     payload = base64url(JSON {"u": username, "exp": unix-seconds})
//     sig     = base64url(HMAC-SHA256(SESSION_SECRET, payload))
//   Role and unit are always re-read from the accounts table (DB is the source of truth).
//   Every token also needs a live row in table `sessions` (sha256 of the token · DESIGN ER `SESSIONS`):
//   logout deletes the row, so a copied cookie stops working on the server too (D1 EXPLORATION M-3).
//   Cookie is HttpOnly · SameSite=Lax · Path=/ (REQUIREMENTS FR-01).

import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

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

function decodeToken(token: string): string {
  try {
    return decodeURIComponent(token);
  } catch {
    return token;
  }
}

const tokenHash = (token: string): string => createHash('sha256').update(decodeToken(token)).digest('hex');

/** Sign a new token for the account and store its session row. `n` keeps two logins in the same second distinct. */
export async function createSession(user: Account, ttlSec = SESSION_TTL_SEC): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  const payload = Buffer.from(
    JSON.stringify({ u: user.username, exp, n: randomBytes(8).toString('hex') }),
    'utf8',
  ).toString('base64url');
  const token = `${payload}.${createHmac('sha256', sessionSecret()).update(payload).digest('base64url')}`;
  await (await db()).query(
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, to_timestamp($3))',
    [tokenHash(token), user.id, exp],
  );
  return token;
}

/** Logout: delete the session row of this token (no-op for a missing or unknown token). */
export async function endSession(token: string | null | undefined): Promise<void> {
  if (token) await (await db()).query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash(token)]);
}

/** Verify a cookie value's signature and expiry and return the username, or null (no DB check). */
function usernameFromToken(token: string | null | undefined): string | null {
  if (!token) return null;
  const t = decodeToken(token);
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

/** Account for a raw cookie value (usable from Server Components via cookies().get(SESSION_COOKIE)?.value).
 *  Valid signature + a live `sessions` row for this exact token. */
export async function accountFromToken(token: string | null | undefined): Promise<Account | null> {
  const username = usernameFromToken(token);
  if (!token || !username) return null;
  const { rows } = await (await db()).query<Account>(
    `SELECT a.id, a.username, a.role, a.unit_code
       FROM sessions s JOIN accounts a ON a.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now() AND a.username = $2`,
    [tokenHash(token), username],
  );
  return rows[0] ?? null;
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
