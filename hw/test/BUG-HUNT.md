# BUG-HUNT · ล่าบั๊ก `BUG_MODE=1` (D5) · แทร็ก A ข้อ 7 SiteGate

## ผล

**จับได้ 3 จาก 3 บั๊ก** (3 กติกา: R3 · R4 · G6) · `BUG_MODE=0` ไม่ผ่าน **0** ข้อ · หน้าเว็บ 5 หน้าไม่มีคำว่า "BUG"

| บั๊กที่จับได้ | Test Case ที่จับได้ | ผลที่คาด → ผลที่ได้ (`BUG_MODE=1`) |
|---|---|---|
| R3 ที่ NV ÷ P = 50% พอดี | **TC-R3-2** (`p4_nh0_nm0_nv2`) · TC-R3-4 (`p2_nh0_nm0_nv1`) · TC-MOCK-2 (`p6_nh0_nm1_nv3_a` — R3 ที่ 50% อีกจุด) | `data-status` `WARN` → `ALERT` |
| R4 ที่ P = 16 | **TC-R4-5** (`p16_nh0_nm0_nv0`) · TC-PRI-1 (`p16_nh1_nm0_nv0`) | `INVALID` → ตรวจตามปกติ (`OK` / `ALERT`) |
| G6 ที่ `P_q + n` = 201 | **TC-G6-1** | ชุดที่ทำให้ `P_q + n` = 201: HTTP `429` + `Retry-After` → รับ `201` |

## วิธีรัน (TC-BUG-1)

1. ระบบจาก `git clone` ของ repo ที่ commit `c101ca6` (build-stamp `hw-21a-49ym0p · mock · c101ca6 · …` · โค้ดหลังแก้ M-2 · M-3 · รอบเดิมที่ `0f1e931` ได้ผลรายข้อเหมือนกันทุกข้อ) · `.env` จาก `.env.example` · `docker compose up -d --build`
2. `RUN_BUGHUNT=1 npx playwright test --grep TC-BUG-1` (ใน `hw/test/e2e`) สคริปต์ทำดังนี้
   - ① ตั้ง `BUG_MODE=1` ใน `hw/app/.env` → `docker compose up -d web` → รอ `/api/health` = 200 → เปิด `/login` `/submit` `/results` `/report` `/telemetry` แล้วค้นคำว่า "BUG" (ไม่พบ)
   - ② รันชุดกติกา `--grep "TC-(R[1-4]|PRI|MOCK|G[3-6])-"`
   - ③ ตั้ง `BUG_MODE=0` (ใน `finally` เสมอ) → รันชุดเดียวกัน · ต้องไม่ผ่าน 0 ข้อ
3. ทั้งสองรอบรัน **29 ข้อชุดเดียวกัน** (TC-R1-1 … TC-R4-6 · TC-PRI-1 · TC-PRI-2 · TC-MOCK-1 · TC-MOCK-2 · TC-R3-4 · TC-G3-1 … TC-G6-3) · หลังรัน `.env` เป็น `BUG_MODE=0`

| รอบ | เริ่ม (UTC) | เวลา | รัน | ผ่าน | ไม่ผ่าน | ผลดิบ |
|---|---|---:|---:|---:|---:|---|
| ② `BUG_MODE=1` | 2026-12-16 17:41:10 | 177 วินาที | 29 | 23 | **6** (TC-R3-2 · TC-R4-5 · TC-PRI-1 · TC-R3-4 · TC-MOCK-2 · TC-G6-1) | `test/evidence/bughunt/bug_mode_1.json` · `bug_mode_1/` |
| ③ `BUG_MODE=0` | 2026-12-16 17:44:16 | 161 วินาที | 29 | 29 | **0** | `test/evidence/bughunt/bug_mode_0.json` · `bug_mode_0/` |

ข้อความที่ไม่ผ่าน (จาก `bug_mode_1.json`): TC-R3-2 `p4_nh0_nm0_nv2.jpg data-status` · TC-R3-4 `p2_nh0_nm0_nv1.jpg data-status` · TC-MOCK-2 `p6_nh0_nm1_nv3_a.jpg data-status` · TC-R4-5 `p16_nh0_nm0_nv0.jpg data-status` · TC-PRI-1 `p16_nh1_nm0_nv0.jpg data-status` · TC-G6-1 `201 → 429` · `Retry-After` · `no g201 row`

GIF: `evidence/gif/TC-BUG-1.gif` (ตารางผลรายข้อของรอบ ② และ ③ จากไฟล์ JSON ข้างบน · สร้างด้วย `test/e2e/bug-gif.mjs` เพราะวิดีโอของ TC-BUG-1 เองยาว 6 นาทีและส่วนใหญ่เป็นการรอ) · วิดีโอของแต่ละข้อไม่เก็บใน repo เพื่อลดขนาด (เก็บ `error-context.md` และ `trace.zip` ของข้อที่ไม่ผ่าน)

## เทียบกับ `BUGS-SECRET.md` (เปิดหลังรันเสร็จ)

| `BUGS-SECRET.md` | จับได้ | Test Case |
|---|---|---|
| BUG-01 · R3 · `NV × 100 < 50 × P` → `WARN` (ถูกคือ `≤`) | ✓ | TC-R3-2 · TC-R3-4 · TC-MOCK-2 (ทุกข้อคือ 50% พอดี) |
| BUG-02 · R4 · `P > 16` → `INVALID` (ถูกคือ `P > 15`) | ✓ | TC-R4-5 · TC-PRI-1 (เอกสารคาดไว้ว่า V6 อาจล้มเพิ่ม) |
| BUG-03 · G6 · รับเมื่อ `P_q + n ≤ 201` (ถูกคือ `≤ 200`) | ✓ | TC-G6-1 |

ข้อที่จับไม่ได้: **ไม่มี** · ข้อที่ไม่ผ่านแต่ไม่ใช่บั๊กในเอกสาร (false positive): **ไม่มี** — ทั้ง 6 ข้อที่ไม่ผ่านอธิบายได้ด้วย 3 บั๊กนี้ และทั้ง 6 ข้อผ่านเมื่อ `BUG_MODE=0`

## ความโปร่งใส: การล่าครั้งนี้ไม่ได้ "ตาบอด" เต็มที่

- ผู้สอบเป็นผู้เขียน `BUGS-SECRET.md` เองในระยะ A4 (เป็นงานที่โจทย์สั่ง) จึงรู้ว่าบั๊กอยู่ที่ R3 · R4 · G6 ก่อนเริ่ม D5
- agent ที่เขียนชุด Playwright (D4) ได้รับคำสั่งไม่ให้เปิด `BUGS-SECRET.md` · ไฟล์ทดสอบที่ชื่อมี `bug` · `web/lib/rules.ts` และไม่ได้เปิด (บันทึกใน `TEST-REPORT.md` §7) · ผลค้นพอร์ตใน `mock-ai/` แสดงคอมเมนต์ 1 บรรทัดเรื่อง `fail2` ซึ่งไม่เกี่ยวกับบั๊ก 3 ข้อนี้
- สิ่งที่ลดผลของข้อนี้: Test Case และผลที่คาดของทุกข้อในชุดกติกามาจาก `TEST-PLAN.md` ที่เขียนก่อนมีเว็บ (ระยะ D2) และผ่านครบเมื่อ `BUG_MODE=0` · ไม่ได้เพิ่มหรือปรับ Test Case หลังเปิด `BUGS-SECRET.md`
