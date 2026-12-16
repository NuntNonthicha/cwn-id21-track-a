/**
 * Test-file generator (TEST-PLAN §2 / TEST-DATA §5). Written at runtime into .files/; nothing large is committed.
 *  - *.jpg  : one real 640 × 640 JPEG (ffmpeg testsrc, ~15–30 KB) copied under every name.
 *  - *_sz79 / _sz80 / _sz81.jpg : that JPEG padded with COM segments to exactly 5,242,879 / 880 / 881 bytes.
 *  - *.png  : real 640 × 640 PNG · *.gif : real GIF · *_fake.jpg : ASCII "not an image".
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const OUT_DIR = path.resolve(process.env.E2E_FILES_DIR || path.join(__dirname, '.files'));

function base(ext: 'jpg' | 'png' | 'gif'): Buffer {
  const p = path.join(OUT_DIR, `_base.${ext}`);
  if (!fs.existsSync(p)) {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=640x640:rate=1', '-frames:v', '1', ...(ext === 'jpg' ? ['-q:v', '6'] : []), p]);
  }
  return fs.readFileSync(p);
}

/** JPEG padded right after SOI with COM (FF FE) segments so the file is exactly `total` bytes. */
function jpegExact(total: number): Buffer {
  const j = base('jpg');
  let pad = total - j.length;
  const segs: Buffer[] = [];
  while (pad > 0) {
    // a segment is 4 header bytes + body (≤ 65533); never leave a remainder smaller than 4
    let len = Math.min(pad, 65537);
    if (pad - len > 0 && pad - len < 4) len -= 4;
    const body = len - 4;
    const s = Buffer.alloc(len, 0x41);
    s[0] = 0xff; s[1] = 0xfe; s.writeUInt16BE(body + 2, 2);
    segs.push(s);
    pad -= len;
  }
  const out = Buffer.concat([j.subarray(0, 2), ...segs, j.subarray(2)]);
  if (out.length !== total) throw new Error(`jpegExact ${out.length} != ${total}`);
  return out;
}

function contentFor(name: string): Buffer {
  if (/_fake\.jpg$/i.test(name)) return Buffer.from('not an image');
  const sz = /_sz(79|80|81)\.jpg$/i.exec(name);
  if (sz) return jpegExact(5_242_800 + Number(sz[1]));
  if (/\.png$/i.test(name)) return base('png');
  if (/\.gif$/i.test(name)) return base('gif');
  return base('jpg');
}

/** Writes the named files (once) and returns absolute paths in the same order. */
export function makeFiles(names: string[]): string[] {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  return names.map((n) => {
    const p = path.join(OUT_DIR, n);
    if (!fs.existsSync(p)) fs.writeFileSync(p, contentFor(n));
    return p;
  });
}

/** seq('p5_nh0_nm0_nv0_g', 1, 3, 3) → p5_nh0_nm0_nv0_g001.jpg … _g003.jpg */
export function seq(prefix: string, from: number, to: number, width: number, ext = '.jpg'): string[] {
  const out: string[] = [];
  for (let i = from; i <= to; i++) out.push(`${prefix}${String(i).padStart(width, '0')}${ext}`);
  return out;
}

export const OKF = 'p5_nh0_nm0_nv0_';
export const WARNF = 'p5_nh0_nm1_nv0_';

// self-check: node -e "require('./files').selfCheck()" (via tsx/playwright loader)
export function selfCheck() {
  for (const s of [79, 80, 81]) {
    const [p] = makeFiles([`${OKF}sz${s}.jpg`]);
    const b = fs.readFileSync(p);
    if (b.length !== 5_242_800 + s || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) throw new Error(`bad sz${s}`);
  }
}
