// POST /api/auth/login — REQUIREMENTS FR-01 · G12
//
// Body: JSON {"username","password"} or an HTML form (urlencoded / multipart) with the same fields.
//   JSON  -> 200 {ok, user:{username, role, unit}, redirect} + Set-Cookie sg_session (HttpOnly)
//            401 {error} on wrong username/password (page shows it in login-error)
//   form  -> 303 to the role's home page, or 303 /login?error=1 on failure
// The documented test password (Hw-test-pass) works only when AI_MODE=mock (lib/auth.ts).

import { json, readBody, seeOther, str, dbUnavailable } from '../../../../lib/api';
import { createSession, sessionCookie, verifyLogin, type Account } from '../../../../lib/auth';
import { homePath } from '../../../../lib/rules';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const LOGIN_ERROR = 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง';

export async function POST(req: Request): Promise<Response> {
  const { data, isForm } = await readBody(req);
  const username = str(data.username).trim();
  const password = str(data.password);

  let user: Account | null;
  try {
    user = await verifyLogin(username, password);
  } catch (e) {
    return dbUnavailable('api/auth/login', e);
  }

  if (!user) {
    return isForm ? seeOther('/login?error=1') : json({ error: LOGIN_ERROR }, 401);
  }

  const cookie = sessionCookie(await createSession(user));
  const redirect = homePath(user);
  if (isForm) return seeOther(redirect, { 'Set-Cookie': cookie });
  return json(
    { ok: true, user: { username: user.username, role: user.role, unit: user.unit_code }, redirect },
    200,
    { 'Set-Cookie': cookie },
  );
}
