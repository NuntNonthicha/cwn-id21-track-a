# DELIVERY · รายงานส่งมอบ · โจทย์ 7 · SiteGate (แทร็ก A)

> **สถานะเอกสาร: ฉบับร่าง (DRAFT) · 2026-12-16** — เขียนหลังจบระยะ D (D1–D5) · ระยะ M (เทรน) และ C (Serving บน GPU เช่า) ยังไม่ได้ทำ · ต้องเขียนให้จบหลังระยะ M · C · E โดยแทนทุกช่อง `รอระยะ M/C` ด้วยค่าจริงจากไฟล์ผล  
> **ค่าประจำข้อ:** เลขผู้สอบ `21` · ป้ายเครื่อง `hw-21a-49ym0p`  
> **อ้างอิง:** [USER-STORIES.md](docs/USER-STORIES.md) · [REQUIREMENTS.md](docs/REQUIREMENTS.md) · [TEST-PLAN.md](test/TEST-PLAN.md) · [TEST-REPORT.md](test/TEST-REPORT.md) · [BUG-HUNT.md](test/BUG-HUNT.md) · [EXPLORATION.md](test/EXPLORATION.md) · `README.md` โจทย์กลาง (ขั้น E3 · การวัด Serving) · `problems/07_sitegate.md` หัวข้อ 7–8

ตัวเลขทุกตัวในเอกสารนี้มาจากไฟล์ที่อ้างในวงเล็บ ไม่มีตัวเลขที่ประมาณเอง

---

## 1. สรุปผู้บริหาร

- **เว็บ (โหมดจำลอง `AI_MODE=mock`) ผ่านการทดสอบที่รันได้ครบ:** รอบตัดสิน `m3r1` · `m3r2` (หลังแก้ M-3) ผ่าน 54 · ไม่ผ่าน 0 · ยังไม่รัน 3 จาก 57 ข้อ · รวมผลระยะ D5 (TC-BUG-1) เป็น **ผ่าน 55/57 = 96.5%** · Test Case P1 ผ่าน 40/40 · Test Case ขั้นต่ำของโจทย์ผ่าน 18/18 · flaky 0 (TEST-REPORT §3)
- **ล่าบั๊ก `BUG_MODE=1` จับได้ 3 จาก 3** (R3 · R4 · G6) · `BUG_MODE=0` ไม่ผ่าน 0 จาก 29 ข้อ (BUG-HUNT.md)
- **สำรวจ D1:** 89 แถว · ไม่ตรงเอกสาร 4 (M-1 ถึง M-4) · ข้อสังเกต 17 (EXPLORATION.md) · แก้แล้ว 2 (M-2 · M-3) · ยังเปิด 2 (M-1 · M-4) และข้อสังเกตทั้ง 17 ข้อ
- **User Story ระดับ Must:** 19 เรื่อง · ตารางข้อ 2 มี 19 แถว · ผ่าน 15 · ไม่ผ่าน 0 · ยังไม่รัน (รอ M/C) 4
- **ส่วนโมเดลและ Serving ยังไม่มีผล:** ไม่มีไฟล์ใน `results/train/` และ `results/serving/` (TEST-REPORT §2 แถว TC-TRAIN-1 · TC-SERVE-1) · เกณฑ์ที่ขึ้นกับระยะ M/C ทั้งหมดยังตัดสินไม่ได้ (ข้อ 5)
- **ข้อสรุป:** ส่วนเว็บผ่าน Exit Criteria ของระยะ D ที่วัดได้แล้ว · **ยังตัดสินไม่ได้ว่าส่งมอบได้ทั้งระบบ** จนกว่าระยะ M/C จะวัดเกณฑ์ที่ค้าง (ข้อ 5)

---

## 2. ตาราง User Story → Requirement → Test Case → ผล

**วิธีสร้าง (ด้วยสคริปต์ ไม่ได้พิมพ์เอง):** User Story → Requirement ตามตาราง REQUIREMENTS §4 · Requirement → Test Case ทุกข้อที่คอลัมน์/บรรทัด "อ้างอิง" ใน TEST-PLAN §4 มีรหัส Requirement นั้น · ผลของแต่ละ Test Case จาก TEST-REPORT §2 คอลัมน์ `m3r1` / `m3r2` (TC-BUG-1 ใช้ผลระยะ D5)

**กติกาตัดสินผลของ 1 เรื่อง:** มี Test Case ไม่ผ่าน ≥ 1 → **ไม่ผ่าน** · ไม่มีข้อไม่ผ่าน แต่มี Test Case ยังไม่รัน หรือมี Requirement ที่ไม่มี Test Case ใดอ้าง → **ยังไม่รัน (รอ M/C)** · ทุก Test Case ผ่าน → **ผ่าน** · ในคอลัมน์ Test Case ข้อที่ไม่มีวงเล็บคือ "ผ่าน" ทั้ง `m3r1` และ `m3r2`

### 2.1 เรื่องระดับ Must (19 แถว = Must ใน USER-STORIES 19 เรื่อง)

| User Story | Requirement (REQUIREMENTS §4) | Test Case ที่อ้าง Requirement นั้น (TEST-PLAN) · ผลจาก TEST-REPORT §2 | Requirement ที่ไม่มี TC | นับ | ผล |
|---|---|---|---|---|---|
| US-01 | FR-01, FR-10, G12, NFR-05, NFR-08 | TC-AUTH-1 · TC-AUTH-2 · TC-TAPI-1 · TC-G8-2 · TC-RES-1 · TC-G12-1 · TC-G12-2 · TC-G12-3 · TC-SEC-1 | — | ผ่าน 9/9 TC | **ผ่าน** |
| US-02 | FR-02, FR-03, G1, NFR-04, NFR-06 | TC-SYS-1 · TC-G1-1 · TC-G1-2 · TC-G2-1 · TC-G2-2 · TC-G3-1 · TC-G4-1 · TC-G5-2 · TC-G6-1 · TC-G6-2 · TC-G6-3 · TC-RES-2 · TC-G12-3 · TC-LB-1 | — | ผ่าน 14/14 TC | **ผ่าน** |
| US-03 | FR-02, G2, NFR-06 | TC-G1-1 · TC-G1-2 · TC-G2-1 · TC-G2-2 · TC-G3-1 · TC-G5-2 · TC-G6-1 · TC-G6-2 · TC-G6-3 · TC-G12-3 · TC-LB-1 | — | ผ่าน 11/11 TC | **ผ่าน** |
| US-04 | FR-02, FR-03, G3, NFR-06 | TC-G1-1 · TC-G1-2 · TC-G2-1 · TC-G2-2 · TC-G3-1 · TC-G4-1 · TC-G5-2 · TC-G6-1 · TC-G6-2 · TC-G6-3 · TC-RES-2 · TC-G12-3 · TC-LB-1 | — | ผ่าน 13/13 TC | **ผ่าน** |
| US-05 | FR-03, FR-04, G4, NFR-06 | TC-G1-2 · TC-G3-1 · TC-G4-1 · TC-G4-2 · TC-G5-1 · TC-G5-2 · TC-G6-3 · TC-RES-2 · TC-LB-1 · TC-SEC-1 | — | ผ่าน 10/10 TC | **ผ่าน** |
| US-06 | FR-02, FR-03, FR-09, G6, NFR-06 | TC-G1-1 · TC-G1-2 · TC-G2-1 · TC-G2-2 · TC-G3-1 · TC-G4-1 · TC-G5-2 · TC-G6-1 · TC-G6-2 · TC-G6-3 · TC-TEL-1 · TC-RES-2 · TC-G12-3 · TC-LB-1 · TC-FO-1 | — | ผ่าน 15/15 TC | **ผ่าน** |
| US-07 | FR-04, G5, NFR-03 | TC-G4-1 · TC-G4-2 · TC-G5-1 · TC-G5-2 · TC-RES-2 · TC-FO-1 · TC-SEC-1 · TC-SERVE-1 (ยังไม่รัน) | — | ผ่าน 7/8 TC | **ยังไม่รัน (รอ M/C)** |
| US-08 | FR-05, FR-06, R1, G7, NFR-02, NFR-08 | TC-R1-1 · TC-R1-2 · TC-R1-3 · TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-R2-4 · TC-R3-1 · TC-R3-2 · TC-R3-3 · TC-R4-1 · TC-R4-2 · TC-R4-3 · TC-R4-4 · TC-R4-5 · TC-R4-6 · TC-PRI-1 · TC-MOCK-1 · TC-PRI-2 · TC-R3-4 · TC-MOCK-2 · TC-RES-1 · TC-RES-2 · TC-G12-1 · TC-SERVE-1 (ยังไม่รัน) | — | ผ่าน 24/25 TC | **ยังไม่รัน (รอ M/C)** |
| US-09 | FR-05, FR-06, R2, G7, NFR-08 | TC-R1-1 · TC-R1-2 · TC-R1-3 · TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-R2-4 · TC-R3-1 · TC-R3-2 · TC-R3-3 · TC-R4-1 · TC-R4-2 · TC-R4-3 · TC-R4-4 · TC-R4-5 · TC-R4-6 · TC-PRI-1 · TC-MOCK-1 · TC-PRI-2 · TC-R3-4 · TC-MOCK-2 · TC-RES-1 · TC-RES-2 · TC-G12-1 | — | ผ่าน 24/24 TC | **ผ่าน** |
| US-10 | FR-05, FR-06, R3, G7, NFR-08 | TC-R1-1 · TC-R1-2 · TC-R1-3 · TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-R2-4 · TC-R3-1 · TC-R3-2 · TC-R3-3 · TC-R4-1 · TC-R4-2 · TC-R4-3 · TC-R4-4 · TC-R4-5 · TC-R4-6 · TC-PRI-1 · TC-MOCK-1 · TC-PRI-2 · TC-R3-4 · TC-MOCK-2 · TC-RES-1 · TC-RES-2 · TC-G12-1 | — | ผ่าน 24/24 TC | **ผ่าน** |
| US-11 | FR-05, R4, G7, NFR-08 | TC-R1-1 · TC-R1-2 · TC-R1-3 · TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-R2-4 · TC-R3-1 · TC-R3-2 · TC-R3-3 · TC-R4-1 · TC-R4-2 · TC-R4-3 · TC-R4-4 · TC-R4-5 · TC-R4-6 · TC-PRI-1 · TC-MOCK-1 · TC-PRI-2 · TC-R3-4 · TC-RES-1 | — | ผ่าน 21/21 TC | **ผ่าน** |
| US-12 | FR-06, FR-10, G12, NFR-05, NFR-08 | TC-AUTH-1 · TC-AUTH-2 · TC-TAPI-1 · TC-R1-1 · TC-MOCK-2 · TC-G8-2 · TC-RES-1 · TC-RES-2 · TC-G12-1 · TC-G12-2 · TC-G12-3 · TC-SEC-1 | — | ผ่าน 12/12 TC | **ผ่าน** |
| US-13 | FR-06, FR-10, G12, NFR-08 | TC-AUTH-1 · TC-AUTH-2 · TC-R1-1 · TC-MOCK-2 · TC-G8-2 · TC-RES-1 · TC-RES-2 · TC-G12-1 · TC-G12-2 · TC-G12-3 | — | ผ่าน 10/10 TC | **ผ่าน** |
| US-14 | FR-07, FR-10, G8, G12, NFR-05, NFR-06 | TC-AUTH-1 · TC-AUTH-2 · TC-TAPI-1 · TC-G5-2 · TC-G6-3 · TC-G8-1 · TC-G8-2 · TC-G9-3 · TC-G12-1 · TC-G12-2 · TC-G12-3 · TC-LB-1 · TC-SEC-1 | — | ผ่าน 13/13 TC | **ผ่าน** |
| US-15 | FR-08, G9, G12, NFR-08 | TC-AUTH-1 · TC-G8-2 · TC-RES-1 · TC-G9-1 · TC-G9-2 · TC-G9-3 · TC-G10-1 · TC-G11-1 · TC-RPT-1 · TC-G12-1 · TC-G12-2 · TC-G12-3 | — | ผ่าน 12/12 TC | **ผ่าน** |
| US-16 | FR-08, G10, NFR-08 | TC-RES-1 · TC-G9-1 · TC-G9-2 · TC-G9-3 · TC-G10-1 · TC-G11-1 · TC-RPT-1 | — | ผ่าน 7/7 TC | **ผ่าน** |
| US-17 | FR-08, G11, NFR-08 | TC-RES-1 · TC-G9-1 · TC-G9-2 · TC-G9-3 · TC-G10-1 · TC-G11-1 · TC-RPT-1 | — | ผ่าน 7/7 TC | **ผ่าน** |
| US-18 | FR-09, FR-10, G6, G12, NFR-03, NFR-05 | TC-AUTH-1 · TC-AUTH-2 · TC-TAPI-1 · TC-G6-1 · TC-G6-2 · TC-G6-3 · TC-TEL-1 · TC-G8-2 · TC-G12-1 · TC-G12-2 · TC-G12-3 · TC-LB-1 · TC-FO-1 · TC-SEC-1 · TC-SERVE-1 (ยังไม่รัน) | — | ผ่าน 14/15 TC | **ยังไม่รัน (รอ M/C)** |
| US-19 | FR-04, FR-12, FR-15, G5, NFR-03, NFR-05 | TC-AUTH-2 · TC-TAPI-1 · TC-MOCK-1 · TC-MOCK-2 · TC-G4-1 · TC-G4-2 · TC-G5-1 · TC-G5-2 · TC-RES-2 · TC-LB-1 · TC-FO-1 · TC-SEC-1 · TC-SERVE-1 (ยังไม่รัน) | — | ผ่าน 12/13 TC | **ยังไม่รัน (รอ M/C)** |

เหตุที่ 4 เรื่องยังเป็น "ยังไม่รัน (รอ M/C)":
- **US-07 · US-18 · US-19** — Requirement NFR-03 (Failover) และ FR-15 (Serving 2 GPU) มี TC-SERVE-1 อ้างอยู่ด้วย ซึ่งยังไม่รัน (รอไฟล์ `results/serving/*`) · ส่วนโหมดจำลองของ Failover (TC-FO-1) ผ่านแล้ว
- **US-08** — NFR-02 (`f1_no_hardhat`) ตรวจด้วย TC-SERVE-1 (ค่าบน validation · ค่าบนชุดวัดผลลับคิดโดย `hw_checker` ตาม TEST-PLAN §1) ซึ่งรอไฟล์ผลของระยะ M/C

### 2.2 เรื่องระดับ Should และ Could

| User Story | ระดับ | Requirement (REQUIREMENTS §4) | Test Case · ผล | Requirement ที่ไม่มี TC | นับ | ผล |
|---|---|---|---|---|---|---|
| US-20 | Should | FR-15, NFR-01 | TC-LB-1 · TC-FO-1 · TC-SEC-1 · TC-SERVE-1 (ยังไม่รัน) | — | ผ่าน 3/4 TC | **ยังไม่รัน (รอ M/C)** |
| US-21 | Should | FR-14, FR-15, R1, NFR-02, NFR-07 | TC-R1-1 · TC-R1-2 · TC-R1-3 · TC-PRI-1 · TC-PRI-2 · TC-LB-1 · TC-FO-1 · TC-SEC-1 · TC-TRAIN-1 (ยังไม่รัน) · TC-SERVE-1 (ยังไม่รัน) | — | ผ่าน 8/10 TC | **ยังไม่รัน (รอ M/C)** |
| US-22 | Could | FR-06, R1, R2, R3, R4, NFR-08 | TC-R1-1 · TC-R1-2 · TC-R1-3 · TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-R2-4 · TC-R3-1 · TC-R3-2 · TC-R3-3 · TC-R4-1 · TC-R4-2 · TC-R4-3 · TC-R4-4 · TC-R4-5 · TC-R4-6 · TC-PRI-1 · TC-MOCK-1 · TC-PRI-2 · TC-R3-4 · TC-MOCK-2 · TC-RES-1 · TC-RES-2 · TC-G12-1 | — | ผ่าน 24/24 TC | **ผ่าน** |

### 2.3 Requirement → Test Case → ผล (ตารางประกอบ)

| Requirement | Test Case · ผล | ผล |
|---|---|---|
| FR-01 | TC-AUTH-1 · TC-AUTH-2 | ผ่าน |
| FR-02 | TC-G1-1 · TC-G1-2 · TC-G2-1 · TC-G2-2 · TC-G3-1 · TC-G6-1 · TC-G6-2 · TC-G6-3 · TC-G12-3 | ผ่าน |
| FR-03 | TC-G1-2 · TC-G3-1 · TC-G4-1 · TC-RES-2 | ผ่าน |
| FR-04 | TC-G4-1 · TC-G4-2 · TC-G5-1 · TC-G5-2 · TC-RES-2 · TC-SEC-1 | ผ่าน |
| FR-05 | TC-R1-1 · TC-R1-2 · TC-R1-3 · TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-R2-4 · TC-R3-1 · TC-R3-2 · TC-R3-3 · TC-R4-1 · TC-R4-2 · TC-R4-3 · TC-R4-4 · TC-R4-5 · TC-R4-6 · TC-PRI-1 · TC-MOCK-1 · TC-PRI-2 · TC-R3-4 | ผ่าน |
| FR-06 | TC-R1-1 · TC-MOCK-2 · TC-RES-1 · TC-RES-2 · TC-G12-1 | ผ่าน |
| FR-07 | TC-G8-1 · TC-G8-2 · TC-G9-3 · TC-G12-3 | ผ่าน |
| FR-08 | TC-G9-1 · TC-G9-2 · TC-G9-3 · TC-G10-1 · TC-G11-1 · TC-RPT-1 | ผ่าน |
| FR-09 | TC-G6-1 · TC-TEL-1 · TC-LB-1 · TC-FO-1 | ผ่าน |
| FR-10 | TC-AUTH-2 · TC-G8-2 · TC-G12-1 · TC-G12-2 · TC-G12-3 | ผ่าน |
| FR-11 | TC-AUTH-1 · TC-SYS-1 | ผ่าน |
| FR-12 | TC-TAPI-1 · TC-MOCK-1 · TC-MOCK-2 · TC-G5-1 · TC-LB-1 · TC-FO-1 | ผ่าน |
| FR-13 | TC-BUG-1 (ผ่าน (D5)) | ผ่าน |
| FR-14 | TC-TRAIN-1 (ยังไม่รัน) | ยังไม่รัน (รอ M/C) |
| FR-15 | TC-LB-1 · TC-FO-1 · TC-SEC-1 · TC-SERVE-1 (ยังไม่รัน) | ยังไม่รัน (รอ M/C) |
| G1 | TC-G1-1 · TC-G1-2 | ผ่าน |
| G2 | TC-G2-1 · TC-G2-2 | ผ่าน |
| G3 | TC-G3-1 · TC-G6-1 | ผ่าน |
| G4 | TC-G4-1 · TC-G4-2 | ผ่าน |
| G5 | TC-G5-1 · TC-G5-2 · TC-FO-1 | ผ่าน |
| G6 | TC-G6-1 · TC-G6-2 · TC-G6-3 · TC-TEL-1 | ผ่าน |
| G7 | TC-PRI-1 · TC-PRI-2 | ผ่าน |
| G8 | TC-G8-1 · TC-G8-2 · TC-G9-3 · TC-G12-3 | ผ่าน |
| G9 | TC-G9-1 · TC-G9-2 · TC-G9-3 · TC-G10-1 · TC-RPT-1 | ผ่าน |
| G10 | TC-G9-1 · TC-G9-2 · TC-G9-3 · TC-G10-1 | ผ่าน |
| G11 | TC-G11-1 · TC-RPT-1 | ผ่าน |
| G12 | TC-AUTH-1 · TC-G8-2 · TC-G12-1 · TC-G12-2 · TC-G12-3 | ผ่าน |
| R1 | TC-R1-1 · TC-R1-2 · TC-R1-3 · TC-PRI-1 · TC-PRI-2 | ผ่าน |
| R2 | TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-R2-4 · TC-PRI-2 · TC-MOCK-2 | ผ่าน |
| R3 | TC-R3-1 · TC-R3-2 · TC-R3-3 · TC-PRI-2 · TC-R3-4 · TC-MOCK-2 | ผ่าน |
| R4 | TC-R4-1 · TC-R4-2 · TC-R4-3 · TC-R4-4 · TC-R4-5 · TC-R4-6 · TC-PRI-1 · TC-MOCK-1 · TC-PRI-2 | ผ่าน |
| NFR-01 | TC-SERVE-1 (ยังไม่รัน) | ยังไม่รัน (รอ M/C) |
| NFR-02 | TC-SERVE-1 (ยังไม่รัน) | ยังไม่รัน (รอ M/C) |
| NFR-03 | TC-FO-1 · TC-SERVE-1 (ยังไม่รัน) | ยังไม่รัน (รอ M/C) |
| NFR-04 | TC-SYS-1 · TC-G1-2 · TC-LB-1 | ผ่าน |
| NFR-05 | TC-AUTH-2 · TC-TAPI-1 · TC-SEC-1 | ผ่าน |
| NFR-06 | TC-G5-2 · TC-G6-3 · TC-LB-1 | ผ่าน |
| NFR-07 | TC-TRAIN-1 (ยังไม่รัน) | ยังไม่รัน (รอ M/C) |
| NFR-08 | TC-RES-1 | ผ่าน |

---

## 3. ผล Serving และคุณภาพโมเดล

**ยังไม่มีผล** — ระยะ M และ C ต้องเช่าเครื่อง GPU และยังไม่ได้ทำ · ทุกค่าในตารางนี้เป็น `รอระยะ M/C` · protocol ตาม README "การวัด Serving" และ "การวัดคุณภาพบนชุดวัดผลลับ" · เกณฑ์ตาม REQUIREMENTS §3 และ `problems/07_sitegate.md` หัวข้อ 7–8

### 3.1 คุณภาพโมเดล (ขั้น M3 · C2)

| ตัวชี้วัด | เกณฑ์ | ที่มาเกณฑ์ | ไฟล์ผล | ค่าที่วัดได้ |
|---|---|---|---|---|
| `f1_no_hardhat` ของโมเดลที่เทรน บนชุดวัดผลลับ 82 ภาพ | ≥ 0.800 | NFR-02 · โจทย์หัวข้อ 7 | `results/quality/predictions.jsonl` (คิดโดย `hw_checker`) | รอระยะ M/C |
| `f1_no_hardhat` โมเดลที่เทรน − Baseline (checkpoint จบ epoch 3) | ≥ 0.050 | NFR-02 | `results/quality/baseline_predictions.jsonl` · `predictions.jsonl` | รอระยะ M/C |
| ค่าเดียวกันบน validation ของตัวเอง (114 ภาพ) | รายงานคู่กับชุดลับ | README ขั้น M3 · M4 | `results/train/COMPARE.md` · `val_predictions.jsonl` | รอระยะ M/C |
| เวลาเทรน · จำนวน epoch | ช่วง `train` ≤ 60 นาที · ≥ 10 epoch | NFR-07 | `results/train/model-card.json` · `train-log.csv` | รอระยะ M/C |

### 3.2 ความจุ 3 แบบ (ขั้น C3)

ยิงด้วย `loadgen` บนเครื่องเช่าไปที่ `http://127.0.0.1:8080` · closed-loop think time 0 วินาที · N = 1, 2, 4, 8, 16, 32, 48, 64, 96, 128, 192, 256 · warm-up 10 วินาที + วัด 60 วินาทีต่อขั้น · หยุดเมื่อไม่ผ่าน SLO 2 ขั้นติดกัน · **SLO ของ 1 ขั้น: p95 `latency_ms` ≤ 500 ms และ error rate < 1%** (NFR-01 · README การวัด Serving)

| แบบ | การตั้งค่า | ความจุ (N สูงสุดที่ผ่าน SLO) | p95 `latency_ms` ที่ขั้นความจุ | throughput (คำขอ/วินาที) | error rate |
|---|---|---|---|---|---|
| `c1` | 1 process บน GPU 0 · `MAX_BATCH=1` | รอระยะ M/C | รอระยะ M/C | รอระยะ M/C | รอระยะ M/C |
| `c2` | 1 process บน GPU 0 · Micro-batching | รอระยะ M/C | รอระยะ M/C | รอระยะ M/C | รอระยะ M/C |
| `c3` | หลาย process ทั้ง 2 GPU (พอร์ต `8101–8104` · `8201–8204`) หลัง NGINX `least_conn` | รอระยะ M/C | รอระยะ M/C | รอระยะ M/C | รอระยะ M/C |

ไฟล์ผล: `results/serving/loadgen_raw.jsonl` · `summary.json` · `nginx_access.log` · `nginx_error.log` · `nginx.conf` · `nginx_c1.conf` · `nginx_c2.conf` · `SERVING.md`

### 3.3 Failover (ขั้น C4)

| เรื่อง | เกณฑ์ | ค่าที่วัดได้ |
|---|---|---|
| ผู้ใช้ `N_f` = max(1, ⌊ความจุ `c3` × 0.5⌋) · ยิง 90 วินาที · หยุด process กลุ่ม GPU 1 (พอร์ต `82xx`) ที่วินาทีที่ 30 (±2) | — | รอระยะ M/C |
| error ช่วง [0, 30) · [30, 40) | บันทึกตามจริง | รอระยะ M/C |
| error ช่วง [40, 90) | = 0 (NFR-03) | รอระยะ M/C |
| `nginx_error.log` มีบรรทัดเชื่อมต่อ upstream กลุ่ม GPU 1 ไม่ได้ภายใน 10 วินาทีหลังหยุด · หน่วยความจำ GPU 1 ใน `heartbeat.jsonl` ลดลงภายใน 15 วินาที | README Failover | รอระยะ M/C |

ไฟล์ผล: `results/serving/failover_timeline.json` · `evidence/gif/gpu-failover.gif` · ผลโหมดจำลองของ Failover (TC-FO-1: 20/20 OK · ERROR 0) อยู่ใน TEST-REPORT §2 และไม่ใช้แทนผลบน GPU

---

## 4. สิ่งที่ยังไม่ผ่าน

### 4.1 Test Case ที่ยังไม่รัน (TEST-REPORT §2 · §3)

| Test Case | เหตุ | Requirement ที่ค้าง |
|---|---|---|
| TC-TRAIN-1 | ไม่มี `hw/results/train/*` — รอระยะ M | FR-14 · NFR-07 |
| TC-SERVE-1 | ไม่มี `hw/results/serving/*` และ `quality/*predictions.jsonl` — รอระยะ C | FR-15 · NFR-01 · NFR-03 |

ไม่มี Test Case ที่ไม่ผ่านในรอบตัดสิน (TEST-REPORT §3 · ไม่ผ่าน 0)

### 4.2 ไม่ตรงกับเอกสารจาก D1 (EXPLORATION.md)

| รหัส | สิ่งที่พบ (ย่อ) | ความรุนแรง | สถานะ |
|---|---|---|---|
| M-1 | mock ตอบ `raw.boxes: []` · ตาราง `detections` ว่าง (ไม่กระทบสถานะ เพราะคิดจาก `answer`) | ต่ำ | **ยังเปิด** |
| M-2 | NGINX ส่งต่อคำขอที่ key ต่างแค่ตัวพิมพ์ไปถึง upstream | ต่ำ | แก้แล้ว · NGINX เทียบ key แบบตรงตัวพิมพ์ · ตรวจด้วย TC-SEC-1 ข้อ (ง)(จ) (TEST-REPORT §2) |
| M-3 | cookie ที่ได้ก่อน logout ยังใช้ได้หลัง logout | กลาง | แก้แล้ว · TC-AUTH-2 ข้อ (5) ไม่ผ่าน 4 จุดก่อนแก้ และผ่านทั้ง `m3r1` / `m3r2` หลังแก้ (TEST-REPORT §2) |
| M-4 | กล่องแก้ผลส่ง `POST /results?override=<id>` (Server Action) ไม่ได้เรียก `POST /api/items/:id/override` ตามที่ TEST-PLAN · FR-07 เขียน (endpoint มีอยู่และบังคับกติกาเดียวกัน) | ต่ำ | **ยังเปิด** · ข้อเสนอแก้แผน P3 (TEST-REPORT §5) |

### 4.3 ข้อสังเกตจาก D1 ที่ยังเปิด (EXPLORATION.md · 17 ข้อ · ระดับสูง 0)

| รหัส | สิ่งที่พบ (ย่อ) | ความรุนแรง |
|---|---|---|
| O-1 | `urgent=maybe` กลายเป็นชุดปกติแบบเงียบ ๆ | ต่ำ |
| O-2 | `POST /api/submit` รับไฟล์จาก field ชื่อ `file` ด้วย | ต่ำ |
| O-3 | JPEG ที่มีแค่หัวไฟล์ + ขยะผ่าน G2 · ผลในโหมด GPU ยังไม่ได้ทดสอบ | ต่ำ |
| O-4 | ไฟล์ที่ `filename` ว่าง ข้อความปฏิเสธไม่บอกว่าไฟล์ไหน | ต่ำ |
| O-5 | ชื่อไฟล์จำลองผิดรูปแบบเล็กน้อยได้ค่าตั้งต้น `OK` โดยไม่มีอะไรบอก | ต่ำ |
| O-6 | รายการ `ERROR` แสดง P/NH/NM/NV เป็น 0 แยกไม่ออกจากผล P = 0 จริง | ต่ำ |
| O-7 | คำว่า `poison` ที่ใดก็ได้ในชื่อไฟล์ทำให้เป็น `ERROR` | ต่ำ |
| O-8 | `last_error` เก็บ HTML ดิบและแสดงในเซลล์สถานะ | ต่ำ |
| O-9 | `/telemetry` แสดงทั้งสอง upstream `down` หลังรายการ `poison` ใบเดียว | ต่ำ |
| O-10 | หน้า `/results` ไม่มีเมนูและปุ่มออกจากระบบ · ตารางกว้างจนคอลัมน์ประวัติถูกตัด | กลาง |
| O-11 | login ด้วยชื่อที่มีช่องว่างท้ายสำเร็จ | ต่ำ |
| O-12 | ถูกปฏิเสธสิทธิ์แล้วพาไป `/login` โดยไม่บอกเหตุ | ต่ำ |
| O-13 | ดับเบิลคลิกปุ่มบันทึกในกล่องแก้ผลสร้างประวัติ 2 แถว | กลาง |
| O-14 | แก้เป็นสถานะเดิมได้และสร้างประวัติที่ไม่มีการเปลี่ยนแปลง | ต่ำ |
| O-15 | เหตุผลการแก้ผลไม่มีเพดานความยาว · API รับสถานะตัวเล็ก | ต่ำ |
| O-16 | ปุ่ม `override-open` แสดงในแถว `ERROR` (เซิร์ฟเวอร์ปฏิเสธถูกต้อง) | ต่ำ |
| O-17 | เหตุผลที่ไม่ผ่านถูกใส่ใน query string ของ URL | ต่ำ |

### 4.4 อื่น ๆ

- ข้อเสนอแก้แผน P2–P8 (TEST-REPORT §5) ยังไม่ได้บันทึกว่ารับหรือไม่ (P1 รับแล้ว)
- TC-SYS-1 (1) ไม่ได้วัดเวลาเปิดระบบจริง (TEST-REPORT §7 · P4) · TC-G5-1 ตรวจล็อกแบบจำนวนรวม ไม่แยกรายไฟล์ (P2)
- การล่าบั๊ก D5 ไม่ได้ "ตาบอด" เต็มที่ เพราะผู้สอบเขียน `BUGS-SECRET.md` เอง (BUG-HUNT.md หัวข้อความโปร่งใส)

---

## 5. ข้อสรุปการส่งมอบตาม Exit Criteria

### 5.1 Exit Criteria ของระยะ D (TEST-PLAN §6 · ผลจาก TEST-REPORT §6)

| รหัส | เงื่อนไข | ผล |
|---|---|---|
| EX-1 | P1 ผ่าน 100% (40/40) | ผ่าน · 40/40 |
| EX-2 | ขั้นต่ำของโจทย์ผ่าน 18/18 | ผ่าน · 18/18 |
| EX-3 | ผ่าน ≥ 95% (≥ 54/57) · ข้อที่ไม่ผ่านจัดประเภทครบ | ผ่าน (หลัง D5) · 55/57 = 96.5% |
| EX-4 | 2 รอบติดกันผลเหมือนกัน · flaky 0 · ≤ 30 นาที | ผ่าน · flaky 0 · 354 / 344 วินาที (`m3r1` / `m3r2`) |
| EX-5 | GIF 57/57 · ≤ 3 MB · ≤ 20 วินาที · รวม ≤ 78 MB | ผ่าน · ใหญ่สุด 2,969,366 ไบต์ (TC-FO-1) · ยาวสุด 19.5 วินาที · รวม 51,042,022 ไบต์ |
| EX-6 | FR 15/15 และ BR 16/16 มีข้อที่รันแล้ว | **รอ M/C** · FR 14/15 (FR-14 รอ TC-TRAIN-1) · BR 16/16 |
| EX-7 | `BUG_MODE=1` ไม่ผ่าน ≥ 3 กติกา | ผ่าน · 3 กติกา (R3 · R4 · G6) |

### 5.2 เกณฑ์ที่ยังค้าง (ทั้งหมดรอระยะ M/C)

| # | เกณฑ์ | ค่าที่ต้องได้ | ที่มา |
|---|---|---|---|
| 1 | EX-6 · FR-14 มี Test Case ที่รันแล้ว (TC-TRAIN-1) | TC-TRAIN-1 ผ่าน | TEST-REPORT §6 |
| 2 | TC-SERVE-1 (FR-15 · NFR-01 · NFR-02 · NFR-03) | ผ่าน | TEST-PLAN §4.10 |
| 3 | NFR-01 · Serving SLO | p95 `latency_ms` ≤ 500 ms และ error rate < 1% ในขั้นที่นับว่าผ่าน | REQUIREMENTS §3 |
| 4 | NFR-02 · คุณภาพโมเดล | `f1_no_hardhat` ≥ 0.800 และ โมเดลที่เทรน − Baseline ≥ 0.050 | REQUIREMENTS §3 |
| 5 | NFR-03 · Failover บน GPU | error ช่วง [40, 90) = 0 | REQUIREMENTS §3 |
| 6 | NFR-07 · การเทรน | ช่วง `train` ≤ 60 นาที · ≥ 10 epoch · ไม่ใช้ Test Set และชุดวัดผลลับ | REQUIREMENTS §3 |
| 7 | `results/serving/summary.json` ตรงกับค่าที่ `hw_checker` คำนวณ | ต่างไม่เกิน 1% · ความจุและจำนวน error เท่ากันพอดี | README การวัด Serving · เกณฑ์ E3b |

### 5.3 ข้อสรุป

- **เว็บโหมดจำลอง:** ผ่าน Exit Criteria ของระยะ D ที่วัดได้แล้ว 6 จาก 7 ข้อ (EX-1 · EX-2 · EX-3 · EX-4 · EX-5 · EX-7) · ไม่มี Test Case ที่ไม่ผ่าน · ข้อที่ยังไม่ครบ (EX-6) ขึ้นกับระยะ M เท่านั้น
- **ทั้งระบบ: ยังตัดสินไม่ได้ว่าส่งมอบได้** — เกณฑ์ 7 ข้อในข้อ 5.2 ยังไม่มีค่าวัด · ไม่ใช่ "ไม่ผ่าน" และไม่ใช่ "ผ่าน"
- ก่อนสรุปฉบับจริงต้อง: (1) ทำระยะ M · C แล้วเติมข้อ 3 และข้อ 5.2 จาก `results/` (2) ตัดสินส่งมอบได้/ไม่ได้ตามค่าจริง โดยใช้ตาราง 5.2 เป็นเกณฑ์
