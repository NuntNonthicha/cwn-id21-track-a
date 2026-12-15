// GET /api/auth/me — current user. 200 {user:{username, role, unit}, home} · 401 when not logged in.

import { json, dbUnavailable } from '../../../../lib/api';
import { currentAccount, type Account } from '../../../../lib/auth';
import { homePath } from '../../../../lib/rules';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  let user: Account | null;
  try {
    user = await currentAccount(req);
  } catch (e) {
    return dbUnavailable('api/auth/me', e);
  }
  if (!user) return json({ error: 'กรุณาเข้าสู่ระบบ', rule: 'G12' }, 401);
  return json({ user: { username: user.username, role: user.role, unit: user.unit_code }, home: homePath(user) });
}
