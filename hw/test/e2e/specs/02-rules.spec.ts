/** §4.2 R1–R4 · G7 · รูปแบบจำลอง — every case is S-RULE(files): RESET → staff1 → SUBMIT → WAIT → read rows. */
import { test, expect } from '@playwright/test';
import { LOGIN, RESET, SUBMIT, WAIT } from '../helpers';

type Want = [file: string, status: string, cells?: [number, number, number, number]];
const CASES: Array<[id: string, title: string, want: Want[]]> = [
  ['TC-R1-1', 'R1 ต่ำกว่าเส้น NH = 0', [['p5_nh0_nm0_nv0_r1.jpg', 'OK', [5, 0, 0, 0]]]],
  ['TC-R1-2', 'R1 เท่ากับเส้น NH = 1', [['p5_nh1_nm0_nv0.jpg', 'ALERT', [5, 1, 0, 0]]]],
  ['TC-R1-3', 'R1 สูงกว่าเส้น NH = 2', [['p5_nh2_nm0_nv0.jpg', 'ALERT', [5, 2, 0, 0]]]],
  ['TC-R2-1', 'R2 NM = 0', [['p5_nh0_nm0_nv0_r2.jpg', 'OK', [5, 0, 0, 0]]]],
  ['TC-R2-2', 'R2 NM = 1', [['p5_nh0_nm1_nv0.jpg', 'WARN', [5, 0, 1, 0]]]],
  ['TC-R2-3', 'R2 NM = 2', [['p5_nh0_nm2_nv0.jpg', 'ALERT', [5, 0, 2, 0]]]],
  ['TC-R2-4', 'R2 NM = 3', [['p5_nh0_nm3_nv0.jpg', 'ALERT', [5, 0, 3, 0]]]],
  ['TC-R3-1', 'R3 P = 4 NV = 1', [['p4_nh0_nm0_nv1.jpg', 'WARN', [4, 0, 0, 1]]]],
  ['TC-R3-2', 'R3 P = 4 NV = 2', [['p4_nh0_nm0_nv2.jpg', 'WARN', [4, 0, 0, 2]]]],
  ['TC-R3-3', 'R3 P = 4 NV = 3', [['p4_nh0_nm0_nv3.jpg', 'ALERT', [4, 0, 0, 3]]]],
  ['TC-R4-1', 'R4 P = 0', [['p0_nh0_nm0_nv0.jpg', 'INVALID', [0, 0, 0, 0]]]],
  ['TC-R4-2', 'R4 P = 1', [['p1_nh0_nm0_nv0.jpg', 'OK', [1, 0, 0, 0]]]],
  ['TC-R4-3', 'R4 P = 2', [['p2_nh0_nm0_nv0.jpg', 'OK', [2, 0, 0, 0]]]],
  ['TC-R4-4', 'R4 P = 15', [['p15_nh0_nm0_nv0.jpg', 'OK', [15, 0, 0, 0]]]],
  ['TC-R4-5', 'R4 P = 16', [['p16_nh0_nm0_nv0.jpg', 'INVALID', [16, 0, 0, 0]]]],
  ['TC-R4-6', 'R4 P = 17', [['p17_nh0_nm0_nv0.jpg', 'INVALID', [17, 0, 0, 0]]]],
  ['TC-PRI-1', 'G7 R4 + R1 ชนกัน', [['p16_nh1_nm0_nv0.jpg', 'INVALID', [16, 1, 0, 0]]]],
  ['TC-MOCK-1', 'ชื่อไฟล์ไม่ตรงรูปแบบ → ค่าตั้งต้น', [['gate.jpg', 'OK', [3, 0, 0, 0]]]],
  ['TC-PRI-2', 'G7 ชนกัน 4 แบบในชุดเดียว', [
    ['p5_nh0_nm1_nv3.jpg', 'ALERT', [5, 0, 1, 3]],
    ['p0_nh0_nm0_nv1.jpg', 'INVALID', [0, 0, 0, 1]],
    ['p5_nh1_nm1_nv1.jpg', 'ALERT', [5, 1, 1, 1]],
    ['p15_nh0_nm1_nv0.jpg', 'WARN', [15, 0, 1, 0]],
  ]],
  ['TC-R3-4', 'R3 ที่ P เล็ก', [['p1_nh0_nm0_nv1.jpg', 'ALERT', [1, 0, 0, 1]], ['p2_nh0_nm0_nv1.jpg', 'WARN', [2, 0, 0, 1]]]],
  ['TC-MOCK-2', 'ชื่อมีข้อความต่อท้าย และค่าเกิน 999', [['p6_nh0_nm1_nv3_a.jpg', 'WARN', [6, 0, 1, 3]], ['p1000_nh0_nm0_nv0.jpg', 'OK', [3, 0, 0, 0]]]],
];

for (const [id, title, want] of CASES) {
  test(`${id} ${title}`, async ({ page, request }) => {
    const files = want.map((w) => w[0]);
    await RESET(request);
    await LOGIN(page, 'staff1');
    expect((await SUBMIT(page, files)).status, 'POST /api/submit').toBe(201);
    const rs = await WAIT(page, files);
    for (const [f, status, cells] of want) {
      const r = rs.filter((x) => x.item === f);
      expect(r.length, `${f} rows`).toBe(1);
      expect.soft(r[0].status, `${f} data-status`).toBe(status);
      expect.soft(r[0].original, `${f} data-original-status`).toBe(r[0].status);
      expect.soft(r[0].attempts, `${f} data-attempts`).toBe('1');
      if (cells) expect.soft([r[0].P, r[0].NH, r[0].NM, r[0].NV].map(Number), `${f} P NH NM NV`).toEqual(cells);
    }
    await page.getByTestId('result-row').first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
  });
}
