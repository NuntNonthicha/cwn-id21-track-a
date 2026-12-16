/** §4.5 G6 · เพดาน 429 · telemetry */
import { test, expect } from '@playwright/test';
import { API, API_SUBMIT, BASE, FILL, LOGIN, PAUSE, RESET, RESUME, ROW, SUBMIT, telemetry } from '../helpers';
import { OKF, seq } from '../files';

test('TC-G6-1 P_q + n = 199 / 200 รับ · 201 → 429 Retry-After: 60 · ด่วนยังรับ (V11)', async ({ page, request }) => {
  await RESET(request);
  await PAUSE(request);
  const { s1, s2 } = await FILL(180); // 6 × 30 alternating staff1/staff2, every batch 201
  const r199 = await API_SUBMIT(s1, seq(`${OKF}g`, 181, 199, 3));
  const r200 = await API_SUBMIT(s2, [`${OKF}g200.jpg`]);
  expect.soft([r199.status, r200.status], '199 · 200').toEqual([201, 201]);
  await LOGIN(page, 'staff1');
  const r201 = await SUBMIT(page, [`${OKF}g201.jpg`]);
  expect.soft(r201.status, '201 → 429').toBe(429);
  expect.soft(r201.retryAfter, 'Retry-After').toBe('60');
  await page.goto(`${BASE}/results`);
  expect.soft(await ROW(page, `${OKF}g201.jpg`).count(), 'no g201 row').toBe(0);
  const ru = await SUBMIT(page, seq(`${OKF}gu`, 1, 5, 1), true);
  expect.soft(ru.status, 'urgent 5 while full').toBe(201);
  const t = await telemetry(page);
  expect.soft(t.pending, 'telemetry-pending').toBe(200);
});

test('TC-G6-2 สูตร Retry-After ที่ 208 / 209 และการปฏิเสธไม่เพิ่มคิว', async ({ page, request }) => {
  await RESET(request);
  await PAUSE(request);
  const { s1 } = await FILL(200);
  const a = await API_SUBMIT(s1, seq(`${OKF}h`, 1, 8, 2));
  const b = await API_SUBMIT(s1, seq(`${OKF}h`, 11, 19, 2));
  expect.soft([a.status, a.retryAfter, a.body?.retry_after], '208').toEqual([429, '60', 60]);
  expect.soft([b.status, b.retryAfter, b.body?.retry_after], '209').toEqual([429, '120', 120]);
  const t = await telemetry(page);
  expect.soft(t.pending, 'telemetry-pending').toBe(200);
});

test('TC-G6-3 2 ไซต์ส่งพร้อมกันตอนคิวใกล้เต็ม (advisory lock)', async ({ page, request }) => {
  await RESET(request);
  await PAUSE(request);
  const { s1, s2 } = await FILL(180);
  const [x, y] = await Promise.all([API_SUBMIT(s1, seq(`${OKF}x`, 1, 20, 2)), API_SUBMIT(s2, seq(`${OKF}y`, 1, 20, 2))]);
  test.info().annotations.push({ type: 'concurrent', description: `staff1 ${x.status} RA=${x.retryAfter} · staff2 ${y.status} RA=${y.retryAfter}` });
  expect.soft([x.status, y.status].sort(), 'one 201 + one 429').toEqual([201, 429]);
  expect.soft([x, y].find((r) => r.status === 429)?.retryAfter, 'Retry-After').toBe('180');
  const t = await telemetry(page);
  expect.soft(t.pending, 'telemetry-pending').toBe(200);
});

test('TC-TEL-1 telemetry-pending นับเฉพาะปกติ · upstream-row', async ({ page, request }) => {
  await RESET(request);
  await PAUSE(request);
  const s1 = await API('staff1');
  expect((await API_SUBMIT(s1, seq(`${OKF}t`, 1, 7, 1))).status).toBe(201);
  expect((await API_SUBMIT(s1, seq(`${OKF}tu`, 1, 3, 1), true)).status).toBe(201);
  const before = await telemetry(page);
  expect.soft(before.pending, 'pending before RESUME').toBe(7);
  await RESUME(request);
  let t = before;
  for (const end = Date.now() + 60_000; Date.now() < end; ) {
    await page.waitForTimeout(1000);
    t = await telemetry(page);
    if (t.ups.reduce((s, u) => s + u.count, 0) >= 10 && t.pending === 0) break;
  }
  test.info().annotations.push({ type: 'telemetry', description: JSON.stringify(t) });
  expect.soft(t.pending, 'pending after').toBe(0);
  for (const u of t.ups) expect.soft(u.upstream && u.state && Number.isFinite(u.count), `attrs ${JSON.stringify(u)}`).toBeTruthy();
  expect.soft(t.ups.reduce((s, u) => s + u.count, 0), 'sum data-count').toBe(10);
  expect.soft(t.ups.map((u) => u.state), 'all up').toEqual(t.ups.map(() => 'up'));
});
