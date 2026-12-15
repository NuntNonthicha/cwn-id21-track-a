// POST /api/auth/logout — clears the session cookie. REQUIREMENTS FR-01
//   fetch/JSON -> 200 {ok:true} · HTML form or GET link -> 303 /login

import { json, seeOther } from '../../../../lib/api';
import { clearSessionCookie } from '../../../../lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<Response> {
  const ct = (req.headers.get('content-type') || '').toLowerCase();
  const isForm = ct.includes('application/x-www-form-urlencoded') || ct.includes('multipart/form-data');
  if (isForm) return seeOther('/login', { 'Set-Cookie': clearSessionCookie() });
  return json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie() });
}

export async function GET(): Promise<Response> {
  return seeOther('/login', { 'Set-Cookie': clearSessionCookie() });
}
