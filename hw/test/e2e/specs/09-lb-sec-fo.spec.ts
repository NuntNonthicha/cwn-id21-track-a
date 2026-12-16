/** §4.9 Load balance · API key · Failover (TC-FO-1 last: it stops a container) */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { APP_DIR, LOGIN, logLines, NGINX, parseLog, RESET, showTable, SUBMIT, TAG, telemetry, WAIT } from '../helpers';
import { makeFiles, OKF, seq } from '../files';

test('TC-LB-1 ส่ง 30 รายการกระจายไป 2 upstream (V15)', async ({ page, request }) => {
  const files = seq(`${OKF}lb`, 1, 30, 2);
  await RESET(request);
  const L0 = logLines().length;
  await LOGIN(page, 'staff1');
  const t0 = Date.now();
  expect((await SUBMIT(page, files)).status).toBe(201);
  const rs = (await WAIT(page, files, 60)).filter((r) => files.includes(r.item));
  expect.soft((Date.now() - t0) / 1000, 'seconds').toBeLessThanOrEqual(60);
  expect.soft(rs.map((r) => r.status), '30 OK').toEqual(Array(30).fill('OK'));
  const { ups } = await telemetry(page);
  test.info().annotations.push({ type: 'telemetry', description: JSON.stringify(ups) });
  expect.soft(ups.length, 'upstream-row').toBe(2);
  for (const u of ups) expect.soft([u.count > 0, u.state], u.upstream).toEqual([true, 'up']);
  expect.soft(ups.reduce((s, u) => s + u.count, 0), 'sum').toBe(30);
  const raw = logLines().slice(L0);
  const lines = raw.map(parseLog).filter((l) => l.uri === '/v1/detect' && l.status === '200');
  test.info().annotations.push({ type: 'nginx upstreams', description: [...new Set(lines.map((l) => l.upstream))].join(' · ') });
  expect.soft(lines.length, '/v1/detect 200 lines').toBe(30);
  expect.soft(new Set(lines.map((l) => l.upstream)).size, 'distinct upstream_addr').toBe(2);
  for (const l of raw) expect.soft(l.split('|').length === 9 && l.endsWith(`|${TAG}`), l).toBe(true);
  const set = new Set(ups.map((u) => u.upstream));
  expect.soft(rs.filter((r) => !set.has(r.upstream)).map((r) => r.upstream), 'row upstream ∈ upstream-row').toEqual([]);
});

test('TC-SEC-1 NGINX ตรวจ API key และแนบ header ทุกคำตอบ', async ({ page, request }) => {
  await RESET(request);
  const [file] = makeFiles(['p5_nh1_nm0_nv0.jpg']);
  const mp = { file: { name: 'p5_nh1_nm0_nv0.jpg', mimeType: 'image/jpeg', buffer: fs.readFileSync(file) } };
  const call = (auth?: string) => request.post(`${NGINX}/v1/detect`, { multipart: mp, headers: auth ? { Authorization: auth } : {} });
  const a = await call(), b = await call('Bearer wrong-key'), c = await call('Bearer hw-mock-api-key');
  const d = await call('bearer hw-mock-api-key'), e = await call('Bearer HW-MOCK-API-KEY'); // case differs = wrong key
  const h = await request.get(`${NGINX}/lb/health`);
  const cj = await c.json().catch(() => null);
  expect.soft(a.status(), '(ก) no Authorization').toBe(401);
  expect.soft(b.status(), '(ข) wrong key').toBe(401);
  expect.soft(a.headers()['x-request-id'] ?? '', '(ก) X-Request-Id').toMatch(/^[0-9a-f]{32}$/);
  expect.soft(b.headers()['x-request-id'] ?? '', '(ข) X-Request-Id').toMatch(/^[0-9a-f]{32}$/);
  // DESIGN §5.5: NGINX itself returns 401 (map $auth_ok) -> no upstream was contacted, so X-Upstream is empty
  expect.soft(a.headers()['x-upstream'] ?? '', '(ก) rejected by NGINX (no X-Upstream)').toBe('');
  expect.soft(b.headers()['x-upstream'] ?? '', '(ข) rejected by NGINX (no X-Upstream)').toBe('');
  for (const [k, r] of [['(ง) bearer lower-case', d], ['(จ) key upper-case', e]] as const) {
    expect.soft([r.status(), r.headers()['x-upstream'] ?? ''], `${k} -> 401 from NGINX`).toEqual([401, '']);
  }
  expect.soft(c.status(), '(ค) right key').toBe(200);
  expect.soft(cj?.answer, '(ค) answer').toEqual({ P: 5, NH: 1, NM: 0, NV: 0 });
  expect.soft(c.headers()['x-request-id'] ?? '', '(ค) X-Request-Id').toMatch(/^[0-9a-f]{32}$/);
  expect.soft(c.headers()['x-upstream'] ?? '', '(ค) X-Upstream').toMatch(/:(8101|8201)$/);
  expect.soft([h.status(), await h.json().catch(() => null)], '/lb/health').toEqual([200, { status: 'ok', service: 'nginx' }]);
  const fmt = (r: typeof a) => `${r.status()} · X-Request-Id=${r.headers()['x-request-id'] ?? '-'} · X-Upstream=${r.headers()['x-upstream'] ?? '-'}`;
  await showTable(page, 'TC-SEC-1 · POST http://nginx:8080/v1/detect (file=p5_nh1_nm0_nv0.jpg)', [
    ['(ก) no Authorization', fmt(a)],
    ['(ข) Bearer wrong-key', fmt(b)],
    ['(ค) Bearer hw-mock-api-key', `${fmt(c)}\nanswer=${JSON.stringify(cj?.answer)}`],
    ['(ง) bearer hw-mock-api-key', fmt(d)],
    ['(จ) Bearer HW-MOCK-API-KEY', fmt(e)],
    ['GET /lb/health', `${h.status()} ${await h.text()}`],
  ]);
});

test('TC-FO-1 หยุด mock-ai-1 แล้วไม่มี ERROR (V16)', async ({ page, request }) => {
  const pre = seq(`${OKF}pre`, 1, 10, 2), fo = seq(`${OKF}fo`, 1, 20, 2);
  const compose = (...args: string[]) => execFileSync('docker', ['compose', ...args], { cwd: APP_DIR, stdio: 'pipe' }).toString();
  await RESET(request);
  await LOGIN(page, 'staff1');
  expect((await SUBMIT(page, pre)).status).toBe(201);
  await WAIT(page, pre);
  try {
    compose('stop', 'mock-ai-1');
    await page.waitForTimeout(10_000);
    expect((await SUBMIT(page, fo)).status).toBe(201);
    const rs = (await WAIT(page, fo, 60)).filter((r) => fo.includes(r.item));
    test.info().annotations.push({ type: 'rows', description: rs.map((r) => `${r.item.slice(-8)}:${r.status}/${r.attempts}@${r.upstream}`).join(' ') });
    expect.soft(rs.filter((r) => r.status === 'OK').length, '20 OK').toBe(20);
    expect.soft(rs.filter((r) => r.status === 'ERROR').length, 'ERROR').toBe(0);
    const { ups } = await telemetry(page);
    test.info().annotations.push({ type: 'telemetry', description: JSON.stringify(ups) });
    const r8201 = ups.filter((u) => u.upstream.endsWith(':8201'));
    const r8101 = ups.filter((u) => u.upstream.endsWith(':8101'));
    expect.soft(r8201.map((u) => u.state), 'row :8201 down').toEqual(['down']);
    expect.soft(r8101.length, 'exactly one row :8101').toBe(1);
    expect.soft(r8101[0]?.count ?? 0, 'row :8101 count').toBeGreaterThanOrEqual(20);
  } finally {
    compose('start', 'mock-ai-1'); // always restart the upstream
  }
});
