/** §4.10 BUG_MODE (phase D5) · result files of phases B/C */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { test, expect } from '@playwright/test';
import { APP_DIR, BASE, LOGIN, REPO_DIR, showTable, TAG } from '../helpers';

/**
 * TC-BUG-1 runs only in phase D5:  RUN_BUGHUNT=1 npx playwright test --grep TC-BUG-1
 * ① BUG_MODE=1 in APP_DIR/.env → compose up -d web → health → search "BUG" on the 5 pages
 * ② rule subset (R1–R4 · G7 · G3–G6) → hw/test/evidence/bughunt/bug_mode_1.json
 * ③ BUG_MODE=0 (always, in finally) → same subset → bug_mode_0.json must have 0 failures.
 */
test('TC-BUG-1 BUG_MODE=1 ทำให้กติกาผิด ≥ 3 ข้อ โดยไม่มีคำใบ้บนหน้าเว็บ', async ({ page }) => {
  test.skip(process.env.RUN_BUGHUNT !== '1', 'phase D5 (bug hunt) only: RUN_BUGHUNT=1');
  test.setTimeout(3_600_000);
  const envFile = path.join(APP_DIR, '.env');
  const outDir = path.resolve(__dirname, '..', '..', 'evidence', 'bughunt');
  fs.mkdirSync(outDir, { recursive: true });
  const setBug = async (v: '0' | '1') => {
    const text = fs.readFileSync(envFile, 'utf8');
    fs.writeFileSync(envFile, /^BUG_MODE=.*$/m.test(text) ? text.replace(/^BUG_MODE=.*$/m, `BUG_MODE=${v}`) : `${text}\nBUG_MODE=${v}\n`);
    execFileSync('docker', ['compose', 'up', '-d', 'web'], { cwd: APP_DIR, stdio: 'pipe' });
    for (let i = 0; i < 600; i++) {
      try {
        if ((await page.request.get(`${BASE}/api/health`)).status() === 200) return;
      } catch { /* starting */ }
      await page.waitForTimeout(1000);
    }
    throw new Error('health did not return 200');
  };
  const subset = (round: string) => {
    const out = path.join(outDir, `${round}.json`);
    spawnSync('npx', ['playwright', 'test', '--grep', 'TC-(R[1-4]|PRI|MOCK|G[3-6])-', '--reporter=json'], {
      cwd: path.resolve(__dirname, '..'),
      env: { ...process.env, RUN_BUGHUNT: '0', E2E_OUT: path.join(outDir, round) },
      stdio: ['ignore', fs.openSync(out, 'w'), 'inherit'],
    });
    const rep = JSON.parse(fs.readFileSync(out, 'utf8'));
    const failed: string[] = [], ran: string[] = [];
    const walk = (s: any) => {
      for (const sp of s.specs ?? []) { ran.push(sp.title.split(' ')[0]); if (!sp.ok) failed.push(sp.title.split(' ')[0]); }
      for (const c of s.suites ?? []) walk(c);
    };
    rep.suites.forEach(walk);
    test.info().annotations.push({ type: `${round} ran ${ran.length} · failed ${failed.length}`, description: failed.join(' ') });
    return failed;
  };
  try {
    await setBug('1');
    const hints: string[] = [];
    await page.goto(`${BASE}/login`);
    if (/bug/i.test(await page.locator('body').innerText())) hints.push('/login');
    for (const [u, p] of [['staff1', '/submit'], ['staff1', '/results'], ['reviewer1', '/report'], ['admin1', '/telemetry']]) {
      await LOGIN(page, u);
      await page.goto(`${BASE}${p}`);
      if (/bug/i.test(await page.locator('body').innerText())) hints.push(p);
    }
    expect.soft(hints, 'pages showing "BUG"').toEqual([]);
    const fails = subset('bug_mode_1');
    const rules = new Set(fails.map((id) => (/^TC-PRI/.test(id) ? 'G7' : /^TC-MOCK/.test(id) ? 'MOCK' : id.replace(/^TC-([A-Z]\d+).*/, '$1'))));
    expect.soft(rules.size, `distinct rules failing (${[...rules].join(' ')})`).toBeGreaterThanOrEqual(3);
  } finally {
    await setBug('0');
  }
  expect(subset('bug_mode_0'), 'BUG_MODE=0 failures').toEqual([]);
});

const RES = path.join(REPO_DIR, 'hw', 'results');
const readJson = (p: string) => JSON.parse(fs.readFileSync(path.join(RES, p), 'utf8'));
const dataLines = (p: string) => fs.readFileSync(path.join(RES, p), 'utf8').split(/\r?\n/).filter(Boolean);
// finalize gzips logs > 50 MB (README: raw logs may be .gz) · read whichever exists
const gzLines = (p: string) => (fs.existsSync(path.join(RES, p)) ? dataLines(p) : zlib.gunzipSync(fs.readFileSync(path.join(RES, `${p}.gz`))).toString('utf8').split(/\r?\n/).filter(Boolean));
const has = (f: string) => fs.existsSync(path.join(RES, f)) || (f.endsWith('.log') && fs.existsSync(path.join(RES, `${f}.gz`)));

test('TC-TRAIN-1 ไฟล์ผลการเทรน (results/train/)', async ({ page }) => {
  const need = ['split.json', 'train-config.json', 'train-log.csv', 'val-log.csv', 'model-card.json', 'data.yaml'].map((f) => `train/${f}`);
  const missing = need.filter((f) => !fs.existsSync(path.join(RES, f)));
  test.skip(missing.length > 0, `ยังไม่รัน — รอระยะ M/C (missing: ${missing.join(', ')})`);
  const split = readJson('train/split.json');
  const key = (x: any) => (typeof x === 'string' ? x : x.sha256 ?? x.hash);
  const tr = new Set(split.train.map(key));
  const overlap = split.val.map(key).filter((s: string) => tr.has(s));
  expect.soft(split.train.length, 'train').toBe(2605);
  expect.soft(split.val.length, 'val').toBe(114);
  expect.soft(overlap.length, 'sha256 overlap').toBe(0);
  const cfg = readJson('train/train-config.json');
  expect.soft(String(cfg.base_model), 'base_model').toContain('yolo11s');
  expect.soft(cfg.epochs, 'epochs').toBeGreaterThanOrEqual(10);
  expect.soft(typeof cfg.conf_threshold === 'number' && cfg.conf_threshold >= 0.1 && cfg.conf_threshold <= 0.9, 'conf_threshold').toBe(true);
  expect.soft(dataLines('train/val-log.csv').length - 1, 'val-log rows').toBeGreaterThanOrEqual(10);
  const card = readJson('train/model-card.json');
  expect.soft(card.train_seconds, 'train_seconds').toBeLessThanOrEqual(3600);
  const files = JSON.stringify(card.files ?? {});
  expect.soft(/baseline\.pt/.test(files) && /best\.pt/.test(files) && /[0-9a-f]{64}/.test(files), 'files baseline.pt + best.pt + sha256').toBe(true);
  expect.soft(fs.readFileSync(path.join(RES, 'train/data.yaml'), 'utf8'), 'nc').toMatch(/^nc:\s*10\s*$/m);
  await showTable(page, 'TC-TRAIN-1', [['train/val', `${split.train.length}/${split.val.length} overlap ${overlap.length}`], ['config', JSON.stringify(cfg)], ['train_seconds', String(card.train_seconds)]]);
});

test('TC-SERVE-1 ไฟล์ผล Serving และชุดวัดผลลับ', async ({ page }) => {
  const need = ['serving/summary.json', 'serving/nginx_access.log', 'quality/baseline_predictions.jsonl', 'quality/predictions.jsonl', 'train/model-card.json', 'train/val-metrics.json'];
  const missing = need.filter((f) => !has(f));
  test.skip(missing.length > 0, `ยังไม่รัน — รอระยะ M/C (missing: ${missing.join(', ')})`);
  const sum = readJson('serving/summary.json');
  expect.soft(JSON.stringify(sum.slo ?? {}), 'slo').toMatch(/500/);
  for (const k of ['c1', 'c2', 'c3']) {
    const levels: any[] = Array.isArray(sum[k]) ? sum[k] : sum[k]?.levels ?? [];
    for (const l of levels.filter((x) => x.pass === true)) {
      expect.soft(l.p95_ms, `${k} p95_ms`).toBeLessThanOrEqual(500);
      expect.soft(l.error_rate_pct, `${k} error_rate_pct`).toBeLessThan(1);
    }
  }
  expect.soft(sum.failover?.errors_40_90, 'failover.errors_40_90').toBe(0);
  for (const f of ['quality/baseline_predictions.jsonl', 'quality/predictions.jsonl']) expect.soft(dataLines(f).length, f).toBe(82);
  // validation of our own (TEST-PLAN: COMPARE.md · model-card.json) · both models in val-metrics.json, scored at one conf/imgsz
  const card = readJson('train/model-card.json'), vm = readJson('train/val-metrics.json');
  const f1 = vm.models?.trained?.f1_no_hardhat, bf1 = vm.models?.baseline?.f1_no_hardhat;
  expect.soft(card.val_at_selection?.f1_no_hardhat, 'model-card f1 = val-metrics f1').toBe(f1);
  expect.soft(card.conf_threshold === vm.conf_threshold && card.image_size === vm.imgsz, 'same conf_threshold + imgsz for baseline and trained').toBe(true);
  expect.soft(f1, 'f1_no_hardhat').toBeGreaterThanOrEqual(0.8);
  expect.soft(f1 - bf1, 'f1 − baseline').toBeGreaterThanOrEqual(0.05);
  const access = gzLines('serving/nginx_access.log');
  const bad = access.filter((l) => !(l.split('|').length === 9 && l.endsWith(`|${TAG}`)));
  expect.soft(access.length, 'nginx_access.log lines').toBeGreaterThan(0);
  expect.soft(bad.slice(0, 5), `nginx_access.log lines not 9 fields + |${TAG} (${bad.length} of ${access.length})`).toEqual([]);
  await showTable(page, 'TC-SERVE-1', [['summary', JSON.stringify(sum).slice(0, 800)], ['f1 (validation)', `${f1} vs ${bf1}`], ['nginx_access.log', `${access.length} lines · bad ${bad.length}`]]);
});
