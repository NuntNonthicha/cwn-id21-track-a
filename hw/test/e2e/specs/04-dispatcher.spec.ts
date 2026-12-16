/** §4.4 G4–G5 · Dispatcher */
import { test, expect } from '@playwright/test';
import { LOGIN, logLines, parseLog, PAUSE, RESET, RESUME, SUBMIT, TAG, WAIT } from '../helpers';
import { OKF, seq } from '../files';

const bySeq = (rs: { seq: string; item: string }[]) => [...rs].sort((a, b) => Number(a.seq) - Number(b.seq)).map((r) => r.item.replace(OKF, '').replace('.jpg', ''));

test('TC-G4-1 ลำดับ 4 : 1 ด่วนติดกัน 3 / 4 (V9)', async ({ page, request }) => {
  const n = seq(`${OKF}n`, 1, 10, 2), u = seq(`${OKF}u`, 1, 10, 2);
  await RESET(request);
  await LOGIN(page, 'staff1');
  await PAUSE(request);
  expect((await SUBMIT(page, n)).status).toBe(201);
  expect((await SUBMIT(page, u.slice(0, 5), true)).status).toBe(201);
  expect((await SUBMIT(page, u.slice(5), true)).status).toBe(201);
  await RESUME(request);
  const order = bySeq(await WAIT(page, [...n, ...u]));
  test.info().annotations.push({ type: 'order by data-seq', description: order.join(' ') });
  const want = ['u01', 'u02', 'u03', 'u04', 'n01', 'u05', 'u06', 'u07', 'u08', 'n02', 'u09', 'u10', 'n03', 'n04', 'n05', 'n06', 'n07', 'n08', 'n09', 'n10'];
  expect(order, 'seq 1–20').toEqual(want);
});

test('TC-G4-2 ไม่มีปกติรอ → ด่วนติดกันได้เกิน 4', async ({ page, request }) => {
  const u = seq(`${OKF}u`, 1, 6, 2);
  await RESET(request);
  await LOGIN(page, 'staff1');
  await PAUSE(request);
  expect((await SUBMIT(page, u.slice(0, 5), true)).status).toBe(201);
  expect((await SUBMIT(page, u.slice(5), true)).status).toBe(201);
  await RESUME(request);
  const rs = await WAIT(page, u);
  expect.soft(bySeq(rs), 'seq 1–6').toEqual(['u01', 'u02', 'u03', 'u04', 'u05', 'u06']);
  expect.soft(rs.map((r) => [r.urgent, r.status]), 'urgent + OK').toEqual(Array(6).fill(['true', 'OK']));
});

test('TC-G5-1 fail2 ล้มเหลว 2 ครั้งแล้วสำเร็จ · poison ล้มเหลว 3 ครั้ง → ERROR (V10)', async ({ page, request }) => {
  const files = [`${OKF}ok.jpg`, 'p5_nh1_nm0_nv0_fail2.jpg', `${OKF}poison.jpg`];
  await RESET(request);
  const L0 = logLines().length;
  await LOGIN(page, 'staff1');
  expect((await SUBMIT(page, files)).status).toBe(201);
  const rs = await WAIT(page, files);
  await page.waitForTimeout(3000);
  const get = (f: string) => rs.find((r) => r.item === f)!;
  expect.soft([get(files[0]).status, get(files[0]).attempts], 'ok').toEqual(['OK', '1']);
  expect.soft([get(files[1]).status, get(files[1]).attempts], 'fail2').toEqual(['ALERT', '3']);
  expect.soft([get(files[2]).status, get(files[2]).original, get(files[2]).attempts], 'poison').toEqual(['ERROR', 'ERROR', '3']);
  for (const f of files.slice(0, 2)) {
    expect.soft(get(f).requestId, `${f} request-id`).toMatch(/^[0-9a-f]{32}$/);
    expect.soft(get(f).upstream, `${f} upstream`).toMatch(/:(8101|8201)$/);
  }
  // The log has no file name: 3 items concurrently → fail2 (500,500,200) + poison (500×3) + ok (200) = 500×5 · 200×2
  const lines = logLines().slice(L0).map(parseLog).filter((l) => l.uri === '/v1/detect');
  test.info().annotations.push({ type: 'nginx', description: lines.map((l) => l.line).join('\n') });
  expect.soft(lines.filter((l) => l.status === '500').length, '500 lines').toBe(5);
  expect.soft(lines.filter((l) => l.status === '200').length, '200 lines').toBe(2);
  expect.soft(lines.length, 'total /v1/detect lines (no 4th attempt)').toBe(7);
});

test('TC-G5-2 ไม่มีครั้งที่ 4 (นับจากล็อก NGINX) และส่งรายการ ERROR ใหม่ได้', async ({ page, request }) => {
  const f = `${OKF}poison.jpg`;
  await RESET(request);
  const L0 = logLines().length;
  await LOGIN(page, 'staff1');
  expect((await SUBMIT(page, [f])).status).toBe(201);
  await WAIT(page, [f]);
  await page.waitForTimeout(5000);
  const first = logLines().slice(L0).map(parseLog);
  test.info().annotations.push({ type: 'nginx after 1st', description: first.map((l) => l.line).join('\n') });
  expect.soft(first.length, 'new lines after 1st submit').toBe(3);
  for (const l of first) {
    expect.soft(l.fields, 'fields').toBe(9);
    expect.soft([l.status, l.uri, l.tag], l.line).toEqual(['500', '/v1/detect', TAG]);
  }
  expect((await SUBMIT(page, [f])).status, 'resubmit').toBe(201);
  const rs = (await WAIT(page, [f, f])).filter((r) => r.item === f);
  await page.waitForTimeout(3000);
  expect.soft(rs.map((r) => [r.status, r.attempts]), '2 rows ERROR/3').toEqual([['ERROR', '3'], ['ERROR', '3']]);
  expect.soft(logLines().length - L0, 'new lines total').toBe(6);
});
