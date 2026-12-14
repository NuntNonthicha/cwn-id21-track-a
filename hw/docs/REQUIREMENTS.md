# Software Requirements Specification · SiteGate (โจทย์ 7)

**ระบบ:** SiteGate — ตรวจอุปกรณ์ความปลอดภัย 3 อย่างของคนงานหน้าประตูไซต์ (หมวกนิรภัย · หน้ากาก · เสื้อสะท้อนแสง)  
**แทร็ก:** A (YOLO11s Fine-tune · FastAPI Micro-batching · NGINX `least_conn`)  
**เลขผู้สอบ:** 21 · **ป้ายเครื่อง (`tag`):** `hw-21a-<nonce6>` · **Nonce / SEED:** ยังไม่ได้รับ (ผู้สอนแจกวัน T0 · SEED = `int(sha256(NONCE)[:8], 16)`)  
**อ้างอิง:** [USER-STORIES.md](USER-STORIES.md) · `problems/07_sitegate.md` (อ้างเป็น `โจทย์ Lxx`) · `README.md` โจทย์กลาง (อ้างเป็น `README Lxx`)

---

## 0. สมมติฐานที่ทีมตั้งเอง (ไฟล์โจทย์ไม่ได้ระบุชัด)

| # | เรื่อง | สมมติฐาน |
|---|---|---|
| AS-1 | ตัวอักษร `P` ซ้ำความหมาย | ใน R1–R4 `P` = จำนวนกรอบ `Person` · ใน G6 `P` = จำนวนรายการปกติค้างคิว เอกสารนี้เรียกค่าของ G6 ว่า **`P_q`** เพื่อไม่ให้สับสน (สูตรเหมือน README L369 ทุกตัว) |
| AS-2 | ชื่อไฟล์โหมดจำลอง | ตัดนามสกุลแล้วจับด้วย `^p(\d+)_nh(\d+)_nm(\d+)_nv(\d+)(_.*)?$` · ไม่ตรงรูปแบบ หรือมีค่าใดเกิน 999 (นอกช่วง schema `answer`) → ใช้ค่าตั้งต้น `p3_nh0_nm0_nv0` (โจทย์ L166) |
| AS-3 | R3 เมื่อ `P = 0` | `NV ≥ 1` และ `P = 0` เข้า R3 `ALERT` แต่เข้า R4 `INVALID` ด้วย → ตาม G7 ได้ `INVALID` |
| AS-4 | ชนิดไฟล์ (G2) | ตรวจทั้งนามสกุล (`.jpg` `.jpeg` `.png` ไม่สนตัวพิมพ์) และ magic bytes (JPEG `FF D8 FF` · PNG `89 50 4E 47 0D 0A 1A 0A`) ต้องตรงทั้งคู่ |
| AS-5 | G2 ส่วนข้อความ | โจทย์นี้รับเฉพาะภาพ ค่าขอบของข้อความ (500/501 ตัวอักษร) ไม่ใช้ |
| AS-6 | ชุดด่วนขนาด 0 | ถูกปฏิเสธด้วย G1 (0 รายการ) |
| AS-7 | การแก้ผล | แก้ได้เฉพาะรายการที่มีสถานะสุดท้าย `OK` `WARN` `ALERT` `INVALID` เป็นค่าใดค่าหนึ่งใน 4 ค่านี้ · รายการ `ERROR` ให้ผู้ส่งงานส่งใหม่ (G5) · แก้ซ้ำได้ `original_status` คงค่าจากโมเดลเสมอ |
| AS-8 | ค่า `conf_threshold` | 1 ค่าที่เลือกจาก Validation Set เท่านั้น ใช้ทั้ง Baseline และโมเดลที่เทรน และใช้ในเว็บโหมด GPU |

---

## 1. Functional Requirements (FR)

| รหัส | ชื่อ | รายละเอียด |
|---|---|---|
| **FR-01** | ยืนยันตัวตน | หน้า `/login` + `POST /api/auth/login` · `/api/auth/logout` · `/api/auth/me` · session cookie `HttpOnly` · รหัสผิดแสดง `login-error` |
| **FR-02** | ส่งรูปเป็นชุดและงานด่วน | ผู้ส่งงานส่งรูปที่ `/submit` (`POST /api/submit`, multipart) ชุดปกติ 1–30 รูป ชุดด่วน 1–5 รูป ตรวจ G1 · G2 · G3 · G6 ใน transaction เดียว ผิดข้อใดปฏิเสธทั้งชุด ไม่บันทึกแถวใด แสดง `submit-error` (G6 ตอบ 429 + `Retry-After`) |
| **FR-03** | Outbox ใน PostgreSQL | ชุดที่ผ่าน → 1 แถวต่อ 1 รูปในตาราง `items` สถานะ `QUEUED` · `attempts = 0` · `seq = NULL` · `urgent` · `unit_code` ของผู้ส่ง · `submit_date` ตาม Asia/Bangkok |
| **FR-04** | Dispatcher | หยิบงานด้วย `FOR UPDATE SKIP LOCKED` ตาม G4 (ด่วน 4 : ปกติ 1) · ให้ `seq` ครั้งแรกที่หยิบ · ส่ง `POST /v1/detect` ไป NGINX พร้อม `Authorization: Bearer <AI_API_KEY>` · เก็บ `X-Request-Id` และ `X-Upstream` ตามที่ได้รับ · ลองซ้ำตาม G5 รวมไม่เกิน 3 ครั้ง |
| **FR-05** | Rule Engine | แปลง `answer` (`P` `NH` `NM` `NV`) เป็นสถานะตาม R1–R4 + G7 ด้วยโมดูลเดียว (`web/lib/rules.ts`) ใช้ทั้งโหมดจำลองและโหมด GPU · เทียบด้วยจำนวนเต็มเสมอ |
| **FR-06** | หน้าผล `/results` | แสดงทุกรายการที่มีสิทธิ์เห็นในหน้าเดียว ไม่แบ่งหน้า (≥ 300 แถว) ใหม่อยู่บน · แสดง `P` `NH` `NM` `NV` · `result-row` มี `data-item` `data-unit` `data-urgent` `data-status` `data-original-status` `data-seq` `data-attempts` `data-upstream` `data-request-id` |
| **FR-07** | แก้ผลพร้อมประวัติ | เฉพาะ `reviewer1` เห็น `override-open` และเรียก `POST /api/items/:id/override` ได้ · เหตุผล ≥ 10 ตัวอักษร (G8) · บันทึก `overrides` แบบเพิ่มอย่างเดียว (สถานะเดิม · สถานะใหม่ · ผู้แก้ · เวลา · เหตุผล) · `original_status` ไม่ถูกเขียนทับ · แสดงประวัติการแก้ในแถวผล |
| **FR-08** | รายงานรายวันและ CSV | `/report` เลือกวันด้วย `report-date` (ค่าเริ่มต้นวันนี้ Asia/Bangkok) · 1 `report-row` ต่อไซต์ · คิดตาม G9 · G10 · ปุ่ม `report-export-csv` → `GET /api/report.csv?date=` ตาม G11 |
| **FR-09** | หน้า `/telemetry` | เฉพาะ `admin1` · `telemetry-pending` = รายการปกติ `QUEUED` + `PROCESSING` · `upstream-row` ต่อ upstream พร้อม `data-upstream` `data-state` `data-count` |
| **FR-10** | RBAC (G12) | ตรวจสิทธิ์ทั้งหน้าเว็บ (redirect `/login` หรือ 403) และทุก API (401/403) |
| **FR-11** | `build-stamp` และ health | ท้ายทุกหน้าแสดง `STUDENT_TAG` · `AI_MODE` · short commit · เวลา UTC ของเซิร์ฟเวอร์ (โหมด GPU + instance id ของ Vast.ai) · `GET /api/health` → 200 `{"status":"ok"}` |
| **FR-12** | โหมดจำลองและ Test API | `AI_MODE=mock`: `nginx` + `mock-ai-0` + `mock-ai-1` ตอบจากชื่อไฟล์ `p<P>_nh<NH>_nm<NM>_nv<NV>` (ค่าตั้งต้น `p3_nh0_nm0_nv0`) · `poison` → 500 ทุกครั้ง · `fail2` → 500 ใน 2 ครั้งแรก · `POST /api/test/reset` และ `POST /api/test/dispatcher` เมื่อ `ENABLE_TEST_API=1` + `X-Test-Key: hw-test-key` |
| **FR-13** | `BUG_MODE=1` | ทำให้กติกาผิดที่ค่าขอบ 3 ข้อตาม `BUGS-SECRET.md` โดยไม่มีคำใบ้บนหน้าเว็บ |
| **FR-14** | เตรียมข้อมูลและเทรน (`ai/train/`) | ดาวน์โหลด `construction-site-safety` รุ่น 28 (YOLO format) · Training Set 2,605 ภาพ · Validation Set 114 ภาพ · ไม่ใช้ Test Set 82 ภาพ · เทรน `yolo11s.pt` ครบ 10 คลาส ≥ 10 epoch ช่วง `train` ≤ 60 นาที · บันทึก `baseline.pt` เมื่อจบ epoch 3 และ `best.pt` · เขียน `split.json` `train-config.json` `train-log.csv` `val-log.csv` `model-card.json` และสำเนา `data.yaml` |
| **FR-15** | Serving บน 2 GPU และชุดวัดผล (`ai/serving/`, `ai/bench/`) | FastAPI micro-batching พอร์ต `8101–8104` (GPU 0) และ `8201–8204` (GPU 1) หลัง NGINX 1.27 พอร์ต `8080` · สคริปต์วัดคุณภาพชุดลับ 150 ภาพ (`baseline_predictions.jsonl` · `predictions.jsonl`) · `loadgen` c1/c2/c3 · ทดสอบ Failover |

---

## 2. Business Rules (BR) — G1–G12 และ R1–R4 (ครบ 16 ข้อ)

หลักการคำนวณ (README L377–378):
- ค่าขอบที่เป็นทศนิยมหรือร้อยละ เทียบด้วยจำนวนเต็ม (เช่น R3 ใช้ `NV × 100` เทียบ `50 × P` · G10 ใช้หน่วย 0.1%)
- จำนวนตัวอักษรนับเป็น Unicode code point หลังตัดช่องว่างหัวท้าย (สระและวรรณยุกต์ไทยนับ 1 ต่อ 1 ตัว)

### 2.1 กติกากลาง G1–G12

| รหัส | เรื่อง | กติกา | ค่าขอบ 3 จุด (ตรงกับ README) |
|---|---|---|---|
| **G1** (README L364) | ขนาดชุด | ชุดละ 1–30 รายการ | **0 → ปฏิเสธ · 30 → รับ · 31 → ปฏิเสธทั้งชุด** |
| **G2** (README L365) | ขนาดรายการ | ภาพ JPG หรือ PNG ไม่เกิน 5 MB = 5 × 1024 × 1024 = 5,242,880 ไบต์ · มีรายการใดผิด ปฏิเสธทั้งชุด | **5,242,879 ไบต์ → รับ · 5,242,880 ไบต์ → รับ · 5,242,881 ไบต์ → ปฏิเสธทั้งชุด** · (ชนิดผิดแม้ 1 ไฟล์ → ปฏิเสธทั้งชุด) |
| **G3** (README L366) | งานด่วน | ติ๊ก "ด่วน" ได้ทั้งชุด ชุดด่วนไม่เกิน 5 รายการ | **4 → รับ · 5 → รับ · 6 → ปฏิเสธทั้งชุด** |
| **G4** (README L367) | ลำดับ 4 : 1 | หยิบด่วนก่อนปกติ · เมื่อมีปกติรอ หยิบด่วนติดกันได้ไม่เกิน 4 รายการ รายการถัดไปต้องเป็นปกติ · ในกลุ่มเดียวกันเรียงตามเวลาที่รับ · วัดจาก `data-seq` | **ด่วนติดกัน 3 → ถัดไปเป็นด่วนได้ · ด่วนติดกัน 4 → ถัดไปต้องเป็นปกติ · ไม่มีปกติรอ → ด่วนติดกันกี่รายการก็ได้** |
| **G5** (README L368) | ลองซ้ำ 3 ครั้ง | ไม่สำเร็จ = HTTP ไม่ใช่ 200 หรือเกิน 60 วินาที · ส่งรวมไม่เกิน 3 ครั้ง · ไม่สำเร็จครบ 3 ครั้ง → `ERROR` ไม่มีครั้งที่ 4 · ผู้ส่งงานส่งใหม่ได้ | **ล้มเหลว 2 ครั้งแล้วครั้งที่ 3 สำเร็จ → ได้ผลตามปกติ (`data-attempts=3`) · ล้มเหลว 3 ครั้ง → `ERROR` (`data-attempts=3`) · `data-attempts` ไม่เกิน 3 (ไม่มีครั้งที่ 4)** |
| **G6** (README L369) | เพดาน 429 | `P_q` = รายการ **ปกติ** `QUEUED` + `PROCESSING` ทั้งระบบ · ชุดปกติขนาด `n` รับเมื่อ `P_q + n ≤ 200` · เกิน → HTTP 429 + `Retry-After = max(60, ⌈(P_q + n − 200) ÷ 8⌉ × 60)` วินาที · ชุดด่วนไม่นับและไม่ถูกปฏิเสธด้วยกติกานี้ | **`P_q + n` = 199 → รับ · 200 → รับ · 201 → 429 และ `Retry-After: 60`** |
| **G7** (README L370) | ลำดับสถานะ | `INVALID` > `ALERT` > `WARN` > `OK` | — (ไม่มีตัวเลข) · ตัวอย่างจากโจทย์ L192: `p16_nh1_nm0_nv0` → `INVALID` · `p5_nh0_nm1_nv3` → `ALERT` |
| **G8** (README L371) | การแก้ผล | ผู้ตรวจทานเท่านั้น · เหตุผล ≥ 10 ตัวอักษร · เก็บสถานะเดิม ผู้แก้ เวลา | **9 ตัวอักษร → ปฏิเสธ · 10 → รับ · 11 → รับ** |
| **G9** (README L372) | อัตราปกติรายวัน | `OK ÷ (OK + WARN + ALERT) × 100` ปัดครึ่งขึ้น ทศนิยม 1 ตำแหน่ง · ใช้สถานะหลังแก้ผล · ไม่นับ `INVALID` `ERROR` · ตัวหาร 0 → `NA` · วันของรายการ = วันที่ส่งตาม Asia/Bangkok | README ไม่กำหนดค่าขอบ (—) · ทีมใช้ 3 จุดตรวจ: ตัวหาร 0 → `NA` · 1 OK จาก 16 (6.25%) → `6.3` (ครึ่งขึ้น) · 2 OK จาก 3 (66.66…%) → `66.7` · สูตรจำนวนเต็ม `rate10 = ⌊(2000 × OK + D) ÷ (2 × D)⌋` เมื่อ `D = OK + WARN + ALERT > 0` |
| **G10** (README L373 · โจทย์ L194) | สีแดง | อัตราปกติ **< 90.0** → แดง | **89.9 → แดง · 90.0 → ไม่แดง · 90.1 → ไม่แดง** (เทียบ `rate10 < 900` · `NA` → ไม่แดง) |
| **G11** (README L374) | CSV | คอลัมน์ตามลำดับ `date,unit,total,ok,warn,alert,invalid,error,ok_rate` | — (ไม่มีตัวเลข) · ตรวจ: ลำดับ 9 คอลัมน์ตรง · ตัวเลขตรงกับ `report-row` |
| **G12** (README L375) | สิทธิ์ | ผู้ส่งงาน: ส่งและดูผลของไซต์ตัวเอง · ผู้ตรวจทาน: ดูทุกไซต์ แก้ผล ดูรายงาน · ผู้ดูแลระบบ: ดู `/telemetry` อย่างเดียว (โจทย์ L67) | — (ไม่มีตัวเลข) · ตรวจ: `staff2` ไม่เห็นรายการ `U1` · `admin1` ส่งงาน/แก้ผลไม่ได้ · `staff1` เปิด `/telemetry` ไม่ได้ |

### 2.2 กติกาเฉพาะ SiteGate R1–R4 (โจทย์ L168–192)

ค่าจาก `answer`: `P` = `Person` · `NH` = `NO-Hardhat` · `NM` = `NO-Mask` · `NV` = `NO-Safety Vest` (นับกรอบที่ `conf ≥ conf_threshold`) · ไม่เข้ากติกาใด → `OK`

| รหัส | เรื่อง | เงื่อนไข → สถานะ | เส้น | ต่ำกว่าเส้น | เท่ากับเส้น | สูงกว่าเส้น |
|---|---|---|---|---|---|---|
| **R1** | หมวกนิรภัย | `NH ≥ 1` → `ALERT` | NH = 1 | `p5_nh0_nm0_nv0` → `OK` | `p5_nh1_nm0_nv0` → `ALERT` | `p5_nh2_nm0_nv0` → `ALERT` |
| **R2** | หน้ากาก | `NM = 1` → `WARN` · `NM ≥ 2` → `ALERT` | NM = 1 | `p5_nh0_nm0_nv0` → `OK` | `p5_nh0_nm1_nv0` → `WARN` | `p5_nh0_nm2_nv0` → `ALERT` |
| | | | NM = 2 | `p5_nh0_nm1_nv0` → `WARN` | `p5_nh0_nm2_nv0` → `ALERT` | `p5_nh0_nm3_nv0` → `ALERT` |
| **R3** | เสื้อสะท้อนแสง | `NV ≥ 1` และ `NV × 100 ≤ 50 × P` → `WARN` · `NV ≥ 1` และ `NV × 100 > 50 × P` → `ALERT` | NV ÷ P = 50% | `p4_nh0_nm0_nv1` (25%) → `WARN` | `p4_nh0_nm0_nv2` (50%) → `WARN` | `p4_nh0_nm0_nv3` (75%) → `ALERT` |
| **R4** | จำนวนคน | `P = 0` หรือ `P ≥ 16` → `INVALID` (ให้ถ่ายแยกกลุ่ม) | P = 1 | `p0_nh0_nm0_nv0` → `INVALID` | `p1_nh0_nm0_nv0` → `OK` | `p2_nh0_nm0_nv0` → `OK` |
| | | | P = 16 | `p15_nh0_nm0_nv0` → `OK` | `p16_nh0_nm0_nv0` → `INVALID` | `p17_nh0_nm0_nv0` → `INVALID` |

ทุกค่าขอบในตารางนี้คัดลอกจาก "ตารางค่าขอบ" ของโจทย์ L183–190 ทีละตัว

---

## 3. Non-Functional Requirements (NFR · 8 ข้อ)

| รหัส | หมวด | ข้อกำหนดและตัวเลข | ที่มา |
|---|---|---|---|
| **NFR-01** | Serving SLO | ทุกขั้นโหลดที่นับว่าผ่าน: **p95 ของ `latency_ms` ≤ 500 ms** และ **error rate < 1%** · วัดตาม protocol แทร็ก A (warm-up 10 วินาที + วัด 60 วินาที · ยิงผ่าน `http://127.0.0.1:8080` · timeout 60 วินาที · percentile แบบ nearest-rank บนคำขอที่สำเร็จ) | โจทย์ L231–232 (หัวข้อ 8) · บทสัมภาษณ์ L83 · L85 · README L466–493 |
| **NFR-02** | คุณภาพโมเดล | บนชุดวัดผลลับ 150 ภาพ: **`f1_no_hardhat` ของโมเดลที่เทรน ≥ 0.800** และ **`f1_no_hardhat` ของโมเดลที่เทรน − ของ Baseline ≥ 0.050** (Baseline = checkpoint จบ epoch ที่ 3 ของการเทรนครั้งเดียวกัน ใช้ `conf_threshold` และ `imgsz` เดียวกัน) · ทศนิยม 3 ตำแหน่ง · เทียบด้วยจำนวนเต็ม (800 ในหน่วย 0.001 และ 50) | โจทย์ L219–220 (หัวข้อ 7) · L133 · L206 · บทสัมภาษณ์ L89 |
| **NFR-03** | Failover | แบบที่ 3 หยุด process กลุ่ม GPU 1 (พอร์ต `82xx`) ที่วินาทีที่ 30 (±2) ของการยิง 90 วินาที ด้วยผู้ใช้ `N_f = max(1, ⌊ความจุแบบที่ 3 × 0.5⌋)` → **error ในช่วง [40, 90) = 0** · โหมดจำลอง: `docker compose stop mock-ai-1` → รอ 10 วินาที → ส่ง 20 รายการ → ไม่ใช่ `ERROR` ครบ 20 | README L495–504 · L805 · บทสัมภาษณ์ L95 |
| **NFR-04** | เวลาเปิดระบบและความเร็วโหมดจำลอง | `docker compose up -d --build` แล้ว `GET /api/health` ตอบ 200 ภายใน **600 วินาที** · ชุด 30 รายการได้สถานะสุดท้ายครบภายใน **60 วินาที** (`MOCK_DELAY_MS=200`) | README L737 · L741 |
| **NFR-05** | ความปลอดภัย | ทุกคำขอ Dispatcher → NGINX มี `Authorization: Bearer <AI_API_KEY>` NGINX ตอบ 401 เมื่อขาดหรือผิด · ไม่ commit `.env` · ไม่เขียน API key/รหัสผ่านลง log · cookie `HttpOnly` + `SameSite=Lax` · Test API เปิดเฉพาะ `ENABLE_TEST_API=1` และต้องมี `X-Test-Key` · NGINX พอร์ต `8080` เป็นพอร์ตเดียวที่เปิดออกอินเทอร์เน็ต | บทสัมภาษณ์ L95 · README L256 · L759 |
| **NFR-06** | ความถูกต้องและร่องรอย | Outbox ใช้ `FOR UPDATE SKIP LOCKED` · ตรวจ G6 ใต้ `pg_advisory_xact_lock` · `overrides` เพิ่มอย่างเดียว · `original_status` เขียนครั้งเดียว · `X-Request-Id`/`X-Upstream` บันทึกตามที่ได้รับ ไม่สร้างเอง · ล็อก NGINX ใช้ `log_format hw` ปิดท้ายด้วยป้าย `hw-21a-<nonce6>` ไฟล์เดียวไม่หมุน | README L688–690 · บทสัมภาษณ์ L63 |
| **NFR-07** | ทำซ้ำได้และไม่รั่ว | SEED จาก nonce ใช้ทุกไลบรารี · ห้ามใช้ Test Set (82 ภาพ) และชุดวัดผลลับในการเทรน/เลือก checkpoint/เลือก `conf_threshold` · ห้ามใช้ `best.pt` ของบทเรียน · ช่วง `train` ≤ **60 นาที** · ≥ **10 epoch** | โจทย์ L105–107 · L133–135 · README L333–334 |
| **NFR-08** | ทดสอบได้ | ทุกหน้ามี `data-testid` และ `data-*` ครบตามข้อกำหนดของเว็บ · ค่าคงที่ของกติกาอยู่ใน `web/lib/rules.ts` ไฟล์เดียว (ทดสอบหน่วยได้ และ `BUG_MODE` แก้จุดเดียว) · `/results` ≥ 300 แถวหน้าเดียว | README L766–787 |

---

## 4. ตาราง User Story → Requirement

| User Story | ระดับ | FR | BR | NFR |
|---|---|---|---|---|
| **US-01** เข้าสู่ระบบตามบทบาท | Must | FR-01, FR-10 | G12 | NFR-05, NFR-08 |
| **US-02** อัปโหลดชุด 1–30 รูป | Must | FR-02, FR-03 | G1 | NFR-04, NFR-06 |
| **US-03** JPG/PNG ≤ 5 MB | Must | FR-02 | G2 | NFR-06 |
| **US-04** งานด่วน 1–5 รูป | Must | FR-02, FR-03 | G3 | NFR-06 |
| **US-05** ด่วนก่อนแบบ 4 : 1 | Must | FR-03, FR-04 | G4 | NFR-06 |
| **US-06** เพดาน 200 + 429 | Must | FR-02, FR-03, FR-09 | G6 | NFR-06 |
| **US-07** ลองซ้ำเมื่อขัดข้อง | Must | FR-04 | G5 | NFR-03 |
| **US-08** ไม่ใส่หมวก (R1) | Must | FR-05, FR-06 | R1, G7 | NFR-02, NFR-08 |
| **US-09** ไม่ใส่หน้ากาก (R2) | Must | FR-05, FR-06 | R2, G7 | NFR-08 |
| **US-10** ไม่ใส่เสื้อสะท้อนแสง (R3) | Must | FR-05, FR-06 | R3, G7 | NFR-08 |
| **US-11** จำนวนคนใช้ไม่ได้ + ลำดับสถานะ | Must | FR-05 | R4, G7 | NFR-08 |
| **US-12** ดูผลไซต์ตัวเอง | Must | FR-06, FR-10 | G12 | NFR-05, NFR-08 |
| **US-13** ผู้ตรวจทานเห็นทั้ง 2 ไซต์ | Must | FR-06, FR-10 | G12 | NFR-08 |
| **US-14** แก้ผลพร้อมเหตุผลและประวัติ | Must | FR-07, FR-10 | G8, G12 | NFR-05, NFR-06 |
| **US-15** รายงานรายวันต่อไซต์ | Must | FR-08 | G9, G12 | NFR-08 |
| **US-16** สีแดงต่ำกว่า 90.0% | Must | FR-08 | G10 | NFR-08 |
| **US-17** ดาวน์โหลด CSV | Must | FR-08 | G11 | NFR-08 |
| **US-18** `/telemetry` สำหรับไอที | Must | FR-09, FR-10 | G6, G12 | NFR-03, NFR-05 |
| **US-19** API key + Failover 2 GPU | Must | FR-04, FR-12, FR-15 | G5 | NFR-03, NFR-05 |
| **US-20** ผลเกือบทันที | Should | FR-15 | — | NFR-01 |
| **US-21** คุณภาพการจับคนไม่ใส่หมวก | Should | FR-14, FR-15 | R1 | NFR-02, NFR-07 |
| **US-22** ดูจำนวนคนและอุปกรณ์ที่ขาด | Could | FR-06 | R1–R4 | NFR-08 |

ทุกเรื่องระดับ Must (US-01 ถึง US-19) มี Requirement ≥ 1 ข้อ
