# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: 05-g6-telemetry.spec.ts >> TC-G6-1 P_q + n = 199 / 200 รับ · 201 → 429 Retry-After: 60 · ด่วนยังรับ (V11)
- Location: specs/05-g6-telemetry.spec.ts:6:1

# Error details

```
Error: 201 → 429

expect(received).toBe(expected) // Object.is equality

Expected: 429
Received: 201
```

```
Error: Retry-After

expect(received).toBe(expected) // Object.is equality

Expected: "60"
Received: null
```

```
Error: no g201 row

expect(received).toBe(expected) // Object.is equality

Expected: 0
Received: 1
```

```
Error: telemetry-pending

expect(received).toBe(expected) // Object.is equality

Expected: 200
Received: 201
```

# Page snapshot

```yaml
- generic [active] [ref=f5e1]:
  - banner [ref=f5e2]:
    - link [ref=f5e3] [cursor=pointer]:
      - /url: /
      - img "SiteGate" [ref=f5e4]
      - strong [ref=f5e5]: SiteGate
    - navigation [ref=f5e6]:
      - link "สถานะระบบ" [ref=f5e7] [cursor=pointer]:
        - /url: ""
    - generic [ref=f5e8]:
      - generic [ref=f5e9]: admin1 · ผู้ดูแลระบบ
      - button "ออกจากระบบ" [ref=f5e11]
  - main [ref=f5e12]:
    - heading "สถานะระบบ" [level=1] [ref=f5e13]
    - paragraph [ref=f5e14]:
      - text: "รูปปกติที่รอประมวลผล (QUEUED + PROCESSING):"
      - strong [ref=f5e15]: "201"
      - generic [ref=f5e16]: "Dispatcher: หยุดชั่วคราว"
    - table [ref=f5e17]:
      - rowgroup [ref=f5e18]:
        - row [ref=f5e19]:
          - columnheader "Upstream" [ref=f5e20]
          - columnheader "สถานะ" [ref=f5e21]
          - columnheader "จำนวนคำตอบ" [ref=f5e22]
          - columnheader "ตอบล่าสุด (UTC)" [ref=f5e23]
          - columnheader "สำเร็จล่าสุด (UTC)" [ref=f5e24]
          - columnheader "ล้มเหลวล่าสุด (UTC)" [ref=f5e25]
      - rowgroup [ref=f5e26]:
        - row [ref=f5e27]:
          - cell "ยังไม่มีคำตอบจาก upstream ตั้งแต่ reset" [ref=f5e28]
    - paragraph [ref=f5e29]: "เวลาเซิร์ฟเวอร์ (UTC): 2026-12-16 17:43:57Z · รีเฟรชทุก 3 วินาที"
  - contentinfo [ref=f5e30]: hw-21a-49ym0p · mock · c101ca6 · 2026-12-16T17:43:57.129Z
  - alert [ref=f5e31]
```

# Test source

```ts
  1  | /** §4.5 G6 · เพดาน 429 · telemetry */
  2  | import { test, expect } from '@playwright/test';
  3  | import { API, API_SUBMIT, BASE, FILL, LOGIN, PAUSE, RESET, RESUME, ROW, SUBMIT, telemetry } from '../helpers';
  4  | import { OKF, seq } from '../files';
  5  | 
  6  | test('TC-G6-1 P_q + n = 199 / 200 รับ · 201 → 429 Retry-After: 60 · ด่วนยังรับ (V11)', async ({ page, request }) => {
  7  |   await RESET(request);
  8  |   await PAUSE(request);
  9  |   const { s1, s2 } = await FILL(180); // 6 × 30 alternating staff1/staff2, every batch 201
  10 |   const r199 = await API_SUBMIT(s1, seq(`${OKF}g`, 181, 199, 3));
  11 |   const r200 = await API_SUBMIT(s2, [`${OKF}g200.jpg`]);
  12 |   expect.soft([r199.status, r200.status], '199 · 200').toEqual([201, 201]);
  13 |   await LOGIN(page, 'staff1');
  14 |   const r201 = await SUBMIT(page, [`${OKF}g201.jpg`]);
  15 |   expect.soft(r201.status, '201 → 429').toBe(429);
  16 |   expect.soft(r201.retryAfter, 'Retry-After').toBe('60');
  17 |   await page.goto(`${BASE}/results`);
  18 |   expect.soft(await ROW(page, `${OKF}g201.jpg`).count(), 'no g201 row').toBe(0);
  19 |   const ru = await SUBMIT(page, seq(`${OKF}gu`, 1, 5, 1), true);
  20 |   expect.soft(ru.status, 'urgent 5 while full').toBe(201);
  21 |   const t = await telemetry(page);
> 22 |   expect.soft(t.pending, 'telemetry-pending').toBe(200);
     |                                               ^ Error: telemetry-pending
  23 | });
  24 | 
  25 | test('TC-G6-2 สูตร Retry-After ที่ 208 / 209 และการปฏิเสธไม่เพิ่มคิว', async ({ page, request }) => {
  26 |   await RESET(request);
  27 |   await PAUSE(request);
  28 |   const { s1 } = await FILL(200);
  29 |   const a = await API_SUBMIT(s1, seq(`${OKF}h`, 1, 8, 2));
  30 |   const b = await API_SUBMIT(s1, seq(`${OKF}h`, 11, 19, 2));
  31 |   expect.soft([a.status, a.retryAfter, a.body?.retry_after], '208').toEqual([429, '60', 60]);
  32 |   expect.soft([b.status, b.retryAfter, b.body?.retry_after], '209').toEqual([429, '120', 120]);
  33 |   const t = await telemetry(page);
  34 |   expect.soft(t.pending, 'telemetry-pending').toBe(200);
  35 | });
  36 | 
  37 | test('TC-G6-3 2 ไซต์ส่งพร้อมกันตอนคิวใกล้เต็ม (advisory lock)', async ({ page, request }) => {
  38 |   await RESET(request);
  39 |   await PAUSE(request);
  40 |   const { s1, s2 } = await FILL(180);
  41 |   const [x, y] = await Promise.all([API_SUBMIT(s1, seq(`${OKF}x`, 1, 20, 2)), API_SUBMIT(s2, seq(`${OKF}y`, 1, 20, 2))]);
  42 |   test.info().annotations.push({ type: 'concurrent', description: `staff1 ${x.status} RA=${x.retryAfter} · staff2 ${y.status} RA=${y.retryAfter}` });
  43 |   expect.soft([x.status, y.status].sort(), 'one 201 + one 429').toEqual([201, 429]);
  44 |   expect.soft([x, y].find((r) => r.status === 429)?.retryAfter, 'Retry-After').toBe('180');
  45 |   const t = await telemetry(page);
  46 |   expect.soft(t.pending, 'telemetry-pending').toBe(200);
  47 | });
  48 | 
  49 | test('TC-TEL-1 telemetry-pending นับเฉพาะปกติ · upstream-row', async ({ page, request }) => {
  50 |   await RESET(request);
  51 |   await PAUSE(request);
  52 |   const s1 = await API('staff1');
  53 |   expect((await API_SUBMIT(s1, seq(`${OKF}t`, 1, 7, 1))).status).toBe(201);
  54 |   expect((await API_SUBMIT(s1, seq(`${OKF}tu`, 1, 3, 1), true)).status).toBe(201);
  55 |   const before = await telemetry(page);
  56 |   expect.soft(before.pending, 'pending before RESUME').toBe(7);
  57 |   await RESUME(request);
  58 |   let t = before;
  59 |   for (const end = Date.now() + 60_000; Date.now() < end; ) {
  60 |     await page.waitForTimeout(1000);
  61 |     t = await telemetry(page);
  62 |     if (t.ups.reduce((s, u) => s + u.count, 0) >= 10 && t.pending === 0) break;
  63 |   }
  64 |   test.info().annotations.push({ type: 'telemetry', description: JSON.stringify(t) });
  65 |   expect.soft(t.pending, 'pending after').toBe(0);
  66 |   for (const u of t.ups) expect.soft(u.upstream && u.state && Number.isFinite(u.count), `attrs ${JSON.stringify(u)}`).toBeTruthy();
  67 |   expect.soft(t.ups.reduce((s, u) => s + u.count, 0), 'sum data-count').toBe(10);
  68 |   expect.soft(t.ups.map((u) => u.state), 'all up').toEqual(t.ups.map(() => 'up'));
  69 | });
  70 | 
```