/** §4.3 G1–G3 · การส่งงาน */
import { test, expect } from '@playwright/test';
import { API, API_SUBMIT, BASE, LOGIN, PAUSE, RESET, RESUME, rows, SUBMIT, WAIT } from '../helpers';
import { OKF, seq } from '../files';

test('TC-G1-1 ชุดปกติ 0 และ 31 รายการถูกปฏิเสธทั้งชุด', async ({ page, request }) => {
  await RESET(request);
  await LOGIN(page, 'staff1');
  // (1) no file selected → submit-error (client-side) or a disabled button
  await page.goto(`${BASE}/submit`);
  const send = page.getByTestId('submit-send');
  if (await send.isEnabled()) {
    await send.click();
    await expect.soft(page.getByTestId('submit-error'), '(1) submit-error').toBeVisible();
  }
  // (2) API with 0 files
  const r2 = await API_SUBMIT(await API('staff1'), []);
  expect.soft(r2.status, '(2) 0 files').toBe(400);
  // (3) 31 files via the UI
  const r3 = await SUBMIT(page, seq(OKF, 1, 31, 2));
  expect.soft(r3.status, '(3) 31 files').toBe(400);
  await page.goto(`${BASE}/results`);
  expect(await page.getByTestId('result-row').count(), '(4) result-row').toBe(0);
});

test('TC-G1-2 ชุดปกติ 30 รายการรับ · Outbox · เสร็จภายใน 60 วินาที', async ({ page, request }) => {
  const files = seq(OKF, 1, 30, 2);
  await RESET(request);
  await LOGIN(page, 'staff1');
  await PAUSE(request);
  expect((await SUBMIT(page, files)).status, 'HTTP').toBe(201);
  await page.goto(`${BASE}/results`);
  const before = await rows(page);
  expect.soft(before.length, 'rows before RESUME').toBe(30);
  for (const r of before)
    expect.soft([r.status, r.attempts, r.seq, r.urgent, r.unit], r.item).toEqual(['QUEUED', '0', '', 'false', 'U1']);
  const t0 = Date.now();
  await RESUME(request);
  const after = (await WAIT(page, files, 60)).filter((r) => files.includes(r.item));
  const sec = (Date.now() - t0) / 1000;
  test.info().annotations.push({ type: 'drain', description: `30 items final in ${sec.toFixed(1)} s` });
  expect.soft(sec, 'seconds to final').toBeLessThanOrEqual(60);
  expect.soft(after.map((r) => r.status), 'all OK').toEqual(Array(30).fill('OK'));
  expect.soft(after.map((r) => Number(r.seq)).sort((a, b) => a - b), 'seq 1–30 unique').toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
});

test('TC-G2-1 ขนาดไฟล์ 5,242,879 / 5,242,880 / 5,242,881 ไบต์', async ({ page, request }) => {
  await RESET(request);
  await LOGIN(page, 'staff1');
  const a = await SUBMIT(page, [`${OKF}sz79.jpg`, `${OKF}01.jpg`]);
  const b = await SUBMIT(page, [`${OKF}sz80.jpg`, `${OKF}02.jpg`]);
  const c = await SUBMIT(page, [`${OKF}sz81.jpg`, `${OKF}03.jpg`]);
  expect.soft([a.status, b.status, c.status], '(ก)(ข)(ค)').toEqual([201, 201, 400]);
  const ok = [`${OKF}sz79.jpg`, `${OKF}01.jpg`, `${OKF}sz80.jpg`, `${OKF}02.jpg`];
  const rs = await WAIT(page, ok);
  expect.soft(rs.length, 'result-row total').toBe(4);
  expect.soft(rs.map((r) => r.status), 'all OK').toEqual(Array(4).fill('OK'));
  expect.soft(rs.filter((r) => r.item === `${OKF}sz81.jpg` || r.item === `${OKF}03.jpg`).length, 'no rows of batch (ค)').toBe(0);
});

test('TC-G2-2 ชนิดไฟล์ PNG รับ · ไฟล์ปลอมและ GIF ปฏิเสธทั้งชุด', async ({ page, request }) => {
  await RESET(request);
  await LOGIN(page, 'staff1');
  const a = await SUBMIT(page, [`${OKF}png.png`]);
  const b = await SUBMIT(page, [`${OKF}fake.jpg`, `${OKF}04.jpg`]);
  const c = await SUBMIT(page, ['p5_nh0_nm0_nv0.gif']);
  expect.soft([a.status, b.status, c.status], '(ก)(ข)(ค)').toEqual([201, 400, 400]);
  const rs = await WAIT(page, [`${OKF}png.png`]);
  expect.soft(rs.length, 'result-row total').toBe(1);
  expect.soft(rs[0]?.status, 'png row').toBe('OK');
});

test('TC-G3-1 ชุดด่วน 4 / 5 รับ · 6 ปฏิเสธ · data-urgent', async ({ page, request }) => {
  const u = seq(`${OKF}u`, 1, 15, 2);
  await RESET(request);
  await LOGIN(page, 'staff1');
  const a = await SUBMIT(page, u.slice(0, 4), true);
  const b = await SUBMIT(page, u.slice(4, 9), true);
  const c = await SUBMIT(page, u.slice(9, 15), true);
  expect.soft([a.status, b.status, c.status], '(ก)(ข)(ค)').toEqual([201, 201, 400]);
  const rs = await WAIT(page, u.slice(0, 9));
  expect.soft(rs.length, 'result-row total').toBe(9);
  expect.soft(rs.map((r) => r.urgent), 'all data-urgent=true').toEqual(Array(9).fill('true'));
  expect.soft(rs.filter((r) => u.slice(9).includes(r.item)).length, 'no u10–u15').toBe(0);
});
