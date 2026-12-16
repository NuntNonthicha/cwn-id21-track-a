/** §4.1 ระบบ · ล็อกอิน · Test API */
import { test, expect } from '@playwright/test';
import { BASE, LOGIN, PASS, RESET, TEST_KEY } from '../helpers';

test('TC-AUTH-1 ล็อกอินครบ 4 บัญชีและไปหน้าหลักตามบทบาท', async ({ page, request }) => {
  await RESET(request);
  const home: Record<string, string> = { staff1: '/submit', staff2: '/submit', reviewer1: '/results', admin1: '/telemetry' };
  for (const [u, want] of Object.entries(home)) {
    await LOGIN(page, u);
    expect.soft(new URL(page.url()).pathname, `${u} home`).toBe(want);
    await expect.soft(page.getByTestId('build-stamp'), `${u} build-stamp`).toBeVisible();
    const me = await page.request.get(`${BASE}/api/auth/me`);
    expect.soft(me.status(), `${u} /api/auth/me`).toBe(200);
    expect.soft((await me.json()).user?.username, `${u} me.username`).toBe(u);
    expect((await page.request.post(`${BASE}/api/auth/logout`)).status(), `${u} logout`).toBe(200);
  }
});

test('TC-AUTH-2 รหัสผิด · cookie · ออกจากระบบ', async ({ page, request }) => {
  await RESET(request);
  for (const [u, pw] of [['staff1', 'wrong-pass'], ['nobody', PASS]]) {
    await page.goto(`${BASE}/login`);
    await page.getByTestId('login-username').fill(u);
    await page.getByTestId('login-password').fill(pw);
    await page.getByTestId('login-submit').click();
    await expect.soft(page.getByTestId('login-error'), `${u} login-error`).toBeVisible();
    expect.soft(new URL(page.url()).pathname, `${u} still /login`).toBe('/login');
    expect.soft((await page.context().cookies()).filter((c) => c.name === 'sg_session'), `${u} no session cookie`).toEqual([]);
    expect.soft((await page.request.get(`${BASE}/api/auth/me`)).status(), `${u} me`).toBe(401);
  }
  await LOGIN(page, 'staff1');
  const sess = (await page.context().cookies()).filter((c) => c.name === 'sg_session');
  test.info().annotations.push({ type: 'cookies', description: JSON.stringify(sess.map(({ value, ...c }) => c)) });
  expect.soft(sess.length, 'session cookie').toBe(1);
  expect.soft(sess[0]?.httpOnly, 'httpOnly').toBe(true);
  expect.soft(sess[0]?.sameSite, 'sameSite').toBe('Lax');
  expect((await page.request.post(`${BASE}/api/auth/logout`)).status()).toBe(200);
  expect.soft((await page.request.get(`${BASE}/api/auth/me`)).status(), 'me after logout').toBe(401);
  await page.goto(`${BASE}/results`);
  expect.soft(new URL(page.url()).pathname, '/results → /login').toBe('/login');
  // (5) logout must end the session on the server, not only in this browser (D1 EXPLORATION M-3):
  //     replay the pre-logout cookie from a clean context (`request` has no cookie jar of its own here)
  const old = { Cookie: `sg_session=${sess[0]?.value ?? ''}` };
  expect.soft((await request.get(`${BASE}/api/auth/me`, { headers: old })).status(), '(5) old cookie /api/auth/me').toBe(401);
  expect.soft((await request.get(`${BASE}/api/results`, { headers: old })).status(), '(5) old cookie /api/results').toBe(401);
  expect.soft((await request.post(`${BASE}/api/submit`, { headers: old, multipart: { unit: 'U1' } })).status(), '(5) old cookie POST /api/submit').toBe(401);
  const r = await request.get(`${BASE}/results`, { headers: old, maxRedirects: 0 });
  expect.soft([r.status(), r.headers()['location'] ?? ''], '(5) old cookie /results').toEqual([307, expect.stringMatching(/\/login$/)]);
});

test('TC-SYS-1 /api/health และ build-stamp ทุกหน้า', async ({ page, request }) => {
  await RESET(request);
  // (1) the stack is already up when the suite starts: poll every 5 s up to 600 s (first poll normally answers)
  const t0 = Date.now();
  let h = await request.get(`${BASE}/api/health`).catch(() => null);
  while ((!h || h.status() !== 200) && Date.now() - t0 < 600_000) {
    await page.waitForTimeout(5000);
    h = await request.get(`${BASE}/api/health`).catch(() => null);
  }
  expect(h?.status(), 'health').toBe(200);
  expect(await h!.json()).toEqual({ status: 'ok' });
  test.info().annotations.push({ type: 'health', description: `200 after ${((Date.now() - t0) / 1000).toFixed(1)} s of polling` });
  // (2) build-stamp on all 5 pages
  const stamps: Record<string, string> = {};
  await page.goto(`${BASE}/login`);
  stamps['/login'] = (await page.getByTestId('build-stamp').textContent()) ?? '';
  for (const [u, pages] of [['staff1', ['/submit', '/results']], ['reviewer1', ['/report']], ['admin1', ['/telemetry']]] as const) {
    await LOGIN(page, u);
    for (const p of pages) {
      await page.goto(`${BASE}${p}`);
      stamps[p] = (await page.getByTestId('build-stamp').textContent()) ?? '';
    }
  }
  test.info().annotations.push({ type: 'stamps', description: JSON.stringify(stamps) });
  expect(Object.keys(stamps).length).toBe(5);
  for (const [p, s] of Object.entries(stamps)) {
    expect.soft(s, `${p} tag`).toMatch(/hw-21a-[a-z0-9]{6}/);
    expect.soft(s, `${p} mode`).toContain('mock');
    expect.soft(s, `${p} commit`).toMatch(/\b[0-9a-f]{7}\b/);
    const m = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z/.exec(s);
    expect.soft(m, `${p} UTC time`).not.toBeNull();
    if (m) expect.soft(Math.abs(Date.parse(m[0]) - Date.now()) / 1000, `${p} skew s`).toBeLessThanOrEqual(120);
  }
});

test('TC-TAPI-1 Test API ต้องมี X-Test-Key', async ({ page, request }) => {
  await page.goto(`${BASE}/login`);
  const a = await request.post(`${BASE}/api/test/reset`);
  const b = await request.post(`${BASE}/api/test/reset`, { headers: { 'X-Test-Key': 'wrong' } });
  const c = await request.post(`${BASE}/api/test/reset`, { headers: { 'X-Test-Key': TEST_KEY } });
  expect.soft(a.status(), '(ก) no header').toBe(403);
  expect.soft(b.status(), '(ข) wrong').toBe(403);
  expect.soft(c.status(), '(ค) right').toBe(200);
  expect.soft(await c.json()).toEqual({ ok: true });
  const p1 = await request.post(`${BASE}/api/test/dispatcher`, { headers: { 'X-Test-Key': TEST_KEY }, data: { paused: true } });
  const p0 = await request.post(`${BASE}/api/test/dispatcher`, { headers: { 'X-Test-Key': TEST_KEY }, data: { paused: false } });
  expect.soft([p1.status(), await p1.json()]).toEqual([200, { paused: true }]);
  expect.soft([p0.status(), await p0.json()]).toEqual([200, { paused: false }]);
  await page.setContent(`<pre style="font:16px monospace;padding:20px">TC-TAPI-1
POST /api/test/reset (ก) no header → ${a.status()}
POST /api/test/reset (ข) wrong key → ${b.status()}
POST /api/test/reset (ค) hw-test-key → ${c.status()}
POST /api/test/dispatcher paused:true → ${p1.status()}
POST /api/test/dispatcher paused:false → ${p0.status()}</pre>`);
  await page.waitForTimeout(2500);
});
