/** §4.6 G8 การแก้ผล · หน้า /results */
import { test, expect } from '@playwright/test';
import { API, API_SUBMIT, API_WAIT, BASE, LOGIN, OV, override, PAUSE, RESET, RESUME, ROW, rows, seedOv, SUBMIT, WAIT } from '../helpers';
import { OKF, seq } from '../files';

test('TC-G8-1 เหตุผล 9 / 10 / 11 ตัวอักษร และ "ผ่าน" (V12)', async ({ page, request }) => {
  await RESET(request);
  const id = await seedOv();
  await LOGIN(page, 'reviewer1');
  const rv = await API('reviewer1');
  const st = async () => (await ROW(page, OV).getAttribute('data-status')) ?? '';
  const orig = async () => (await ROW(page, OV).getAttribute('data-original-status')) ?? '';
  // (1) 9 code points · (2) "ผ่าน" — status code measured through the API (the page uses a Server Action)
  for (const [k, reason] of [['(1)', 'คนยืนไกลๆ'], ['(2)', 'ผ่าน']]) {
    const api = await rv.post(`/api/items/${id}/override`, { data: { status: 'OK', reason } });
    expect.soft(api.status(), `${k} API status`).toBe(400);
    const err = await override(page, OV, 'OK', reason);
    expect.soft(err, `${k} override-error visible`).not.toBe('');
    await page.goto(`${BASE}/results`);
    expect.soft(await st(), `${k} still WARN`).toBe('WARN');
  }
  // (3) 10 code points after trim
  expect.soft(await override(page, OV, 'OK', '  เงาบังหมวก  '), '(3) no error').toBe('');
  await page.goto(`${BASE}/results`);
  expect.soft([await st(), await orig()], '(3)').toEqual(['OK', 'WARN']);
  // (4) ALERT · 11 code points
  expect.soft(await override(page, OV, 'ALERT', 'หมวกเห็นชัด'), '(4) no error').toBe('');
  await page.goto(`${BASE}/results`);
  expect.soft([await st(), await orig()], '(4)').toEqual(['ALERT', 'WARN']);
});

test('TC-G8-2 ประวัติการแก้เพิ่มอย่างเดียว · ผู้ส่งงานไม่เห็นปุ่มแก้', async ({ page, request }) => {
  await RESET(request);
  const id = await seedOv();
  await LOGIN(page, 'reviewer1');
  expect(await override(page, OV, 'OK', '  เงาบังหมวก  ')).toBe('');
  expect(await override(page, OV, 'ALERT', 'หมวกเห็นชัด')).toBe('');
  await page.goto(`${BASE}/results`);
  const hist = (await ROW(page, OV).locator('[data-testid=override-history] li').allTextContents()).map((s) => s.trim());
  test.info().annotations.push({ type: 'history', description: hist.join(' | ') });
  expect.soft(hist.length, '(1) 2 entries').toBe(2);
  const time = /\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/;
  expect.soft(hist[0], '(1) first').toMatch(/WARN → OK · reviewer1 · .* · เงาบังหมวก$/);
  expect.soft(hist[1], '(1) second').toMatch(/OK → ALERT · reviewer1 · .* · หมวกเห็นชัด$/);
  for (const h of hist) expect.soft(h, 'time').toMatch(time);
  const [t1, t2] = hist.map((h) => time.exec(h)?.[0] ?? '');
  expect.soft(t1 <= t2, 'sorted by time').toBe(true);
  await LOGIN(page, 'staff1');
  await page.goto(`${BASE}/results`);
  expect.soft(await page.getByTestId('override-open').count(), '(2) staff1 override-open').toBe(0);
  const r = await page.request.post(`${BASE}/api/items/${id}/override`, { data: { status: 'OK', reason: 'ทดสอบสิทธิ์ผู้ส่งงาน' } });
  expect.soft(r.status(), '(3) staff1 API').toBe(403);
  await page.reload();
  expect.soft(await ROW(page, OV).getAttribute('data-status'), '(3) still ALERT').toBe('ALERT');
});

test('TC-RES-1 /results ≥ 300 แถวในหน้าเดียว ใหม่อยู่บน', async ({ page, request }) => {
  const all = seq(`${OKF}r`, 1, 300, 3);
  await RESET(request);
  const s1 = await API('staff1');
  for (let k = 0; k < 10; k++) {
    const b = all.slice(k * 30, k * 30 + 30);
    expect((await API_SUBMIT(s1, b)).status, `batch ${k + 1}`).toBe(201);
    await API_WAIT(s1, b, 60);
  }
  await LOGIN(page, 'staff1');
  await page.goto(`${BASE}/results`);
  const items = (await rows(page)).map((r) => r.item);
  const n = (f: string) => Number(/_r(\d{3})\.jpg$/.exec(f)?.[1]);
  expect.soft(items.length, 'result-row').toBe(300);
  expect.soft(n(items[0]), 'first row in last batch').toBeGreaterThanOrEqual(271);
  expect.soft(n(items[items.length - 1]), 'last row in first batch').toBeLessThanOrEqual(30);
  const pager = page.locator('a[href*="page="], [aria-label*="pagination" i], a:has-text("ถัดไป"), button:has-text("ถัดไป"), a:has-text("Next")');
  expect.soft(await pager.count(), 'no pager').toBe(0);
  await page.mouse.wheel(0, 100_000);
  await page.waitForTimeout(1000);
});

test('TC-RES-2 แอตทริบิวต์ของ result-row ก่อนและหลังถูกหยิบ', async ({ page, request }) => {
  const files = [`${OKF}q1.jpg`, `${OKF}q2.jpg`];
  await RESET(request);
  await LOGIN(page, 'staff1');
  await PAUSE(request);
  expect((await SUBMIT(page, files)).status).toBe(201);
  await page.goto(`${BASE}/results`);
  for (const r of await rows(page))
    expect.soft([r.unit, r.urgent, r.status, r.seq, r.attempts, r.upstream, r.requestId], `before ${r.item}`).toEqual(['U1', 'false', 'QUEUED', '', '0', '', '']);
  await RESUME(request);
  const rs = await WAIT(page, files);
  const g = (f: string) => rs.find((r) => r.item === f)!;
  expect.soft([g(files[0]).seq, g(files[1]).seq], 'seq').toEqual(['1', '2']);
  for (const f of files) {
    const r = g(f);
    expect.soft([r.attempts, r.status, r.original], `after ${f}`).toEqual(['1', 'OK', 'OK']);
    expect.soft(r.upstream, `${f} upstream`).toMatch(/:(8101|8201)$/);
    expect.soft(r.requestId, `${f} request-id`).toMatch(/^[0-9a-f]{32}$/);
    expect.soft([r.P, r.NH, r.NM, r.NV], `${f} cells`).toEqual(['5', '0', '0', '0']);
  }
});
