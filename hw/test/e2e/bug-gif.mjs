// TC-BUG-1 GIF source: renders the per-test results of rounds ② BUG_MODE=1 and ③ BUG_MODE=0 as a table and
// records it (the TC-BUG-1 video itself is 6 min of waiting). Usage: node bug-gif.mjs <bughunt dir> <video dir>
// then (128 colours keeps it under 3 MB): ffmpeg -i <webm> -vf "fps=10,scale=960:-1,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle" TC-BUG-1.gif
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const [dir, vidDir] = process.argv.slice(2);
const rows = (f) => {
  const out = [];
  const walk = (s) => {
    for (const sp of s.specs ?? []) out.push([sp.title.split(' ')[0], sp.tests.flatMap((t) => t.results).at(-1)?.status ?? 'none']);
    (s.suites ?? []).forEach(walk);
  };
  JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8')).suites.forEach(walk);
  return out;
};
const a = rows('bug_mode_1.json'), b = new Map(rows('bug_mode_0.json'));
const fails = (r) => r.filter((x) => x[1] !== 'passed').length;
const cell = (s) => `<td style="color:${s === 'passed' ? '#1a7f37' : '#cf222e'};font-weight:${s === 'passed' ? 400 : 700}">${s === 'passed' ? 'ผ่าน' : 'ไม่ผ่าน'}</td>`;
const html = `<html><body style="font:14px sans-serif;margin:16px"><h2>TC-BUG-1 · hw-21a-49ym0p · รอบ ② BUG_MODE=1 · รอบ ③ BUG_MODE=0</h2>
<p>คำสั่ง: npx playwright test --grep "TC-(R[1-4]|PRI|MOCK|G[3-6])-" · รัน ${a.length} / ${b.size} ข้อ · ไม่ผ่าน ${fails(a)} / ${fails([...b])}</p>
<table border=1 cellpadding=3 style="border-collapse:collapse"><tr><th>Test Case</th><th>BUG_MODE=1</th><th>BUG_MODE=0</th></tr>
${a.map(([id, s]) => `<tr><td>${id}</td>${cell(s)}${cell(b.get(id) ?? 'none')}</tr>`).join('')}</table></body></html>`;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 960, height: 600 }, recordVideo: { dir: vidDir, size: { width: 960, height: 600 } } });
const page = await ctx.newPage();
await page.setContent(html);
await page.waitForTimeout(2500);
for (let y = 0; y < 1050; y += 150) { await page.mouse.wheel(0, 150); await page.waitForTimeout(700); }
await page.waitForTimeout(1500);
const v = await page.video().path();
await ctx.close();
await browser.close();
console.log(v);
