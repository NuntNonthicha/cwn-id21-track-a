# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: 02-rules.spec.ts >> TC-MOCK-2 ชื่อมีข้อความต่อท้าย และค่าเกิน 999
- Location: specs/02-rules.spec.ts:36:3

# Error details

```
Error: p6_nh0_nm1_nv3_a.jpg data-status

expect(received).toBe(expected) // Object.is equality

Expected: "WARN"
Received: "ALERT"
```

# Page snapshot

```yaml
- generic [active] [ref=f3e1]:
  - main [ref=f3e2]:
    - generic [ref=f3e3]:
      - heading "ผลการตรวจ" [level=1] [ref=f3e4]
      - generic [ref=f3e5]: staff1 · ไซต์ U1 · 2 รายการ
      - link "รีเฟรช" [ref=f3e6] [cursor=pointer]:
        - /url: ""
    - table [ref=f3e8]:
      - rowgroup [ref=f3e9]:
        - row [ref=f3e10]:
          - columnheader "ลำดับหยิบ" [ref=f3e11]
          - columnheader "ไฟล์" [ref=f3e12]
          - columnheader "ไซต์" [ref=f3e13]
          - columnheader "ด่วน" [ref=f3e14]
          - columnheader "สถานะ" [ref=f3e15]
          - columnheader "P" [ref=f3e16]
          - columnheader "NH" [ref=f3e17]
          - columnheader "NM" [ref=f3e18]
          - columnheader "NV" [ref=f3e19]
          - columnheader "ครั้งที่ส่ง" [ref=f3e20]
          - columnheader "Upstream" [ref=f3e21]
          - columnheader "Request ID" [ref=f3e22]
          - columnheader "เวลาส่ง" [ref=f3e23]
          - columnheader "ประวัติการแก้" [ref=f3e24]
      - rowgroup [ref=f3e25]:
        - row [ref=f3e26]:
          - cell "2" [ref=f3e27]
          - cell "p1000_nh0_nm0_nv0.jpg" [ref=f3e28]
          - cell "U1" [ref=f3e29]
          - cell [ref=f3e30]
          - cell "OK" [ref=f3e31]
          - cell "3" [ref=f3e32]
          - cell "0" [ref=f3e33]
          - cell "0" [ref=f3e34]
          - cell "0" [ref=f3e35]
          - cell "1" [ref=f3e36]
          - cell "172.19.0.2:8101" [ref=f3e37]
          - cell "01050687e732375ddfce757f529f75be" [ref=f3e38]
          - cell "2026-12-17 00:43:00" [ref=f3e39]
          - cell [ref=f3e40]
        - row [ref=f3e41]:
          - cell "1" [ref=f3e42]
          - cell "p6_nh0_nm1_nv3_a.jpg" [ref=f3e43]
          - cell "U1" [ref=f3e44]
          - cell [ref=f3e45]
          - cell "ALERT" [ref=f3e46]
          - cell "6" [ref=f3e47]
          - cell "0" [ref=f3e48]
          - cell "1" [ref=f3e49]
          - cell "3" [ref=f3e50]
          - cell "1" [ref=f3e51]
          - cell "172.19.0.2:8101" [ref=f3e52]
          - cell "4cf214460beb8d7dae929ed4165d951c" [ref=f3e53]
          - cell "2026-12-17 00:43:00" [ref=f3e54]
          - cell [ref=f3e55]
  - contentinfo [ref=f3e56]: hw-21a-49ym0p · mock · c101ca6 · 2026-12-16T17:43:01.681Z
  - alert [ref=f3e57]
```

# Test source

```ts
  1  | /** §4.2 R1–R4 · G7 · รูปแบบจำลอง — every case is S-RULE(files): RESET → staff1 → SUBMIT → WAIT → read rows. */
  2  | import { test, expect } from '@playwright/test';
  3  | import { LOGIN, RESET, SUBMIT, WAIT } from '../helpers';
  4  | 
  5  | type Want = [file: string, status: string, cells?: [number, number, number, number]];
  6  | const CASES: Array<[id: string, title: string, want: Want[]]> = [
  7  |   ['TC-R1-1', 'R1 ต่ำกว่าเส้น NH = 0', [['p5_nh0_nm0_nv0_r1.jpg', 'OK', [5, 0, 0, 0]]]],
  8  |   ['TC-R1-2', 'R1 เท่ากับเส้น NH = 1', [['p5_nh1_nm0_nv0.jpg', 'ALERT', [5, 1, 0, 0]]]],
  9  |   ['TC-R1-3', 'R1 สูงกว่าเส้น NH = 2', [['p5_nh2_nm0_nv0.jpg', 'ALERT', [5, 2, 0, 0]]]],
  10 |   ['TC-R2-1', 'R2 NM = 0', [['p5_nh0_nm0_nv0_r2.jpg', 'OK', [5, 0, 0, 0]]]],
  11 |   ['TC-R2-2', 'R2 NM = 1', [['p5_nh0_nm1_nv0.jpg', 'WARN', [5, 0, 1, 0]]]],
  12 |   ['TC-R2-3', 'R2 NM = 2', [['p5_nh0_nm2_nv0.jpg', 'ALERT', [5, 0, 2, 0]]]],
  13 |   ['TC-R2-4', 'R2 NM = 3', [['p5_nh0_nm3_nv0.jpg', 'ALERT', [5, 0, 3, 0]]]],
  14 |   ['TC-R3-1', 'R3 P = 4 NV = 1', [['p4_nh0_nm0_nv1.jpg', 'WARN', [4, 0, 0, 1]]]],
  15 |   ['TC-R3-2', 'R3 P = 4 NV = 2', [['p4_nh0_nm0_nv2.jpg', 'WARN', [4, 0, 0, 2]]]],
  16 |   ['TC-R3-3', 'R3 P = 4 NV = 3', [['p4_nh0_nm0_nv3.jpg', 'ALERT', [4, 0, 0, 3]]]],
  17 |   ['TC-R4-1', 'R4 P = 0', [['p0_nh0_nm0_nv0.jpg', 'INVALID', [0, 0, 0, 0]]]],
  18 |   ['TC-R4-2', 'R4 P = 1', [['p1_nh0_nm0_nv0.jpg', 'OK', [1, 0, 0, 0]]]],
  19 |   ['TC-R4-3', 'R4 P = 2', [['p2_nh0_nm0_nv0.jpg', 'OK', [2, 0, 0, 0]]]],
  20 |   ['TC-R4-4', 'R4 P = 15', [['p15_nh0_nm0_nv0.jpg', 'OK', [15, 0, 0, 0]]]],
  21 |   ['TC-R4-5', 'R4 P = 16', [['p16_nh0_nm0_nv0.jpg', 'INVALID', [16, 0, 0, 0]]]],
  22 |   ['TC-R4-6', 'R4 P = 17', [['p17_nh0_nm0_nv0.jpg', 'INVALID', [17, 0, 0, 0]]]],
  23 |   ['TC-PRI-1', 'G7 R4 + R1 ชนกัน', [['p16_nh1_nm0_nv0.jpg', 'INVALID', [16, 1, 0, 0]]]],
  24 |   ['TC-MOCK-1', 'ชื่อไฟล์ไม่ตรงรูปแบบ → ค่าตั้งต้น', [['gate.jpg', 'OK', [3, 0, 0, 0]]]],
  25 |   ['TC-PRI-2', 'G7 ชนกัน 4 แบบในชุดเดียว', [
  26 |     ['p5_nh0_nm1_nv3.jpg', 'ALERT', [5, 0, 1, 3]],
  27 |     ['p0_nh0_nm0_nv1.jpg', 'INVALID', [0, 0, 0, 1]],
  28 |     ['p5_nh1_nm1_nv1.jpg', 'ALERT', [5, 1, 1, 1]],
  29 |     ['p15_nh0_nm1_nv0.jpg', 'WARN', [15, 0, 1, 0]],
  30 |   ]],
  31 |   ['TC-R3-4', 'R3 ที่ P เล็ก', [['p1_nh0_nm0_nv1.jpg', 'ALERT', [1, 0, 0, 1]], ['p2_nh0_nm0_nv1.jpg', 'WARN', [2, 0, 0, 1]]]],
  32 |   ['TC-MOCK-2', 'ชื่อมีข้อความต่อท้าย และค่าเกิน 999', [['p6_nh0_nm1_nv3_a.jpg', 'WARN', [6, 0, 1, 3]], ['p1000_nh0_nm0_nv0.jpg', 'OK', [3, 0, 0, 0]]]],
  33 | ];
  34 | 
  35 | for (const [id, title, want] of CASES) {
  36 |   test(`${id} ${title}`, async ({ page, request }) => {
  37 |     const files = want.map((w) => w[0]);
  38 |     await RESET(request);
  39 |     await LOGIN(page, 'staff1');
  40 |     expect((await SUBMIT(page, files)).status, 'POST /api/submit').toBe(201);
  41 |     const rs = await WAIT(page, files);
  42 |     for (const [f, status, cells] of want) {
  43 |       const r = rs.filter((x) => x.item === f);
  44 |       expect(r.length, `${f} rows`).toBe(1);
> 45 |       expect.soft(r[0].status, `${f} data-status`).toBe(status);
     |                                                    ^ Error: p6_nh0_nm1_nv3_a.jpg data-status
  46 |       expect.soft(r[0].original, `${f} data-original-status`).toBe(r[0].status);
  47 |       expect.soft(r[0].attempts, `${f} data-attempts`).toBe('1');
  48 |       if (cells) expect.soft([r[0].P, r[0].NH, r[0].NM, r[0].NV].map(Number), `${f} P NH NM NV`).toEqual(cells);
  49 |     }
  50 |     await page.getByTestId('result-row').first().scrollIntoViewIfNeeded();
  51 |     await page.waitForTimeout(800);
  52 |   });
  53 | }
  54 | 
```