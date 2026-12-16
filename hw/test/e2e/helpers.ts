/** Shared steps of TEST-PLAN §3 (S-RESET · S-PAUSE · S-RESUME · S-LOGIN · S-SUBMIT · S-API-SUBMIT · S-WAIT · S-ROW). */
import fs from 'node:fs';
import path from 'node:path';
import { expect, request as pwRequest, type APIRequestContext, type Page } from '@playwright/test';
import { makeFiles } from './files';

export const BASE = process.env.BASE_URL || 'http://127.0.0.1:3430';
export const NGINX = process.env.NGINX_URL || 'http://127.0.0.1:8080';
export const TEST_KEY = process.env.TEST_KEY || 'hw-test-key';
export const PASS = 'Hw-test-pass';
export const TAG = process.env.STUDENT_TAG || 'hw-21a-49ym0p';
/** hw/app of the checkout under test (compose project + logs/). In the container: /workspace/clone-a/hw/app */
export const APP_DIR = path.resolve(process.env.APP_DIR || path.join(__dirname, '..', '..', 'app'));
/** repository root of the checkout under test. In the container: /workspace/clone-a */
export const REPO_DIR = path.resolve(process.env.REPO_DIR || path.join(__dirname, '..', '..', '..'));
export const NGINX_LOG = path.join(APP_DIR, 'logs', 'nginx_access.log');
export const FINAL = ['OK', 'WARN', 'ALERT', 'INVALID', 'ERROR'];

const headers = { 'X-Test-Key': TEST_KEY };

export async function RESET(request: APIRequestContext) {
  const r = await request.post(`${BASE}/api/test/reset`, { headers });
  expect(r.status(), 'S-RESET').toBe(200);
  expect(await r.json(), 'S-RESET body').toEqual({ ok: true });
}
export async function PAUSE(request: APIRequestContext, paused = true) {
  const r = await request.post(`${BASE}/api/test/dispatcher`, { headers, data: { paused } });
  expect(r.status(), paused ? 'S-PAUSE' : 'S-RESUME').toBe(200);
  expect(await r.json()).toEqual({ paused });
}
export const RESUME = (request: APIRequestContext) => PAUSE(request, false);

const current = new WeakMap<Page, string>();

/** S-LOGIN(u) on the same page (one page per test → one video). Clears the previous session first. */
export async function LOGIN(page: Page, user: string) {
  if (current.get(page) === user) return;
  await page.context().clearCookies();
  await page.goto(`${BASE}/login`);
  await page.getByTestId('login-username').fill(user);
  await page.getByTestId('login-password').fill(PASS);
  await page.getByTestId('login-submit').click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  current.set(page, user);
}
export const forgetLogin = (page: Page) => current.delete(page);

export interface SubmitResult {
  status: number;
  retryAfter: string | null;
  body: any;
}

/** S-SUBMIT(files, urgent) through the UI; returns the POST /api/submit status, Retry-After and JSON body. */
export async function SUBMIT(page: Page, names: string[], urgent = false): Promise<SubmitResult> {
  const files = makeFiles(names);
  await page.goto(`${BASE}/submit`);
  await page.getByTestId('submit-files').setInputFiles(files);
  if (urgent) await page.getByTestId('submit-urgent').check();
  const respP = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/submit' && r.request().method() === 'POST', { timeout: 60_000 });
  await page.getByTestId('submit-send').click();
  const resp = await respP;
  const out = { status: resp.status(), retryAfter: resp.headers()['retry-after'] ?? null, body: await resp.json().catch(() => null) };
  if (out.status === 201) await expect(page.getByTestId('submit-ok')).toBeVisible();
  else await expect(page.getByTestId('submit-error')).toBeVisible();
  return out;
}

/** A request context holding u's session cookie (POST /api/auth/login JSON). */
export async function API(user?: string): Promise<APIRequestContext> {
  const ctx = await pwRequest.newContext({ baseURL: BASE });
  if (user) {
    const r = await ctx.post('/api/auth/login', { data: { username: user, password: PASS } });
    expect(r.status(), `API(${user}) login`).toBe(200);
  }
  return ctx;
}

const mime = (n: string) => (/\.png$/i.test(n) ? 'image/png' : /\.gif$/i.test(n) ? 'image/gif' : 'image/jpeg');

/** S-API-SUBMIT(ctx, files, urgent): multipart POST /api/submit (field `files` repeated + `urgent`). */
export async function API_SUBMIT(ctx: APIRequestContext, names: string[], urgent = false): Promise<SubmitResult> {
  const form = new FormData();
  for (const [i, p] of makeFiles(names).entries()) form.append('files', new File([fs.readFileSync(p)], names[i], { type: mime(names[i]) }));
  form.append('urgent', urgent ? 'true' : 'false');
  const r = await ctx.post('/api/submit', { multipart: form });
  return { status: r.status(), retryAfter: r.headers()['retry-after'] ?? null, body: await r.json().catch(() => null) };
}

export const ROW = (page: Page, f: string) => page.locator(`[data-testid=result-row][data-item="${f}"]`);

export interface RowInfo {
  item: string; unit: string; urgent: string; status: string; original: string; seq: string;
  attempts: string; upstream: string; requestId: string; id: string; P: string; NH: string; NM: string; NV: string;
}
export async function rows(page: Page): Promise<RowInfo[]> {
  return page.locator('[data-testid=result-row]').evaluateAll((els) =>
    els.map((e) => {
      const a = (n: string) => e.getAttribute(`data-${n}`) ?? '';
      const c = (n: string) => (e.querySelector(`[data-col="${n}"]`)?.textContent ?? '').trim();
      return {
        item: a('item'), unit: a('unit'), urgent: a('urgent'), status: a('status'), original: a('original-status'), seq: a('seq'),
        attempts: a('attempts'), upstream: a('upstream'), requestId: a('request-id'), id: a('id'),
        P: c('P'), NH: c('NH'), NM: c('NM'), NV: c('NV'),
      };
    }),
  );
}

/** S-WAIT: reload /results every 1 s until every name (with multiplicity) has a row with a final data-status. */
export async function WAIT(page: Page, names: string[], t = 60): Promise<RowInfo[]> {
  const deadline = Date.now() + t * 1000;
  const want = new Set(names);
  for (;;) {
    await page.goto(`${BASE}/results`);
    const rs = await rows(page);
    const mine = rs.filter((r) => want.has(r.item));
    const done = mine.filter((r) => FINAL.includes(r.status)).length;
    if (done >= names.length) return rs;
    if (Date.now() > deadline) throw new Error(`S-WAIT(${t}s): ${done}/${names.length} final (${mine.length} rows seen)`);
    await page.waitForTimeout(1000);
  }
}

/** Same as WAIT through GET /api/results (no page; keeps long multi-batch tests short in the video). */
export async function API_WAIT(ctx: APIRequestContext, names: string[], t = 60) {
  const deadline = Date.now() + t * 1000;
  const want = new Set(names);
  for (;;) {
    const j = await (await ctx.get('/api/results')).json();
    const items: any[] = Array.isArray(j) ? j : j.items ?? [];
    const done = items.filter((i) => want.has(i.filename) && FINAL.includes(i.status)).length;
    if (done >= names.length) return items;
    if (Date.now() > deadline) throw new Error(`API_WAIT(${t}s): ${done}/${names.length} final`);
    await new Promise((r) => setTimeout(r, 500));
  }
}

/** Fill the normal queue with `n` items (6 × 30 alternating staff1/staff2, then the rest) — all must be 201. */
export async function FILL(n: number, prefix = 'p5_nh0_nm0_nv0_g') {
  const s1 = await API('staff1'), s2 = await API('staff2');
  const names = Array.from({ length: n }, (_, i) => `${prefix}${String(i + 1).padStart(3, '0')}.jpg`);
  for (let i = 0, k = 0; i < n; i += 30, k++) {
    const r = await API_SUBMIT(k % 2 ? s2 : s1, names.slice(i, i + 30));
    expect(r.status, `fill batch ${k + 1}`).toBe(201);
  }
  return { s1, s2, names };
}

/** NGINX `log_format hw`: request_id|msec|upstream_addr|upstream_response_time|request_time|status|method|uri|tag */
export function logLines(): string[] {
  return fs.existsSync(NGINX_LOG) ? fs.readFileSync(NGINX_LOG, 'utf8').split('\n').filter(Boolean) : [];
}
export function parseLog(line: string) {
  const f = line.split('|');
  return { line, fields: f.length, upstream: f[2], status: f[5], method: f[6], uri: f[7], tag: f[8] };
}

/** Today in Asia/Bangkok as YYYY-MM-DD (TEST-PLAN §2). */
export const TODAY = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());

export async function telemetry(page: Page) {
  await LOGIN(page, 'admin1');
  await page.goto(`${BASE}/telemetry`);
  const pending = Number((await page.getByTestId('telemetry-pending').textContent())?.trim());
  const ups = await page.locator('[data-testid=upstream-row]').evaluateAll((els) =>
    els.map((e) => ({ upstream: e.getAttribute('data-upstream') ?? '', state: e.getAttribute('data-state') ?? '', count: Number(e.getAttribute('data-count')) })),
  );
  return { pending, ups };
}

export async function reportRow(page: Page, unit: string) {
  return page.locator(`[data-testid=report-row][data-unit="${unit}"]`).evaluate((e) => ({
    okRate: e.getAttribute('data-ok-rate'), alert: e.getAttribute('data-alert'), total: e.getAttribute('data-total'),
    ok: e.getAttribute('data-n-ok'), warn: e.getAttribute('data-n-warn'), nAlert: e.getAttribute('data-n-alert'),
    invalid: e.getAttribute('data-n-invalid'), error: e.getAttribute('data-n-error'),
  }));
}

/** Show a small result table in the video (for tests whose work happens outside the browser). */
export async function showTable(page: Page, title: string, rowsKV: Array<[string, string]>) {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  await page.setContent(`<body style="font:15px sans-serif;margin:20px"><h2>${esc(title)}</h2><table border=1 cellpadding=6 style="border-collapse:collapse">${rowsKV
    .map(([k, v]) => `<tr><td>${esc(k)}</td><td><pre style="margin:0;white-space:pre-wrap">${esc(v)}</pre></td></tr>`)
    .join('')}</table></body>`);
  await page.waitForTimeout(2500);
}

export const OV = `p5_nh0_nm1_nv0_ov.jpg`;

/** staff1 sends the `ov` file (WARN) and waits for it; returns the item id. */
export async function seedOv() {
  const s1 = await API('staff1');
  expect((await API_SUBMIT(s1, [OV])).status).toBe(201);
  const items = await API_WAIT(s1, [OV]);
  return items.find((i: any) => i.filename === OV).id as string;
}

/** reviewer UI: override-open in row → status → reason → submit. Returns the override-error text ('' when none). */
export async function override(page: Page, file: string, status: string, reason: string) {
  await page.goto(`${BASE}/results`);
  await ROW(page, file).getByTestId('override-open').click();
  await page.getByTestId('override-status').selectOption(status);
  await page.getByTestId('override-reason').fill(reason);
  await page.getByTestId('override-submit').click();
  // The Server Action always redirects: rule broken -> ?err=… (box + override-error), saved -> ?saved=….
  // networkidle fired before that redirect rendered (flaky TC-G8-1 in final1), and the URL changes
  // before React renders, so: wait for the URL, then on ?err= wait for the element (missing -> timeout).
  await page.waitForURL(/[?&](err|saved)=/);
  if (!/[?&]err=/.test(page.url())) return '';
  return ((await page.getByTestId('override-error').textContent()) ?? '').trim() || '(empty)';
}

