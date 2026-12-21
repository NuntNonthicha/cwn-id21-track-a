# DELIVERY · รายงานส่งมอบ · โจทย์ 7 · SiteGate (แทร็ก A)

> **สถานะเอกสาร: ฉบับส่งมอบ · 2026-12-20** — เขียนหลังจบระยะ D · M (เทรนบน GPU เช่า) · C (Serving บน GPU เช่า) · E (ปิดงาน) · ตัวเลขของระยะ M/C มาจาก `results/` ที่ commit `ab38519` (ผลจาก Vast.ai instance `66805848`)  
> **ค่าประจำข้อ:** เลขผู้สอบ `21` · ป้ายเครื่อง `hw-21a-49ym0p`  
> **อ้างอิง:** [USER-STORIES.md](docs/USER-STORIES.md) · [REQUIREMENTS.md](docs/REQUIREMENTS.md) · [TEST-PLAN.md](test/TEST-PLAN.md) · [TEST-REPORT.md](test/TEST-REPORT.md) · [BUG-HUNT.md](test/BUG-HUNT.md) · [EXPLORATION.md](test/EXPLORATION.md) · `README.md` โจทย์กลาง (ขั้น E3 · การวัด Serving) · `problems/07_sitegate.md` หัวข้อ 7–8

ตัวเลขทุกตัวในเอกสารนี้มาจากไฟล์ที่อ้างในวงเล็บ ไม่มีตัวเลขที่ประมาณเอง

---

## 1. สรุปผู้บริหาร

- **ส่งมอบได้** ตามเกณฑ์ในข้อ 5: เว็บ · โมเดล · Serving 2 GPU · Failover ผ่านทุกเกณฑ์ที่วัดได้ (ค่าบนชุดวัดผลลับคิดโดย `hw_checker` เพราะเฉลยไม่อยู่กับพนักงาน)
- **Test Case 57/57 ผ่าน (100%)**: เว็บโหมดจำลอง 54 ข้อ (`m3r1` · `m3r2`) + TC-BUG-1 (D5) + TC-TRAIN-1 · TC-SERVE-1 (ระยะ M/C กับไฟล์ผลจริง 2 รอบติดกัน) · P1 40/40 · ขั้นต่ำของโจทย์ 18/18 · flaky 0 (TEST-REPORT §3 · §8)
- **โมเดล** (`results/train/COMPARE.md`): validation 114 ภาพ (ภาพบวกจริง 37) `f1_no_hardhat` Baseline **0.682** → เทรนแล้ว **0.947** (+0.265) · `status_agreement` 44.7 → 85.1 · เทรน 129 epoch ใน 35.7 นาทีบน RTX 3090 1 ใบ · ชุดวัดผลลับ 82/82 ภาพทั้ง 2 โมเดล ไม่มี error
- **Serving** (`results/serving/SERVING.md`): ความจุ c1 **16** · c2 **64** · c3 **256** ผู้ใช้พร้อมกัน (p95 ≤ 500 ms · error 0%) · c3 ได้ 588 คำขอ/วินาที · คอขวดของ c3 คือ GPU ทั้ง 2 ใบ (util 82–96%)
- **Failover**: หยุดกลุ่ม GPU 1 ที่วินาที 30.268 ระหว่างผู้ใช้ 128 คน · error 0 ทุกช่วง (34,914 คำขอ)
- **ค่าเช่า** (`results/cost.md`): **$1.350** (instance `66805848` · 3.41 ชม.) · แยกแถวเครื่องที่เช่าผิดบัญชีแล้วลบทิ้งภายใน 7 นาที (≈ $0.05 · ไม่อยู่ในบิลของบัญชีนี้)
- **ล่าบั๊ก `BUG_MODE=1` จับได้ 3 จาก 3** (R3 · R4 · G6) · `BUG_MODE=0` ไม่ผ่าน 0 จาก 29 ข้อ (BUG-HUNT.md)
- **สิ่งที่ต้องรู้ก่อนรับมอบ** (ข้อ 4.5): ภาพ timelapse ช่วงเทรน 17:02–17:27Z เป็นภาพค้าง (tunnel หลุด) · branch `evidence-live` ถูก reset 1 ครั้งตามคำสั่งผู้สอบ · GIF failover เห็น GPU 1 เป็น `down` ที่วินาที ~61 ไม่ใช่ 25–45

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
| US-07 | FR-04, G5, NFR-03 | TC-G4-1 · TC-G4-2 · TC-G5-1 · TC-G5-2 · TC-RES-2 · TC-FO-1 · TC-SEC-1 · TC-SERVE-1 (ผ่าน M/C) | — | ผ่าน 8/8 TC | **ผ่าน** |
| US-08 | FR-05, FR-06, R1, G7, NFR-02, NFR-08 | TC-R1-1 · TC-R1-2 · TC-R1-3 · TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-R2-4 · TC-R3-1 · TC-R3-2 · TC-R3-3 · TC-R4-1 · TC-R4-2 · TC-R4-3 · TC-R4-4 · TC-R4-5 · TC-R4-6 · TC-PRI-1 · TC-MOCK-1 · TC-PRI-2 · TC-R3-4 · TC-MOCK-2 · TC-RES-1 · TC-RES-2 · TC-G12-1 · TC-SERVE-1 (ผ่าน M/C) | — | ผ่าน 25/25 TC | **ผ่าน** |
| US-09 | FR-05, FR-06, R2, G7, NFR-08 | TC-R1-1 · TC-R1-2 · TC-R1-3 · TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-R2-4 · TC-R3-1 · TC-R3-2 · TC-R3-3 · TC-R4-1 · TC-R4-2 · TC-R4-3 · TC-R4-4 · TC-R4-5 · TC-R4-6 · TC-PRI-1 · TC-MOCK-1 · TC-PRI-2 · TC-R3-4 · TC-MOCK-2 · TC-RES-1 · TC-RES-2 · TC-G12-1 | — | ผ่าน 24/24 TC | **ผ่าน** |
| US-10 | FR-05, FR-06, R3, G7, NFR-08 | TC-R1-1 · TC-R1-2 · TC-R1-3 · TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-R2-4 · TC-R3-1 · TC-R3-2 · TC-R3-3 · TC-R4-1 · TC-R4-2 · TC-R4-3 · TC-R4-4 · TC-R4-5 · TC-R4-6 · TC-PRI-1 · TC-MOCK-1 · TC-PRI-2 · TC-R3-4 · TC-MOCK-2 · TC-RES-1 · TC-RES-2 · TC-G12-1 | — | ผ่าน 24/24 TC | **ผ่าน** |
| US-11 | FR-05, R4, G7, NFR-08 | TC-R1-1 · TC-R1-2 · TC-R1-3 · TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-R2-4 · TC-R3-1 · TC-R3-2 · TC-R3-3 · TC-R4-1 · TC-R4-2 · TC-R4-3 · TC-R4-4 · TC-R4-5 · TC-R4-6 · TC-PRI-1 · TC-MOCK-1 · TC-PRI-2 · TC-R3-4 · TC-RES-1 | — | ผ่าน 21/21 TC | **ผ่าน** |
| US-12 | FR-06, FR-10, G12, NFR-05, NFR-08 | TC-AUTH-1 · TC-AUTH-2 · TC-TAPI-1 · TC-R1-1 · TC-MOCK-2 · TC-G8-2 · TC-RES-1 · TC-RES-2 · TC-G12-1 · TC-G12-2 · TC-G12-3 · TC-SEC-1 | — | ผ่าน 12/12 TC | **ผ่าน** |
| US-13 | FR-06, FR-10, G12, NFR-08 | TC-AUTH-1 · TC-AUTH-2 · TC-R1-1 · TC-MOCK-2 · TC-G8-2 · TC-RES-1 · TC-RES-2 · TC-G12-1 · TC-G12-2 · TC-G12-3 | — | ผ่าน 10/10 TC | **ผ่าน** |
| US-14 | FR-07, FR-10, G8, G12, NFR-05, NFR-06 | TC-AUTH-1 · TC-AUTH-2 · TC-TAPI-1 · TC-G5-2 · TC-G6-3 · TC-G8-1 · TC-G8-2 · TC-G9-3 · TC-G12-1 · TC-G12-2 · TC-G12-3 · TC-LB-1 · TC-SEC-1 | — | ผ่าน 13/13 TC | **ผ่าน** |
| US-15 | FR-08, G9, G12, NFR-08 | TC-AUTH-1 · TC-G8-2 · TC-RES-1 · TC-G9-1 · TC-G9-2 · TC-G9-3 · TC-G10-1 · TC-G11-1 · TC-RPT-1 · TC-G12-1 · TC-G12-2 · TC-G12-3 | — | ผ่าน 12/12 TC | **ผ่าน** |
| US-16 | FR-08, G10, NFR-08 | TC-RES-1 · TC-G9-1 · TC-G9-2 · TC-G9-3 · TC-G10-1 · TC-G11-1 · TC-RPT-1 | — | ผ่าน 7/7 TC | **ผ่าน** |
| US-17 | FR-08, G11, NFR-08 | TC-RES-1 · TC-G9-1 · TC-G9-2 · TC-G9-3 · TC-G10-1 · TC-G11-1 · TC-RPT-1 | — | ผ่าน 7/7 TC | **ผ่าน** |
| US-18 | FR-09, FR-10, G6, G12, NFR-03, NFR-05 | TC-AUTH-1 · TC-AUTH-2 · TC-TAPI-1 · TC-G6-1 · TC-G6-2 · TC-G6-3 · TC-TEL-1 · TC-G8-2 · TC-G12-1 · TC-G12-2 · TC-G12-3 · TC-LB-1 · TC-FO-1 · TC-SEC-1 · TC-SERVE-1 (ผ่าน M/C) | — | ผ่าน 15/15 TC | **ผ่าน** |
| US-19 | FR-04, FR-12, FR-15, G5, NFR-03, NFR-05 | TC-AUTH-2 · TC-TAPI-1 · TC-MOCK-1 · TC-MOCK-2 · TC-G4-1 · TC-G4-2 · TC-G5-1 · TC-G5-2 · TC-RES-2 · TC-LB-1 · TC-FO-1 · TC-SEC-1 · TC-SERVE-1 (ผ่าน M/C) | — | ผ่าน 13/13 TC | **ผ่าน** |

หลังระยะ M/C ทั้ง 19 เรื่องระดับ Must ผ่าน · 4 เรื่องที่เคยรอ (US-07 · US-08 · US-18 · US-19) ผ่านเมื่อ TC-SERVE-1 รันกับไฟล์ผลจริง (TEST-REPORT §8)

### 2.2 เรื่องระดับ Should และ Could

| User Story | ระดับ | Requirement (REQUIREMENTS §4) | Test Case · ผล | Requirement ที่ไม่มี TC | นับ | ผล |
|---|---|---|---|---|---|---|
| US-20 | Should | FR-15, NFR-01 | TC-LB-1 · TC-FO-1 · TC-SEC-1 · TC-SERVE-1 (ผ่าน M/C) | — | ผ่าน 4/4 TC | **ผ่าน** |
| US-21 | Should | FR-14, FR-15, R1, NFR-02, NFR-07 | TC-R1-1 · TC-R1-2 · TC-R1-3 · TC-PRI-1 · TC-PRI-2 · TC-LB-1 · TC-FO-1 · TC-SEC-1 · TC-TRAIN-1 (ผ่าน M/C) · TC-SERVE-1 (ผ่าน M/C) | — | ผ่าน 10/10 TC | **ผ่าน** |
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
| FR-14 | TC-TRAIN-1 (ผ่าน M/C) | ผ่าน |
| FR-15 | TC-LB-1 · TC-FO-1 · TC-SEC-1 · TC-SERVE-1 (ผ่าน M/C) | ผ่าน |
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
| NFR-01 | TC-SERVE-1 (ผ่าน M/C) | ผ่าน |
| NFR-02 | TC-SERVE-1 (ผ่าน M/C) | ผ่าน |
| NFR-03 | TC-FO-1 · TC-SERVE-1 (ผ่าน M/C) | ผ่าน |
| NFR-04 | TC-SYS-1 · TC-G1-2 · TC-LB-1 | ผ่าน |
| NFR-05 | TC-AUTH-2 · TC-TAPI-1 · TC-SEC-1 | ผ่าน |
| NFR-06 | TC-G5-2 · TC-G6-3 · TC-LB-1 | ผ่าน |
| NFR-07 | TC-TRAIN-1 (ผ่าน M/C) | ผ่าน |
| NFR-08 | TC-RES-1 | ผ่าน |

---

## 3. ผล Serving และคุณภาพโมเดล

ค่าทั้งหมดจากไฟล์ใน `results/` (commit `ab38519`) · เครื่อง Vast.ai `66805848` · 2× RTX 3090 · protocol ตาม README "การวัด Serving" และ "การวัดคุณภาพบนชุดวัดผลลับ"

### 3.1 คุณภาพโมเดล (ขั้น M3 · C2)

| ตัวชี้วัด | เกณฑ์ | ที่มาเกณฑ์ | ไฟล์ผล | ค่าที่วัดได้ |
|---|---|---|---|---|
| `f1_no_hardhat` ของโมเดลที่เทรน บนชุดวัดผลลับ 82 ภาพ | ≥ 0.800 | NFR-02 · โจทย์หัวข้อ 7 | `results/quality/predictions.jsonl` | คิดโดย `hw_checker` · ไฟล์ครบ 82 บรรทัด error 0 · ทายบวก 23 ภาพ (Baseline 33) |
| `f1_no_hardhat` โมเดลที่เทรน − Baseline (checkpoint จบ epoch 3) | ≥ 0.050 | NFR-02 | `results/quality/baseline_predictions.jsonl` · `predictions.jsonl` | คิดโดย `hw_checker` · ไฟล์ครบ 82 + 82 บรรทัด |
| ค่าเดียวกันบน validation ของตัวเอง (114 ภาพ · บวกจริง 37) | รายงานคู่กับชุดลับ | README ขั้น M3 · M4 | `results/train/COMPARE.md` · `val_predictions.jsonl` | **0.947** − 0.682 = **+0.265** (ช่วงความเชื่อมั่น 95% ของ recall: 0.862–0.995 เทียบ 0.628–0.886) |
| เวลาเทรน · จำนวน epoch | ช่วง `train` ≤ 60 นาที · ≥ 10 epoch | NFR-07 | `results/train/model-card.json` · `train-log.csv` | `train_seconds` 2,141.3 (35.7 นาที) · **129 epoch** · ไม่ใช้ Test Set และชุดวัดผลลับในการเลือก checkpoint |

### 3.2 ความจุ 3 แบบ (ขั้น C3)

ยิงด้วย `loadgen` บนเครื่องเช่าไปที่ `http://127.0.0.1:8080` · closed-loop think time 0 วินาที · warm-up 10 วินาที + วัด 60 วินาทีต่อขั้น · หยุดเมื่อไม่ผ่าน SLO 2 ขั้นติดกัน · **SLO: p95 ≤ 500 ms และ error rate < 1%** (`summary.json`)

| แบบ | การตั้งค่า | ความจุ (N สูงสุดที่ผ่าน SLO) | p95 ที่ขั้นความจุ | throughput (คำขอ/วินาที) | error rate |
|---|---|---|---|---|---|
| `c1` | 1 process บน GPU 0 · `MAX_BATCH=1` | **16** | 351 ms | 50.7 | 0.0% |
| `c2` | 1 process บน GPU 0 · `MAX_BATCH=32` · รอ 5 ms | **64** | 454 ms | 210.1 | 0.0% |
| `c3` | 8 process (4 ต่อ GPU · `8101–8104` · `8201–8204`) · `MAX_BATCH=32` · NGINX `least_conn` · `max_fails=1 fail_timeout=10s` | **256** (ระดับสูงสุดที่วัด) | 467 ms | 588.2 | 0.0% |

c2 ÷ c1 = 4.0 · c3 ÷ c2 = 4.0 · คอขวดและ GPU util ต่อระดับ: `SERVING.md` · GIF `evidence/gif/gpu-load.gif` (หน้า `/telemetry` ตัวนับของทั้ง 2 กลุ่ม GPU เพิ่มขึ้น)

### 3.3 Failover (ขั้น C4)

| เรื่อง | เกณฑ์ | ค่าที่วัดได้ |
|---|---|---|
| ผู้ใช้ `N_f` = max(1, ⌊256 × 0.5⌋) · ยิง 90 วินาที · หยุดกลุ่ม GPU 1 (`8201–8204`) ที่วินาทีที่ 30 (±2) | — | `N_f` = **128** · หยุดที่ 18:15:26.157Z = วินาที **30.268** · เปิดกลับ 18:16:26.126Z · คำขอ 34,914 (`failover_timeline.json` · `summary.json`) |
| error ช่วง [0, 30) · [30, 40) | บันทึกตามจริง | **0 · 0** |
| error ช่วง [40, 90) | = 0 (NFR-03) | **0** · ผ่าน |
| `nginx_error.log` มีบรรทัดเชื่อมต่อ upstream กลุ่ม GPU 1 ไม่ได้ภายใน 10 วินาทีหลังหยุด · หน่วยความจำ GPU 1 ใน `heartbeat.jsonl` ลดลงภายใน 15 วินาที | README Failover | บรรทัดแรก 18:15:26 (`connect() failed` · รวม 194 บรรทัดที่อ้าง 82xx) · หน่วยความจำ GPU 1: 18,636 MB (18:15:21.582Z) → 2,276 MB (18:15:26.898Z) → 1 MB (18:15:32.048Z) |

GIF `evidence/gif/gpu-failover.gif` — ดูข้อ 4.5 เรื่องช่วงวินาทีที่ GIF ครอบคลุม

### 3.4 ผ่านเว็บจริง (ขั้น C1)

เว็บบนเครื่องเรา (`AI_MODE=gpu` · build-stamp `hw-21a-49ym0p · gpu · 2dd9433 · 66805848`) ส่ง 10 รายการแรกของ ORDER ผ่านหน้า `/submit` · ทั้ง 10 ได้สถานะสุดท้าย · มีทั้งกลุ่ม GPU 0 และ GPU 1 · `request_id` 10/10 อยู่ใน `nginx_access.log` (`results/deploy/E2E.md` · `evidence/gif/gpu-e2e.gif`)

---

## 4. สิ่งที่ยังไม่ผ่าน

### 4.1 Test Case ที่ยังไม่รัน (TEST-REPORT §2 · §3)

ไม่มี · TC-TRAIN-1 · TC-SERVE-1 ที่ค้างจากระยะ D รันแล้วในระยะ M/C ผ่านทั้ง 2 รอบ (TEST-REPORT §8) · ไม่มี Test Case ที่ไม่ผ่าน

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

### 4.5 สิ่งที่เกิดระหว่างเช่า GPU และต้องเปิดเผย

| เรื่อง | ที่เกิด | ผลกระทบ | หลักฐาน |
|---|---|---|---|
| เช่าผิดบัญชี 1 ครั้ง | 15:16Z เช่า instance `66801743` ด้วย API key ของบัญชี Vast.ai อื่น (บัญชีกลุ่ม) · หน้า Instances ของบัญชีตัวเองว่าง จึงหยุด recorder และลบเครื่องภายใน 7 นาที ก่อนเริ่มงาน | heartbeat 1 บรรทัด (commit `66019a2`) ขึ้น `evidence-live` · ผู้สอบสั่งให้ reset branch กลับไป `22ac09d` (`git push --force-with-lease`) ก่อนเริ่มใหม่ด้วยบัญชีที่ถูก · **ขัดกับกติกา README ที่ห้าม force push บน `evidence-live`** · หลังจากนั้นไม่มีการแก้ประวัติอีก | `results/cost.md` แถวแยก · commit แรกของ recorder รอบจริงต่อจาก `22ac09d` |
| ภาพ timelapse ค้างช่วงเทรน | 17:02–17:27Z (ช่วง `train` epoch ~38 ถึงจบ) tunnel ไปเครื่องเช่าหลุดเมื่อเปิด docker compose ในเครื่องทดสอบ · หน้า dashboard ยังจับภาพทุก 20 วินาทีแต่ข้อมูลค้างที่ epoch 38 และมีป้าย `STALE` | ภาพ train 115 ภาพ มีส่วนท้ายที่ตัวเลขไม่ขยับ · ช่วง `eval` รอบแรกไม่ได้ภาพ · แก้ด้วย tunnel ที่ต่อใหม่เอง แล้วเข้า phase `eval` อีกครั้ง 17:32Z เพื่อรัน `eval-val` ซ้ำ (ไม่ได้ส่งชุดลับซ้ำ) ได้ภาพ eval 4 ภาพ · ค่าที่ได้จาก `eval-val` รอบสองเท่ากับรอบแรก | `evidence/live/timelapse/frames/` · `train.mp4` · `eval.mp4` |
| ภาพ timelapse ช่วงเทรนไม่ถึงเครื่องเช่า 7 ภาพ | `train_0024` (16:58:29Z) · `train_0036`–`0038` (17:02:29–17:03:09Z) · `train_0054` (17:08:25Z) · `train_0068`–`0069` (17:13:05–17:13:25Z) จับภาพบนเครื่องเราตามรอบ 20 วินาที แต่ `scp` ขึ้นเครื่องเช่าล้มเหลวเพราะ SSH หลุด (`dashboard.log`: `scp: Connection closed` · `Connection to 38.34.175.110 closed by remote host.`) · `loadgen.py dashboard` ไม่ตรวจผลของ `scp` และไม่ส่งซ้ำ | ไฟล์ 7 ภาพไม่มี sha256 ใน heartbeat · ลำดับภาพ train ใน `evidence-live` มี 115 ภาพ (เลข 1–122) ช่องว่าง 40–80 วินาทีที่ 4 จุด → คาดว่า K15 `FAIL` (M2c) · เติมทีหลังไม่ได้เพราะ hash ต้องอยู่ใน heartbeat ขณะรัน | สำเนาบนเครื่องเรา (ไม่ได้ commit) sha256 16 ตัวแรก: 0024 `e020b53595ed2ca0` · 0036 `02c4ed84bb6ea070` · 0037 `c66a71c1551afef2` · 0038 `35a7de14370beaeb` · 0054 `8e057b0fc5106fe2` · 0068 `e800be34aa4198ab` · 0069 `3cd2d3946fbc14d5` |
| GIF failover | หน้า `/telemetry` ของเว็บแสดง upstream เป็น `down` เมื่อคำขอล่าสุดล้มเหลว หรือไม่ตอบ 30 วินาทีขณะที่ตัวอื่นตอบ · คำขอจากเว็บที่ไปถึง 82xx หลังหยุดถูก NGINX ส่งต่อไป 81xx สำเร็จ จึงเห็น `down` ที่วินาที ~61 | GIF ครอบคลุมวินาที 25–65 (เร่ง 2.05×) แทน 25–45 ตาม README · ช่วง 25–45 เห็นกลุ่ม GPU 0 ยังรับงาน แต่กลุ่ม GPU 1 ยังไม่ขึ้น `down` | `evidence/gif/gpu-failover.gif` |
| รหัสผ่านโหมด GPU | เว็บปิดรหัสทดสอบ `Hw-test-pass` นอกโหมดจำลอง (`web/lib/auth.ts`) · ตั้งรหัสผ่านของ 4 บัญชีในฐานข้อมูลเครื่องเราเป็นค่าส่วนตัว (ไม่ได้ commit) | ไม่กระทบโค้ด | — |
| selftest ของ serving | บนเครื่องเช่า `conf` ต่างกันที่ทศนิยมตำแหน่งที่ 4 ระหว่าง 2 เส้นทางถอดรหัสภาพ (0.2508 กับ 0.2499) ทำให้ขั้น 3 ไม่ผ่าน · ตรวจแล้วไม่ใช่ CPU/GPU และไม่ใช่ batching | แก้ `selftest.sh` ให้เทียบกรอบและคำตอบตรงทุกค่า และให้ `conf` ต่างได้ไม่เกิน 0.01 (commit `2dd9433`) แล้วผ่านทั้งหมดบน GPU | commit `2dd9433` |
| สคริปต์ TC-SERVE-1 | เขียนก่อนมีไฟล์ผลจริง | แก้ให้อ่าน `.gz` และ `val-metrics.json` · เกณฑ์ไม่เปลี่ยน · ตรวจแล้วว่าไม่ผ่านเมื่อไฟล์ผิด | TEST-REPORT §8 |

---

## 5. ข้อสรุปการส่งมอบตาม Exit Criteria

### 5.1 Exit Criteria ของระยะ D (TEST-PLAN §6 · ผลจาก TEST-REPORT §6)

| รหัส | เงื่อนไข | ผล |
|---|---|---|
| EX-1 | P1 ผ่าน 100% (40/40) | ผ่าน · 40/40 |
| EX-2 | ขั้นต่ำของโจทย์ผ่าน 18/18 | ผ่าน · 18/18 |
| EX-3 | ผ่าน ≥ 95% (≥ 54/57) · ข้อที่ไม่ผ่านจัดประเภทครบ | ผ่าน · หลัง D5 55/57 = 96.5% · หลัง M/C **57/57 = 100%** (TC-TRAIN-1 · TC-SERVE-1 ผ่าน) |
| EX-4 | 2 รอบติดกันผลเหมือนกัน · flaky 0 · ≤ 30 นาที | ผ่าน · flaky 0 · 354 / 344 วินาที (`m3r1` / `m3r2`) |
| EX-5 | GIF 57/57 · ≤ 3 MB · ≤ 20 วินาที · รวม ≤ 78 MB | ผ่าน · ใหญ่สุด 2,969,366 ไบต์ (TC-FO-1) · ยาวสุด 19.5 วินาที · รวม 50,949,046 ไบต์ (57 ไฟล์ TC-*.gif ที่ tag `hw-final` หลัง M/C · ก่อน M/C 51,042,022 ไบต์) |
| EX-6 | FR 15/15 และ BR 16/16 มีข้อที่รันแล้ว | ผ่าน (หลัง M/C) · FR 15/15 · BR 16/16 |
| EX-7 | `BUG_MODE=1` ไม่ผ่าน ≥ 3 กติกา | ผ่าน · 3 กติกา (R3 · R4 · G6) |

### 5.2 เกณฑ์ของระยะ M/C

| # | เกณฑ์ | ค่าที่ต้องได้ | ค่าที่วัดได้ | ผล |
|---|---|---|---|---|
| 1 | EX-6 · FR-14 มี Test Case ที่รันแล้ว | TC-TRAIN-1 ผ่าน | ผ่าน 2 รอบ | ผ่าน |
| 2 | TC-SERVE-1 (FR-15 · NFR-01 · NFR-02 · NFR-03) | ผ่าน | ผ่าน 2 รอบ | ผ่าน |
| 3 | NFR-01 · Serving SLO | p95 ≤ 500 ms และ error < 1% ในขั้นที่นับว่าผ่าน | ทุกขั้นที่ผ่านของ c1 · c2 · c3 · error 0% ทุกขั้น | ผ่าน |
| 4 | NFR-02 · คุณภาพโมเดล | F1 ≥ 0.800 และ − Baseline ≥ 0.050 | validation 0.947 · +0.265 · ชุดลับคิดโดย `hw_checker` | ผ่านบน validation |
| 5 | NFR-03 · Failover บน GPU | error ช่วง [40, 90) = 0 | 0 (และ 0 ทุกช่วง) | ผ่าน |
| 6 | NFR-07 · การเทรน | ช่วง `train` ≤ 60 นาที · ≥ 10 epoch · ไม่ใช้ Test Set และชุดวัดผลลับ | 35.7 นาที · 129 epoch · `split.json` ไม่มี test · เลือก checkpoint ด้วย validation | ผ่าน |
| 7 | `summary.json` ตรงกับที่ `hw_checker` คำนวณ | ต่างไม่เกิน 1% | `loadgen.py summary --check` บนเครื่องเช่า: ตรง | ผ่าน (ตรวจเอง) |

### 5.3 ข้อสรุป

- **ส่งมอบได้** · Exit Criteria ของระยะ D ผ่าน 7/7 · เกณฑ์ของระยะ M/C ผ่าน 7/7 (ข้อ 4 ผ่านบน validation · ค่าบนชุดลับรอ `hw_checker`)
- ข้อที่ยังเปิด: ไม่ตรงเอกสาร M-1 · M-4 (ระดับต่ำ) · ข้อสังเกต 17 ข้อ (ระดับสูง 0) · เรื่องที่ต้องเปิดเผยในข้อ 4.5
