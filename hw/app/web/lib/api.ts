// web/lib/api.ts — small helpers shared by API route handlers (JSON replies, G12 guard, body parsing)

import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';

import { apiGuard, type SessionUser } from './rules';
import { currentAccount, type Account } from './auth';

export const json = (body: unknown, status = 200, headers?: Record<string, string>) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

export const dbUnavailable = (where: string, e: unknown) => {
  console.error(`[${where}] database error`, e);
  return json({ error: 'ระบบฐานข้อมูลไม่พร้อม' }, 503);
};

/**
 * G12 for API routes: 401 when not logged in, 403 when the role is not allowed.
 * Returns the account, or a ready-made error Response.
 */
export async function requireRole(
  req: Request,
  allowed: (u: SessionUser | null) => boolean,
  where: string,
): Promise<{ user: Account; res?: undefined } | { user?: undefined; res: Response }> {
  let user: Account | null;
  try {
    user = await currentAccount(req);
  } catch (e) {
    return { res: dbUnavailable(where, e) };
  }
  const g = apiGuard(user, allowed);
  if (!g.ok || !user) return { res: json({ error: g.error, rule: 'G12' }, g.httpStatus) };
  return { user };
}

/** Read a JSON or form (urlencoded / multipart) body into a flat string/boolean record. */
export async function readBody(req: Request): Promise<{ data: Record<string, unknown>; isForm: boolean }> {
  const ct = (req.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('application/x-www-form-urlencoded') || ct.includes('multipart/form-data')) {
    const data: Record<string, unknown> = {};
    try {
      const form = await req.formData();
      for (const [k, v] of form.entries()) if (typeof v === 'string') data[k] = v;
    } catch {
      /* empty body */
    }
    return { data, isForm: true };
  }
  try {
    const text = await req.text();
    const parsed: unknown = text ? JSON.parse(text) : {};
    return { data: parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}, isForm: false };
  } catch {
    return { data: {}, isForm: false };
  }
}

export const str = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v));

/** 303 redirect with a relative Location (works behind any host/port mapping). */
export const seeOther = (location: string, headers?: Record<string, string>) =>
  new Response(null, { status: 303, headers: { Location: location, 'Cache-Control': 'no-store', ...headers } });

/**
 * Test API guard (DESIGN.md §7 part 3): enabled only when ENABLE_TEST_API=1 (otherwise 404),
 * and the request must carry X-Test-Key equal to TEST_KEY (otherwise 403). Returns null when allowed.
 */
export function testApiGuard(req: Request): Response | null {
  if ((process.env.ENABLE_TEST_API || '').trim() !== '1') return json({ error: 'Test API ปิดอยู่' }, 404);
  const want = Buffer.from(process.env.TEST_KEY || 'hw-test-key', 'utf8');
  const got = Buffer.from(req.headers.get('x-test-key') || '', 'utf8');
  if (got.length !== want.length || !timingSafeEqual(got, want)) return json({ error: 'X-Test-Key ไม่ถูกต้อง' }, 403);
  return null;
}
