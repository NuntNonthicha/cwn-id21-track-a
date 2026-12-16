/** §4.8 G12 · สิทธิ์ */
import { test, expect, type Page } from '@playwright/test';
import { API, API_SUBMIT, API_WAIT, BASE, forgetLogin, LOGIN, OV, RESET, rows, seedOv } from '../helpers';
import { OKF } from '../files';

test('TC-G12-1 ผู้ส่งงานเห็นเฉพาะไซต์ตัวเอง · ผู้ตรวจทานเห็นทั้ง 2 ไซต์ (V14)', async ({ page, request }) => {
  await RESET(request);
  const s1 = await API('staff1'), s2 = await API('staff2');
  expect((await API_SUBMIT(s1, [`${OKF}s1.jpg`])).status).toBe(201);
  expect((await API_SUBMIT(s2, [`${OKF}s2.jpg`])).status).toBe(201);
  await API_WAIT(s1, [`${OKF}s1.jpg`]);
  await API_WAIT(s2, [`${OKF}s2.jpg`]);
  const want: Record<string, [number, number, number]> = { staff1: [1, 0, 0], staff2: [0, 1, 0], reviewer1: [1, 1, 2] };
  for (const [u, w] of Object.entries(want)) {
    await LOGIN(page, u);
    await page.goto(`${BASE}/results`);
    const rs = await rows(page);
    const got = [rs.filter((r) => r.unit === 'U1').length, rs.filter((r) => r.unit === 'U2').length, await page.getByTestId('override-open').count()];
    expect.soft(got, `${u}: U1 · U2 · override-open`).toEqual(w);
    await page.waitForTimeout(600);
  }
});

async function denied(page: Page, p: string) {
  const resp = await page.goto(`${BASE}${p}`);
  return { ok: new URL(page.url()).pathname === '/login' || resp?.status() === 403, url: new URL(page.url()).pathname, status: resp?.status() };
}

test('TC-G12-2 สิทธิ์เข้าหน้าเว็บ', async ({ page, request }) => {
  await RESET(request);
  const deny: Array<[string | null, string[]]> = [
    [null, ['/submit', '/results', '/report', '/telemetry']],
    ['staff1', ['/telemetry', '/report']],
    ['reviewer1', ['/telemetry', '/submit']],
    ['admin1', ['/submit', '/results', '/report']],
  ];
  const allow: Array<[string, string, string]> = [['staff1', '/submit', 'submit-files'], ['reviewer1', '/report', 'report-row'], ['admin1', '/telemetry', 'telemetry-pending']];
  const log: string[] = [];
  for (const [u, paths] of deny) {
    if (u) await LOGIN(page, u);
    else { await page.context().clearCookies(); forgetLogin(page); }
    for (const p of paths) {
      const d = await denied(page, p);
      log.push(`${u ?? 'anon'} ${p} → ${d.url} (${d.status})`);
      expect.soft(d.ok, `${u ?? 'anon'} ${p} → ${d.url} (${d.status})`).toBe(true);
    }
    const a = allow.find((x) => x[0] === u);
    if (a) {
      const resp = await page.goto(`${BASE}${a[1]}`);
      log.push(`${u} ${a[1]} → ${resp?.status()}`);
      expect.soft(resp?.status(), `${u} ${a[1]}`).toBe(200);
      await expect.soft(page.getByTestId(a[2]).first(), `${u} ${a[2]}`).toBeVisible();
    }
  }
  test.info().annotations.push({ type: 'routes', description: log.join('\n') });
});

test('TC-G12-3 สิทธิ์เรียก API', async ({ page, request }) => {
  await RESET(request);
  const id = await seedOv();
  const body = { status: 'OK', reason: 'ทดสอบสิทธิ์การแก้ผล' };
  const anon = await API();
  const res: Array<[string, number, number]> = [];
  res.push(['anon POST /api/submit', (await API_SUBMIT(anon, [`${OKF}ad.jpg`])).status, 401]);
  res.push(['anon override', (await anon.post(`/api/items/${id}/override`, { data: body })).status(), 401]);
  res.push(['anon GET /api/report.csv', (await anon.get('/api/report.csv')).status(), 401]);
  const ad = await API('admin1');
  res.push(['admin1 POST /api/submit', (await API_SUBMIT(ad, [`${OKF}ad.jpg`])).status, 403]);
  res.push(['admin1 override', (await ad.post(`/api/items/${id}/override`, { data: body })).status(), 403]);
  res.push(['reviewer1 POST /api/submit', (await API_SUBMIT(await API('reviewer1'), [`${OKF}ad.jpg`])).status, 403]);
  res.push(['staff2 override', (await (await API('staff2')).post(`/api/items/${id}/override`, { data: body })).status(), 403]);
  res.push(['staff1 GET /api/report.csv', (await (await API('staff1')).get('/api/report.csv')).status(), 403]);
  for (const [k, got, want] of res) expect.soft(got, k).toBe(want);
  await LOGIN(page, 'reviewer1');
  await page.goto(`${BASE}/results`);
  const rs = await rows(page);
  expect.soft(rs.length, 'result-row').toBe(1);
  expect.soft(rs.find((r) => r.item === OV)?.status, 'ov still WARN').toBe('WARN');
  test.info().annotations.push({ type: 'api', description: res.map(([k, g, w]) => `${k} → ${g} (want ${w})`).join('\n') });
});
