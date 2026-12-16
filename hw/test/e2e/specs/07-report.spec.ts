/** §4.7 G9–G11 · รายงานรายวันและ CSV */
import fs from 'node:fs';
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { API, API_SUBMIT, API_WAIT, BASE, LOGIN, override, RESET, reportRow, SUBMIT, TODAY, WAIT } from '../helpers';
import { OKF, WARNF, seq } from '../files';

async function openReport(page: Page) {
  await LOGIN(page, 'reviewer1');
  await page.goto(`${BASE}/report`);
}

/** Send `names` in batches of `sizes`, draining each batch before the next (avoids G6). */
async function batches(ctx: APIRequestContext, names: string[], sizes: number[]) {
  let i = 0;
  for (const n of sizes) {
    const b = names.slice(i, i + n);
    i += n;
    expect((await API_SUBMIT(ctx, b)).status, `batch of ${n}`).toBe(201);
    await API_WAIT(ctx, b, 90);
  }
}

test('TC-G9-1 ตัวหาร 0 → NA (มีแต่ INVALID และ ERROR)', async ({ page, request }) => {
  const files = ['p0_nh0_nm0_nv0.jpg', `${OKF}poison.jpg`];
  await RESET(request);
  await LOGIN(page, 'staff1');
  expect((await SUBMIT(page, files)).status).toBe(201);
  await WAIT(page, files);
  await openReport(page);
  const r = await reportRow(page, 'U1');
  expect.soft([r.okRate, r.alert, r.total, r.ok, r.invalid, r.error]).toEqual(['NA', 'none', '2', '0', '1', '1']);
});

test('TC-G9-2 ปัดครึ่งขึ้น 6.25 → 6.3 และ 66.66… → 66.7', async ({ page, request }) => {
  const u1 = [`${OKF}k01.jpg`, ...seq(`${WARNF}w`, 1, 15, 2)];
  const u2 = [`${OKF}k02.jpg`, `${OKF}k03.jpg`, `${WARNF}w16.jpg`];
  await RESET(request);
  await LOGIN(page, 'staff1');
  expect((await SUBMIT(page, u1)).status).toBe(201);
  await LOGIN(page, 'staff2');
  expect((await SUBMIT(page, u2)).status).toBe(201);
  await LOGIN(page, 'reviewer1');
  await WAIT(page, [...u1, ...u2]);
  await openReport(page);
  const a = await reportRow(page, 'U1'), b = await reportRow(page, 'U2');
  expect.soft([a.okRate, a.total, a.ok, a.warn, a.alert], 'U1').toEqual(['6.3', '16', '1', '15', 'red']);
  expect.soft([b.okRate, b.total, b.alert], 'U2').toEqual(['66.7', '3', 'red']);
});

/** TC-G9-3 steps (shared with TC-G11-1): 12 files → report → override ov → report. */
async function g93(page: Page, request: APIRequestContext) {
  const files = [...seq(`${OKF}o`, 1, 9, 2), `${WARNF}ov.jpg`, 'p0_nh0_nm0_nv0.jpg', `${OKF}poison.jpg`];
  await RESET(request);
  await LOGIN(page, 'staff1');
  expect((await SUBMIT(page, files)).status).toBe(201);
  await WAIT(page, files);
  await openReport(page);
  const before = await reportRow(page, 'U1');
  await override(page, `${WARNF}ov.jpg`, 'OK', 'หมวกเห็นชัด');
  await page.goto(`${BASE}/report`);
  const after = await reportRow(page, 'U1');
  return { before, after };
}

test('TC-G9-3 ไม่นับ INVALID/ERROR · รายงานเปลี่ยนตามการแก้ผล', async ({ page, request }) => {
  const { before: b, after: a } = await g93(page, request);
  expect.soft([b.okRate, b.alert, b.total, b.ok, b.warn, b.invalid, b.error], 'before').toEqual(['90.0', 'none', '12', '9', '1', '1', '1']);
  expect.soft([a.okRate, a.total, a.ok, a.warn], 'after').toEqual(['100.0', '12', '10', '0']);
});

test('TC-G10-1 สีแดงที่ 89.9 / 90.0 / 90.1', async ({ page, request }) => {
  test.setTimeout(600_000);
  await RESET(request);
  const s1 = await API('staff1'), s2 = await API('staff2');
  await batches(s1, [...seq(`${OKF}a`, 1, 80, 2), ...seq(`${WARNF}b`, 1, 9, 2)], [30, 30, 29]);
  await batches(s2, [...seq(`${OKF}c`, 1, 91, 2), ...seq(`${WARNF}d`, 1, 10, 2)], [30, 30, 30, 11]);
  await openReport(page);
  const ga = await reportRow(page, 'U1'), gc = await reportRow(page, 'U2');
  expect.soft([ga.okRate, ga.alert, ga.total], '(ก) U1').toEqual(['89.9', 'red', '89']);
  expect.soft([gc.okRate, gc.alert, gc.total], '(ค) U2').toEqual(['90.1', 'none', '101']);
  await RESET(request);
  await batches(s1, [...seq(`${OKF}e`, 1, 9, 2), `${WARNF}f01.jpg`], [10]);
  await page.goto(`${BASE}/report`);
  const gb = await reportRow(page, 'U1');
  expect.soft([gb.okRate, gb.alert, gb.total], '(ข) U1').toEqual(['90.0', 'none', '10']);
});

test('TC-G11-1 CSV คอลัมน์ตามลำดับ และตัวเลขตรงกับ report-row', async ({ page, request }) => {
  const { after } = await g93(page, request);
  expect(after.okRate, 'precondition U1 = 100.0').toBe('100.0');
  const dlP = page.waitForEvent('download');
  await page.getByTestId('report-export-csv').click();
  const dl = await dlP;
  const fileText = fs.readFileSync((await dl.path())!, 'utf8');
  const api = await page.request.get(`${BASE}/api/report.csv?date=${TODAY()}`);
  expect.soft(api.status(), 'HTTP').toBe(200);
  expect.soft(api.headers()['content-type'] ?? '', 'Content-Type').toMatch(/^text\/csv/);
  const apiText = await api.text();
  test.info().annotations.push({ type: 'csv', description: fileText });
  for (const [src, text] of [['download', fileText], ['api', apiText]]) {
    const lines = text.replace(/^﻿/, '').trim().split(/\r?\n/);
    expect.soft(lines[0], `${src} header`).toBe('date,unit,total,ok,warn,alert,invalid,error,ok_rate');
    expect.soft(lines, `${src} U1`).toContain(`${TODAY()},U1,12,10,0,0,1,1,100.0`);
    expect.soft(lines, `${src} U2`).toContain(`${TODAY()},U2,0,0,0,0,0,0,NA`);
    for (const unit of ['U1', 'U2']) {
      const r = await reportRow(page, unit);
      expect.soft(lines, `${src} ${unit} = report-row`).toContain([TODAY(), unit, r.total, r.ok, r.warn, r.nAlert, r.invalid, r.error, r.okRate].join(','));
    }
  }
});

test('TC-RPT-1 report-date ค่าเริ่มต้นวันนี้ Asia/Bangkok และเปลี่ยนวัน', async ({ page, request }) => {
  await RESET(request);
  const s1 = await API('staff1');
  expect((await API_SUBMIT(s1, [`${OKF}01.jpg`])).status).toBe(201);
  await API_WAIT(s1, [`${OKF}01.jpg`]);
  await openReport(page);
  expect.soft(await page.getByTestId('report-date').inputValue(), 'default').toBe(TODAY());
  expect.soft(await page.getByTestId('report-row').count(), 'rows').toBe(2);
  const t = await reportRow(page, 'U1');
  expect.soft([t.total, t.okRate], 'today U1').toEqual(['1', '100.0']);
  const y = new Date(Date.parse(`${TODAY()}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  await page.getByTestId('report-date').fill(y);
  await page.waitForURL((u) => u.searchParams.get('date') === y);
  await expect(page.locator(`[data-testid=report-row][data-date="${y}"]`)).toHaveCount(2);
  for (const unit of ['U1', 'U2']) {
    const r = await reportRow(page, unit);
    expect.soft([r.total, r.okRate, r.alert], `yesterday ${unit}`).toEqual(['0', 'NA', 'none']);
  }
  const csv = (await (await page.request.get(`${BASE}/api/report.csv?date=${y}`)).text()).replace(/^﻿/, '').trim().split(/\r?\n/);
  expect.soft(csv, 'csv yesterday').toEqual(['date,unit,total,ok,warn,alert,invalid,error,ok_rate', `${y},U1,0,0,0,0,0,0,NA`, `${y},U2,0,0,0,0,0,0,NA`]);
});
