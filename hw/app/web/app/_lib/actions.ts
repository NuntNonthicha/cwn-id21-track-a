'use server';
// web/app/_lib/actions.ts — Server Actions for login / logout (F3)
// Uses web/lib/auth.ts (verifyLogin: Hw-test-pass only in AI_MODE=mock · signed sg_session cookie).

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { SESSION_COOKIE, SESSION_TTL_SEC, createSession, endSession, verifyLogin, type Account } from '../../lib/auth';
import { homePath } from '../../lib/rules';

export interface LoginState {
  error: string | null;
  username: string;
}

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const username = String(formData.get('username') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  if (!username || !password) {
    return { error: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน', username };
  }

  let user: Account | null;
  try {
    user = await verifyLogin(username, password);
  } catch (e) {
    console.error('[login] verify failed', e);
    return { error: 'ระบบฐานข้อมูลไม่พร้อม ลองใหม่อีกครั้ง', username };
  }
  if (!user) return { error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', username };

  const jar = await cookies();
  jar.set(SESSION_COOKIE, await createSession(user), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_SEC,
  });
  redirect(homePath(user));
}

export async function logoutAction(): Promise<void> {
  const jar = await cookies();
  await endSession(jar.get(SESSION_COOKIE)?.value).catch((e) => console.error('[logout] end session failed', e));
  jar.delete(SESSION_COOKIE);
  redirect('/login');
}
