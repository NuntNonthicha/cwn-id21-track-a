// POST /api/auth/logout — ends the server-side session and clears the cookie. REQUIREMENTS FR-01
//   fetch/JSON -> 200 {ok:true} · HTML form or GET link -> 303 /login

import { json, seeOther } from '../../../../lib/api';
import { SESSION_COOKIE, clearSessionCookie, endSession, readCookie } from '../../../../lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Deletes the server-side session row first, so the old cookie stops working everywhere (D1 M-3).
const end = (req: Request) =>
  endSession(readCookie(req, SESSION_COOKIE)).catch((e) => console.error('[logout] end session failed', e));

export async function POST(req: Request): Promise<Response> {
  await end(req);
  const ct = (req.headers.get('content-type') || '').toLowerCase();
  const isForm = ct.includes('application/x-www-form-urlencoded') || ct.includes('multipart/form-data');
  if (isForm) return seeOther('/login', { 'Set-Cookie': clearSessionCookie() });
  return json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie() });
}

export async function GET(req: Request): Promise<Response> {
  await end(req);
  return seeOther('/login', { 'Set-Cookie': clearSessionCookie() });
}
