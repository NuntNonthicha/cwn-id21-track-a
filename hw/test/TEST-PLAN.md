# Test Plan · SiteGate (โจทย์ 7) — ระยะ D2

**ระบบ:** SiteGate — ตรวจอุปกรณ์ความปลอดภัย 3 อย่างหน้าประตูไซต์ (`P` · `NH` · `NM` · `NV`)  
**แทร็ก:** A · **เลขผู้สอบ:** 21 · **ป้ายเครื่อง (`STUDENT_TAG`):** `hw-21a-49ym0p`  
**อ้างอิง:** [REQUIREMENTS.md](../docs/REQUIREMENTS.md) (FR-01–FR-15 · G1–G12 · R1–R4) · [USER-STORIES.md](../docs/USER-STORIES.md) (US-01–US-22) · [DESIGN.md](../docs/DESIGN.md) §6–§7 · [TEST-DATA.md](../docs/TEST-DATA.md) · `problems/07_sitegate.md` หัวข้อ 9 · `README.md` ระยะ D (L436–445) · ข้อกำหนดของเว็บ (L725–808) · เพดานขนาด GIF (L632–639) · เกณฑ์ D2 (L970–973)

> **หมายเหตุก่อนอ่าน**
> - แผนนี้เขียน **ก่อนมีเว็บ** ผลที่คาดทุกข้อคิดจากเอกสารใน `docs/` ไม่ได้ลองกับเว็บจริง
> - ชื่อ `data-testid` · `data-*` · เส้นทาง · Test API ใช้ตาม [DESIGN.md](../docs/DESIGN.md) §7 ส่วนที่ 2–4 ทุกตัว ถ้าเว็บจริงต่างจากนี้ ระยะ D4 จัดเป็น "เว็บผิด" ไม่แก้แผนให้ตรงเว็บ
> - ผู้เขียนแผน **ไม่ได้เปิดอ่าน `BUGS-SECRET.md`** (ทั้งของข้อนี้และของตัวอย่าง) ทุกกติกาได้ Test Case ที่ค่าขอบเท่าเทียมกัน เพื่อให้ระยะ D5 ยังเป็นการจับบั๊กแบบไม่รู้คำตอบ

---

## 1. ขอบเขต

| อยู่ในแผน | ไม่อยู่ในแผน (เหตุผล) |
|---|---|
| เว็บโหมดจำลอง `AI_MODE=mock` ทุกหน้า (`/login` `/submit` `/results` `/report` `/telemetry`) และทุก API ใน DESIGN §7 | G5 timeout 59 / 60 วินาที — ทดสอบด้วย unit test ของ Dispatcher (TEST-DATA หัวข้อ 3) เพราะการรอ 60 วินาทีต่อครั้งใน Playwright ทำให้ GIF เกิน 20 วินาที |
| กติกากลาง G1–G12 ที่ค่าขอบ และ R1–R4 · G7 · รูปแบบจำลอง ครบทุกแถวของ TEST-DATA หัวข้อ 2 | วันของรายการข้ามเที่ยงคืน Asia/Bangkok — คุมนาฬิกาเซิร์ฟเวอร์ใน compose ไม่ได้ |
| NGINX `least_conn` · Failover · API key ในโหมดจำลอง | ค่า `f1_no_hardhat` บนชุดวัดผลลับ — เฉลยอยู่ที่ผู้สอน (ตรวจได้เฉพาะว่าไฟล์ predictions ครบ ใน TC-SERVE-1) |
| ไฟล์ผลของระยะ B/C (`results/train/` · `results/serving/`) ตรวจด้วยสคริปต์ (TC-TRAIN-1 · TC-SERVE-1) | การวัดโหลดบน GPU จริง — ทำในระยะ C3/C4 ไม่ใช่ใน Playwright |

---

## 2. สภาพแวดล้อมและข้อมูลทดสอบ

| เรื่อง | ค่า |
|---|---|
| เปิดระบบ | `cd hw/app && cp .env.example .env && docker compose up -d --build` · รอ `GET http://127.0.0.1:3430/api/health` = 200 |
| `.env` | `AI_MODE=mock` · `AI_API_KEY=hw-mock-api-key` · `ENABLE_TEST_API=1` · `TEST_KEY=hw-test-key` · `BUG_MODE=0` · `MOCK_DELAY_MS=200` · `TZ=Asia/Bangkok` |
| บัญชี | `staff1` (U1) · `staff2` (U2) · `reviewer1` · `admin1` · รหัสผ่าน `Hw-test-pass` |
| Playwright | `BASE_URL=http://127.0.0.1:3430` · `workers: 1` (ทุกข้อใช้ฐานข้อมูลเดียวกันและเริ่มด้วย reset) · `video: 'on'` 1280 × 800 · `trace: 'retain-on-failure'` · โค้ดอยู่ `hw/test/e2e/` |
| ไฟล์ทดสอบ | `hw/test/fixtures/make_fixtures.py` สร้างตาม TEST-DATA หัวข้อ 5 (JPEG 640 × 640 ราว 10–20 KB · ไฟล์ไบต์พอดี 5,242,879/880/881 · PNG · GIF · ไฟล์ข้อความ) ไม่ commit ไฟล์ 5 MB |
| วันนี้ | `TODAY` = `new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Bangkok'}).format(new Date())` (รูปแบบ `YYYY-MM-DD`) |
| GIF | วิดีโอของแต่ละข้อ → `ffmpeg -sseof -20 -i v.webm -vf "fps=10,scale=960:-1:flags=lanczos" evidence/gif/TC-<id>.gif` (เก็บ ≤ 20 วินาทีท้าย ซึ่งเป็นช่วงที่ตรวจผล) · เป้าหมาย ≤ 1.3 MB ต่อไฟล์ |

**สถานะสุดท้าย** = `data-status` เป็น `OK` `WARN` `ALERT` `INVALID` หรือ `ERROR`

---

## 3. ขั้นตอนมาตรฐาน (ใช้ซ้ำในทุก Test Case)

| รหัส | ขั้นตอน (Playwright) | ผ่านเมื่อ |
|---|---|---|
| **S-RESET** | `request.post('/api/test/reset', {headers: {'X-Test-Key': 'hw-test-key'}})` | HTTP 200 body `{"ok":true}` |
| **S-PAUSE** / **S-RESUME** | `request.post('/api/test/dispatcher', {headers: {'X-Test-Key': 'hw-test-key'}, data: {paused: true}})` / `{paused: false}` | HTTP 200 body `{"paused":true}` / `{"paused":false}` |
| **S-LOGIN(u)** | `goto('/login')` → `fill(login-username, u)` → `fill(login-password, 'Hw-test-pass')` → `click(login-submit)` | URL ไม่ใช่ `/login` |
| **S-SUBMIT(ไฟล์, ด่วน)** | `goto('/submit')` → `setInputFiles(submit-files, [...])` → ถ้าด่วน `check(submit-urgent)` → `click(submit-send)` พร้อม `waitForResponse(POST /api/submit)` | เก็บ HTTP code และ header ของคำตอบไว้ตรวจ |
| **S-API-SUBMIT(u, ไฟล์, ด่วน)** | ส่ง multipart ไป `POST /api/submit` ด้วย `APIRequestContext` ที่ล็อกอินเป็น `u` แล้ว (ใช้ตอนต้องส่งหลายชุด เพื่อให้วิดีโอสั้น) | เก็บ HTTP code และ header |
| **S-WAIT(k)** | `goto('/results')` แล้ว reload ทุก 1 วินาที จนมี `result-row` ที่ได้สถานะสุดท้ายครบ `k` แถว · timeout 60 วินาที | ครบ `k` แถวภายใน 60 วินาที |
| **S-ROW(ชื่อไฟล์)** | `locator('[data-testid="result-row"][data-item="<ชื่อไฟล์>"]')` | มี 1 แถว |
| **S-RULE(ไฟล์)** | เงื่อนไขก่อน: `AI_MODE=mock` · ระบบเปิดแล้ว → S-RESET → S-LOGIN(`staff1`) → S-SUBMIT(`[ไฟล์]`, ไม่ด่วน) → S-WAIT(k = จำนวนไฟล์) → S-ROW ของแต่ละไฟล์ → อ่าน `data-status` · `data-original-status` · ค่า `P` `NH` `NM` `NV` ในแถว | ตามคอลัมน์ "ผลที่คาด" |

---

## 4. Test Case (57 ข้อ)

ความสำคัญ: **P1** = ตรงกับรายการ V ของผู้สอน หรือ Test Case ขั้นต่ำของโจทย์ · **P2** = ข้อกำหนดอื่นใน FR/BR · **P3** = ตรวจไฟล์ผลของระยะ B/C  
เครื่องหมาย **⭐ ขั้นต่ำ §9** = Test Case ขั้นต่ำของ `problems/07_sitegate.md` หัวข้อ 9 (คงรหัสและเจตนาเดิม)

### 4.1 ระบบ · ล็อกอิน · Test API (4 ข้อ)

#### TC-AUTH-1 · ล็อกอินครบ 4 บัญชีและไปหน้าหลักตามบทบาท
- **อ้างอิง:** FR-01 · FR-11 · G12 · US-01 · V1
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET · ยังไม่ล็อกอิน
- **ขั้นตอน:** สำหรับแต่ละบัญชี `staff1` `staff2` `reviewer1` `admin1`: S-LOGIN(u) → อ่าน URL และ `build-stamp` → `request.post('/api/auth/logout')`
- **ผลที่คาด:** `staff1`/`staff2` → URL `/submit` · `reviewer1` → `/results` · `admin1` → `/telemetry` · ทุกหน้ามี `build-stamp` ที่มองเห็นได้ · `GET /api/auth/me` หลังล็อกอิน = HTTP 200 และมีชื่อผู้ใช้ตรงกับที่ล็อกอิน
- **ความสำคัญ:** P1 · **GIF:** `evidence/gif/TC-AUTH-1.gif`

#### TC-AUTH-2 · รหัสผิด · cookie · ออกจากระบบ
- **อ้างอิง:** FR-01 · FR-10 · US-01 · NFR-05 · V1
- **เงื่อนไขก่อน:** `AI_MODE=mock` · ยังไม่ล็อกอิน
- **ขั้นตอน:** (1) `/login` กรอก `staff1` + `wrong-pass` → `login-submit` (2) กรอก `nobody` + `Hw-test-pass` → `login-submit` (3) S-LOGIN(`staff1`) → อ่าน `context.cookies()` (4) `POST /api/auth/logout` → `GET /api/auth/me` → `goto('/results')` (5) ส่ง cookie เดิมก่อน logout ซ้ำจาก context ใหม่: `GET /api/auth/me` · `GET /api/results` · `POST /api/submit` · `GET /results`
- **ผลที่คาด:** (1)(2) `login-error` มองเห็นได้ · URL ยังเป็น `/login` · ไม่มี session cookie · `GET /api/auth/me` = **401** (3) session cookie มี `httpOnly: true` และ `sameSite: 'Lax'` (4) `/api/auth/me` = **401** · `/results` พากลับ `/login` (5) ทั้ง 3 API = **401** และ `/results` redirect ไป `/login` (DESIGN ตาราง `SESSIONS`: logout ลบ session ฝั่งเซิร์ฟเวอร์)
- **ความสำคัญ:** P1 · **GIF:** `evidence/gif/TC-AUTH-2.gif`

#### TC-SYS-1 · `/api/health` และ `build-stamp` ทุกหน้า
- **อ้างอิง:** FR-11 · NFR-04 · V1
- **เงื่อนไขก่อน:** `AI_MODE=mock` · `docker compose up -d --build` จบแล้ว
- **ขั้นตอน:** (1) จับเวลาตั้งแต่คำสั่ง `up` จบ แล้วเรียก `GET /api/health` ทุก 5 วินาที (2) เปิด `/login` → S-LOGIN แต่ละบทบาทแล้วเปิดหน้าที่เข้าได้ (`/submit` `/results` `/report` `/telemetry`) อ่านข้อความ `build-stamp`
- **ผลที่คาด:** (1) HTTP **200** body `{"status":"ok"}` ภายใน **600 วินาที** (2) ทั้ง 5 หน้า `build-stamp` ตรง regex `hw-21a-[a-z0-9]{6}` · มีคำว่า `mock` · มี commit แบบสั้น `[0-9a-f]{7}` · มีเวลา UTC ต่างจากนาฬิกาเครื่องทดสอบไม่เกิน **120 วินาที**
- **ความสำคัญ:** P1 · **GIF:** `evidence/gif/TC-SYS-1.gif`

#### TC-TAPI-1 · Test API ต้องมี `X-Test-Key`
- **อ้างอิง:** FR-12 · NFR-05
- **เงื่อนไขก่อน:** `ENABLE_TEST_API=1`
- **ขั้นตอน:** `POST /api/test/reset` (ก) ไม่มี header (ข) `X-Test-Key: wrong` (ค) `X-Test-Key: hw-test-key` · `POST /api/test/dispatcher` body `{"paused":true}` แล้ว `{"paused":false}` ด้วย key ที่ถูก
- **ผลที่คาด:** (ก)(ข) **403** · (ค) **200** `{"ok":true}` · dispatcher ตอบ **200** `{"paused":true}` แล้ว `{"paused":false}`
- **ความสำคัญ:** P2 · **GIF:** `evidence/gif/TC-TAPI-1.gif`

### 4.2 R1–R4 · G7 · รูปแบบจำลอง (21 ข้อ · 18 ข้อขั้นต่ำ + 3 ข้อเพิ่ม)

ทุกข้อในตารางนี้: **เงื่อนไขก่อน** `AI_MODE=mock` · บัญชี `staff1` · **ขั้นตอน** S-RULE(ไฟล์ในคอลัมน์ "ไฟล์") · ไฟล์ทั้งหมดเป็น JPEG 640 × 640 ชื่อตามรูปแบบจำลอง `p<P>_nh<NH>_nm<NM>_nv<NV>` ของ TEST-DATA หัวข้อ 2 · ทุกแถวที่ได้ผลต้องมี `data-original-status` = `data-status` และ `data-attempts="1"`

| รหัส | ชื่อ | อ้างอิง | ไฟล์ (ขั้นตอน S-RULE) | ผลที่คาด | ความสำคัญ | GIF |
|---|---|---|---|---|---|---|
| **TC-R1-1** | ⭐ ขั้นต่ำ §9 · R1 ต่ำกว่าเส้น NH = 0 | FR-05 · FR-06 · R1 · US-08 · V2 | `p5_nh0_nm0_nv0_r1.jpg` | `data-status="OK"` · แถวแสดง 5 · 0 · 0 · 0 | P1 | `evidence/gif/TC-R1-1.gif` |
| **TC-R1-2** | ⭐ ขั้นต่ำ §9 · R1 เท่ากับเส้น NH = 1 | FR-05 · R1 · US-08 · V2 | `p5_nh1_nm0_nv0.jpg` | `data-status="ALERT"` · 5 · 1 · 0 · 0 | P1 | `evidence/gif/TC-R1-2.gif` |
| **TC-R1-3** | ⭐ ขั้นต่ำ §9 · R1 สูงกว่าเส้น NH = 2 | FR-05 · R1 · US-08 · V2 | `p5_nh2_nm0_nv0.jpg` | `data-status="ALERT"` · 5 · 2 · 0 · 0 | P1 | `evidence/gif/TC-R1-3.gif` |
| **TC-R2-1** | ⭐ ขั้นต่ำ §9 · R2 NM = 0 (ต่ำกว่าเส้น NM = 1) | FR-05 · R2 · US-09 · V3 | `p5_nh0_nm0_nv0_r2.jpg` | `data-status="OK"` · 5 · 0 · 0 · 0 | P1 | `evidence/gif/TC-R2-1.gif` |
| **TC-R2-2** | ⭐ ขั้นต่ำ §9 · R2 NM = 1 (เท่ากับเส้น 1 / ต่ำกว่าเส้น 2) | FR-05 · R2 · US-09 · V3 | `p5_nh0_nm1_nv0.jpg` | `data-status="WARN"` · 5 · 0 · 1 · 0 | P1 | `evidence/gif/TC-R2-2.gif` |
| **TC-R2-3** | ⭐ ขั้นต่ำ §9 · R2 NM = 2 (สูงกว่าเส้น 1 / เท่ากับเส้น 2) | FR-05 · R2 · US-09 · V3 | `p5_nh0_nm2_nv0.jpg` | `data-status="ALERT"` · 5 · 0 · 2 · 0 | P1 | `evidence/gif/TC-R2-3.gif` |
| **TC-R2-4** | ⭐ ขั้นต่ำ §9 · R2 NM = 3 (สูงกว่าเส้น 2) | FR-05 · R2 · US-09 · V3 | `p5_nh0_nm3_nv0.jpg` | `data-status="ALERT"` · 5 · 0 · 3 · 0 | P1 | `evidence/gif/TC-R2-4.gif` |
| **TC-R3-1** | ⭐ ขั้นต่ำ §9 · R3 P = 4 NV = 1 (25% · 100 ≤ 200) | FR-05 · R3 · US-10 · V4 | `p4_nh0_nm0_nv1.jpg` | `data-status="WARN"` · 4 · 0 · 0 · 1 | P1 | `evidence/gif/TC-R3-1.gif` |
| **TC-R3-2** | ⭐ ขั้นต่ำ §9 · R3 P = 4 NV = 2 (50% พอดี · 200 ≤ 200) | FR-05 · R3 · US-10 · V4 | `p4_nh0_nm0_nv2.jpg` | `data-status="WARN"` · 4 · 0 · 0 · 2 | P1 | `evidence/gif/TC-R3-2.gif` |
| **TC-R3-3** | ⭐ ขั้นต่ำ §9 · R3 P = 4 NV = 3 (75% · 300 > 200) | FR-05 · R3 · US-10 · V4 | `p4_nh0_nm0_nv3.jpg` | `data-status="ALERT"` · 4 · 0 · 0 · 3 | P1 | `evidence/gif/TC-R3-3.gif` |
| **TC-R4-1** | ⭐ ขั้นต่ำ §9 · R4 P = 0 (ต่ำกว่าเส้น P = 1) | FR-05 · R4 · US-11 · V5 | `p0_nh0_nm0_nv0.jpg` | `data-status="INVALID"` · 0 · 0 · 0 · 0 | P1 | `evidence/gif/TC-R4-1.gif` |
| **TC-R4-2** | ⭐ ขั้นต่ำ §9 · R4 P = 1 (เท่ากับเส้น P = 1) | FR-05 · R4 · US-11 · V5 | `p1_nh0_nm0_nv0.jpg` | `data-status="OK"` · 1 · 0 · 0 · 0 | P1 | `evidence/gif/TC-R4-2.gif` |
| **TC-R4-3** | ⭐ ขั้นต่ำ §9 · R4 P = 2 (สูงกว่าเส้น P = 1) | FR-05 · R4 · US-11 · V5 | `p2_nh0_nm0_nv0.jpg` | `data-status="OK"` · 2 · 0 · 0 · 0 | P1 | `evidence/gif/TC-R4-3.gif` |
| **TC-R4-4** | ⭐ ขั้นต่ำ §9 · R4 P = 15 (ต่ำกว่าเส้น P = 16) | FR-05 · R4 · US-11 · V5 | `p15_nh0_nm0_nv0.jpg` | `data-status="OK"` · 15 · 0 · 0 · 0 | P1 | `evidence/gif/TC-R4-4.gif` |
| **TC-R4-5** | ⭐ ขั้นต่ำ §9 · R4 P = 16 (เท่ากับเส้น P = 16) | FR-05 · R4 · US-11 · V5 | `p16_nh0_nm0_nv0.jpg` | `data-status="INVALID"` · 16 · 0 · 0 · 0 | P1 | `evidence/gif/TC-R4-5.gif` |
| **TC-R4-6** | ⭐ ขั้นต่ำ §9 · R4 P = 17 (สูงกว่าเส้น P = 16) | FR-05 · R4 · US-11 · V5 | `p17_nh0_nm0_nv0.jpg` | `data-status="INVALID"` · 17 · 0 · 0 · 0 | P1 | `evidence/gif/TC-R4-6.gif` |
| **TC-PRI-1** | ⭐ ขั้นต่ำ §9 · G7 R4 + R1 ชนกัน | FR-05 · G7 · R4 · R1 · US-11 · V6 | `p16_nh1_nm0_nv0.jpg` | `data-status="INVALID"` (ไม่ใช่ `ALERT`) · 16 · 1 · 0 · 0 | P1 | `evidence/gif/TC-PRI-1.gif` |
| **TC-MOCK-1** | ⭐ ขั้นต่ำ §9 · ชื่อไฟล์ไม่ตรงรูปแบบ → ค่าตั้งต้น | FR-12 · FR-05 · R4 · US-22 · V1 | `gate.jpg` | `data-status="OK"` · แถวแสดง 3 · 0 · 0 · 0 (ค่าตั้งต้น `p3_nh0_nm0_nv0`) | P1 | `evidence/gif/TC-MOCK-1.gif` |
| **TC-PRI-2** | G7 ชนกัน 4 แบบในชุดเดียว (TEST-DATA TC-PRI-2 ถึง TC-PRI-5) | FR-05 · G7 · R2 · R3 · R4 · R1 · US-11 · V6 | `p5_nh0_nm1_nv3.jpg` · `p0_nh0_nm0_nv1.jpg` · `p5_nh1_nm1_nv1.jpg` · `p15_nh0_nm1_nv0.jpg` | ตามลำดับ `ALERT` (WARN ของ R2 แพ้ ALERT ของ R3 · 300 > 250) · `INVALID` (AS-3) · `ALERT` · `WARN` | P1 | `evidence/gif/TC-PRI-2.gif` |
| **TC-R3-4** | R3 ที่ P เล็ก (TEST-DATA TC-R3-4 · TC-R3-5) | FR-05 · R3 · US-10 | `p1_nh0_nm0_nv1.jpg` · `p2_nh0_nm0_nv1.jpg` | `ALERT` (100 > 50) · `WARN` (100 ≤ 100) | P2 | `evidence/gif/TC-R3-4.gif` |
| **TC-MOCK-2** | ชื่อมีข้อความต่อท้าย และค่าเกิน 999 (TEST-DATA TC-MOCK-2 · TC-MOCK-3) | FR-12 · FR-06 · R2 · R3 · US-22 | `p6_nh0_nm1_nv3_a.jpg` · `p1000_nh0_nm0_nv0.jpg` | `WARN` แถวแสดง 6 · 0 · 1 · 3 (300 ≤ 300) · `OK` แถวแสดง 3 · 0 · 0 · 0 (AS-2) | P2 | `evidence/gif/TC-MOCK-2.gif` |

### 4.3 G1–G3 · การส่งงาน (5 ข้อ)

#### TC-G1-1 · ชุดปกติ 0 และ 31 รายการถูกปฏิเสธทั้งชุด
- **อ้างอิง:** FR-02 · G1 · US-02 · V7
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET · S-LOGIN(`staff1`)
- **ขั้นตอน:** (1) `/submit` ไม่เลือกไฟล์ → `click(submit-send)` (2) `S-API-SUBMIT(staff1, [], ไม่ด่วน)` (3) S-SUBMIT(`p5_nh0_nm0_nv0_01.jpg` … `_31.jpg` = 31 ไฟล์) (4) `goto('/results')` นับ `result-row`
- **ผลที่คาด:** (1) `submit-error` มองเห็นได้ (หรือ `submit-send` ถูก disable) (2) HTTP **400** (3) HTTP **400** · `submit-error` มองเห็นได้ (4) `result-row` = **0** แถว
- **ความสำคัญ:** P1 · **GIF:** `evidence/gif/TC-G1-1.gif`

#### TC-G1-2 · ชุดปกติ 30 รายการรับ · Outbox · เสร็จภายใน 60 วินาที
- **อ้างอิง:** FR-02 · FR-03 · G1 · US-02 · NFR-04 · V7
- **เงื่อนไขก่อน:** `AI_MODE=mock` · `MOCK_DELAY_MS=200` · S-RESET · S-LOGIN(`staff1`)
- **ขั้นตอน:** S-PAUSE → S-SUBMIT(`p5_nh0_nm0_nv0_01.jpg` … `_30.jpg`) → `goto('/results')` อ่านทุกแถว → จับเวลา → S-RESUME → S-WAIT(30)
- **ผลที่คาด:** HTTP **201** · ก่อน RESUME: `result-row` **30** แถว ทุกแถว `data-status="QUEUED"` · `data-attempts="0"` · `data-seq=""` · `data-urgent="false"` · `data-unit="U1"` · หลัง RESUME: ครบ 30 แถว `data-status="OK"` ภายใน **60 วินาที** · `data-seq` เป็นเลข 1–30 ไม่ซ้ำ
- **ความสำคัญ:** P1 · **GIF:** `evidence/gif/TC-G1-2.gif`

#### TC-G2-1 · ขนาดไฟล์ 5,242,879 / 5,242,880 / 5,242,881 ไบต์
- **อ้างอิง:** FR-02 · G2 · US-03 · V7
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET · S-LOGIN(`staff1`) · ไฟล์ไบต์พอดีจาก `make_fixtures.py`
- **ขั้นตอน:** ส่ง 3 ชุดแยกกัน ชุดละ 2 ไฟล์: (ก) `p5_nh0_nm0_nv0_sz79.jpg` + `p5_nh0_nm0_nv0_01.jpg` (ข) `p5_nh0_nm0_nv0_sz80.jpg` + `p5_nh0_nm0_nv0_02.jpg` (ค) `p5_nh0_nm0_nv0_sz81.jpg` + `p5_nh0_nm0_nv0_03.jpg` → S-WAIT(4)
- **ผลที่คาด:** (ก) **201** (ข) **201** (ค) **400** + `submit-error` · `result-row` รวม **4** แถว ทุกแถว `OK` · ไม่มีแถว `data-item` = `p5_nh0_nm0_nv0_sz81.jpg` และ `p5_nh0_nm0_nv0_03.jpg` (ไฟล์ปกติที่มากับชุดผิดก็ไม่ถูกบันทึก)
- **ความสำคัญ:** P1 · **GIF:** `evidence/gif/TC-G2-1.gif`

#### TC-G2-2 · ชนิดไฟล์ PNG รับ · ไฟล์ปลอมและ GIF ปฏิเสธทั้งชุด
- **อ้างอิง:** FR-02 · G2 · US-03
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET · S-LOGIN(`staff1`)
- **ขั้นตอน:** (ก) S-SUBMIT(`p5_nh0_nm0_nv0_png.png`) (ข) S-SUBMIT(`p5_nh0_nm0_nv0_fake.jpg` (ข้อความ `not an image`) + `p5_nh0_nm0_nv0_04.jpg`) (ค) S-SUBMIT(`p5_nh0_nm0_nv0.gif`) → S-WAIT(1)
- **ผลที่คาด:** (ก) **201** → แถว `OK` (ข) **400** + `submit-error` (ค) **400** + `submit-error` · `result-row` รวม **1** แถว
- **ความสำคัญ:** P2 · **GIF:** `evidence/gif/TC-G2-2.gif`

#### TC-G3-1 · ชุดด่วน 4 / 5 รับ · 6 ปฏิเสธ · `data-urgent`
- **อ้างอิง:** FR-02 · FR-03 · G3 · US-04 · V8
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET · S-LOGIN(`staff1`)
- **ขั้นตอน:** S-SUBMIT ด่วน (ก) `p5_nh0_nm0_nv0_u01..u04.jpg` (4) (ข) `_u05..u09.jpg` (5) (ค) `_u10..u15.jpg` (6) → S-WAIT(9)
- **ผลที่คาด:** (ก) **201** (ข) **201** (ค) **400** + `submit-error` · `result-row` รวม **9** แถว ทุกแถว `data-urgent="true"` · ไม่มีแถว `u10`–`u15`
- **ความสำคัญ:** P1 · **GIF:** `evidence/gif/TC-G3-1.gif`

### 4.4 G4–G5 · Dispatcher (4 ข้อ)

#### TC-G4-1 · ลำดับ 4 : 1 ด่วนติดกัน 3 / 4 (V9)
- **อ้างอิง:** FR-04 · FR-03 · G4 · US-05 · V9
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET (`next_seq = 0`) · S-LOGIN(`staff1`)
- **ขั้นตอน:** S-PAUSE → S-SUBMIT ปกติ `p5_nh0_nm0_nv0_n01..n10.jpg` → S-SUBMIT ด่วน `_u01..u05.jpg` → S-SUBMIT ด่วน `_u06..u10.jpg` → S-RESUME → S-WAIT(20) → เรียงแถวตาม `data-seq`
- **ผลที่คาด:** `data-seq` 1–4 = u01–u04 · **5 = n01** · 6–9 = u05–u08 · **10 = n02** · 11–12 = u09–u10 · 13–20 = n03–n10 · ด่วนติดกัน 3 แล้วรายการถัดไป (seq 4) เป็นด่วน · ด่วนติดกัน 4 แล้วถัดไป (seq 5 และ 10) เป็นปกติ · ด่วนทั้ง 10 มี seq < 13 · ไม่มีช่วงใดที่ด่วนติดกันเกิน **4** ขณะยังมีปกติ `QUEUED`
- **ความสำคัญ:** P1 · **GIF:** `evidence/gif/TC-G4-1.gif`

#### TC-G4-2 · ไม่มีปกติรอ → ด่วนติดกันได้เกิน 4
- **อ้างอิง:** FR-04 · G4 · US-05
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET · S-LOGIN(`staff1`)
- **ขั้นตอน:** S-PAUSE → S-SUBMIT ด่วน `p5_nh0_nm0_nv0_u01..u05.jpg` → S-SUBMIT ด่วน `_u06.jpg` → S-RESUME → S-WAIT(6)
- **ผลที่คาด:** `data-seq` 1–6 = u01–u06 ตามลำดับ · ทุกแถว `data-urgent="true"` · `OK`
- **ความสำคัญ:** P2 · **GIF:** `evidence/gif/TC-G4-2.gif`

#### TC-G5-1 · `fail2` ล้มเหลว 2 ครั้งแล้วสำเร็จ · `poison` ล้มเหลว 3 ครั้ง → ERROR (V10)
- **อ้างอิง:** FR-04 · FR-12 · G5 · US-07 · V10
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET · S-LOGIN(`staff1`)
- **ขั้นตอน:** S-SUBMIT(`p5_nh0_nm0_nv0_ok.jpg` · `p5_nh1_nm0_nv0_fail2.jpg` · `p5_nh0_nm0_nv0_poison.jpg`) → S-WAIT(3)
- **ผลที่คาด:** `ok` → `OK` · `data-attempts="1"` · `fail2` → `ALERT` (ผลตามชื่อ) · `data-attempts="3"` · `poison` → `data-status="ERROR"` · `data-original-status="ERROR"` · `data-attempts="3"` · `hw/app/logs/nginx_access.log` ตั้งแต่เวลาเริ่ม: คำขอของ `fail2` มีสถานะ `500` `500` `200` ตามลำดับ และของ `poison` มี `500` 3 บรรทัดพอดี (ไม่มีครั้งที่ 4) · แถวที่สำเร็จมี `data-request-id` ตรง `^[0-9a-f]{32}$` และ `data-upstream` ลงท้าย `:8101` หรือ `:8201`
- **ความสำคัญ:** P1 · **GIF:** `evidence/gif/TC-G5-1.gif`

#### TC-G5-2 · ไม่มีครั้งที่ 4 (นับจากล็อก NGINX) และส่งรายการ ERROR ใหม่ได้
- **อ้างอิง:** FR-04 · G5 · US-07 · NFR-06
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET · S-LOGIN(`staff1`) · อ่านจำนวนบรรทัดของ `hw/app/logs/nginx_access.log` ไว้เป็น `L0`
- **ขั้นตอน:** S-SUBMIT(`p5_nh0_nm0_nv0_poison.jpg`) → S-WAIT(1) → รอเพิ่ม 5 วินาที → นับบรรทัดใหม่ → S-SUBMIT(`p5_nh0_nm0_nv0_poison.jpg`) อีกครั้ง → S-WAIT(2)
- **ผลที่คาด:** หลังส่งครั้งแรก บรรทัดใหม่ในล็อก = **3** พอดี ทุกบรรทัดช่องที่ 6 (`$status`) = `500` ช่องที่ 8 = `/v1/detect` ช่องที่ 9 = `hw-21a-49ym0p` · ส่งซ้ำได้ HTTP **201** · มี `result-row` `data-item="p5_nh0_nm0_nv0_poison.jpg"` **2** แถว ทั้งคู่ `ERROR` `data-attempts="3"` · บรรทัดใหม่รวม = **6**
- **ความสำคัญ:** P2 · **GIF:** `evidence/gif/TC-G5-2.gif`

### 4.5 G6 · เพดาน 429 · telemetry (4 ข้อ)

#### TC-G6-1 · `P_q + n` = 199 / 200 รับ · 201 → 429 `Retry-After: 60` · ด่วนยังรับ (V11)
- **อ้างอิง:** FR-02 · FR-09 · G6 · G3 · US-06 · V11
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET · S-PAUSE
- **ขั้นตอน:** S-API-SUBMIT ปกติ 6 ชุด × 30 สลับ `staff1`/`staff2` (`p5_nh0_nm0_nv0_g001..g180.jpg`) = 180 → S-API-SUBMIT(`staff1`, 19 ไฟล์ `_g181..g199`) → S-API-SUBMIT(`staff2`, `_g200`) → S-LOGIN(`staff1`) → S-SUBMIT(`_g201.jpg`) ทางหน้าเว็บ → S-SUBMIT ด่วน `_gu1..gu5.jpg` → S-LOGIN(`admin1`) อ่าน `telemetry-pending`
- **ผลที่คาด:** 180 ทุกชุด **201** · 199 → **201** · 200 → **201** · 201 → HTTP **429** header **`Retry-After: 60`** · `submit-error` มองเห็นได้ · ไม่มีแถว `_g201` · ด่วน 5 → **201** · `telemetry-pending` = **200**
- **ความสำคัญ:** P1 · **GIF:** `evidence/gif/TC-G6-1.gif`

#### TC-G6-2 · สูตร `Retry-After` ที่ 208 / 209 และการปฏิเสธไม่เพิ่มคิว
- **อ้างอิง:** FR-02 · G6 · US-06
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET · S-PAUSE · เติมคิวปกติให้ `P_q` = 200 ด้วยขั้นตอนเดียวกับ TC-G6-1 (`_g001..g200`)
- **ขั้นตอน:** S-API-SUBMIT(`staff1`, 8 ไฟล์ `_h01..h08`) → S-API-SUBMIT(`staff1`, 9 ไฟล์ `_h11..h19`) → S-LOGIN(`admin1`) อ่าน `telemetry-pending`
- **ผลที่คาด:** 8 ไฟล์ (= 208) → **429** `Retry-After: 60` · 9 ไฟล์ (= 209) → **429** `Retry-After: 120` · body JSON มี `retry_after` = 60 และ 120 ตามลำดับ · `telemetry-pending` = **200** (ไม่เพิ่ม)
- **ความสำคัญ:** P2 · **GIF:** `evidence/gif/TC-G6-2.gif`

#### TC-G6-3 · 2 ไซต์ส่งพร้อมกันตอนคิวใกล้เต็ม (advisory lock)
- **อ้างอิง:** FR-02 · G6 · US-06 · NFR-06
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET · S-PAUSE · เติมคิวปกติ 180 (`_g001..g180` ตาม TC-G6-1)
- **ขั้นตอน:** `Promise.all([S-API-SUBMIT(staff1, 20 ไฟล์ _x01..x20), S-API-SUBMIT(staff2, 20 ไฟล์ _y01..y20)])` → S-LOGIN(`admin1`) อ่าน `telemetry-pending`
- **ผลที่คาด:** ได้ **201** 1 คำขอ และ **429** 1 คำขอ (`Retry-After: 180` = ⌈20 ÷ 8⌉ × 60) · `telemetry-pending` = **200** พอดี (ไม่เกิน 200)
- **ความสำคัญ:** P2 · **GIF:** `evidence/gif/TC-G6-3.gif`

#### TC-TEL-1 · `telemetry-pending` นับเฉพาะปกติ · `upstream-row`
- **อ้างอิง:** FR-09 · G6 · US-18
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET
- **ขั้นตอน:** S-PAUSE → S-API-SUBMIT(`staff1`, ปกติ 7 ไฟล์ `p5_nh0_nm0_nv0_t1..t7.jpg`) → S-API-SUBMIT(`staff1`, ด่วน 3 ไฟล์ `_tu1..tu3`) → S-LOGIN(`admin1`) เปิด `/telemetry` → S-RESUME → reload ทุก 1 วินาทีจนรายการครบ 10 (ไม่เกิน 60 วินาที)
- **ผลที่คาด:** ก่อน RESUME `telemetry-pending` = **7** (ด่วนไม่นับ) · หลังครบ `telemetry-pending` = **0** · `upstream-row` มี `data-upstream` `data-state` `data-count` ทุกแถว · ผลรวม `data-count` = **10** · ทุกแถว `data-state="up"`
- **ความสำคัญ:** P2 · **GIF:** `evidence/gif/TC-TEL-1.gif`

### 4.6 G8 การแก้ผล · หน้า `/results` (4 ข้อ)

#### TC-G8-1 · เหตุผล 9 / 10 / 11 ตัวอักษร และ "ผ่าน" (V12)
- **อ้างอิง:** FR-07 · G8 · US-14 · V12
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET · `staff1` ส่ง `p5_nh0_nm1_nv0_ov.jpg` → S-WAIT(1) (ได้ `WARN`) · S-LOGIN(`reviewer1`)
- **ขั้นตอน:** ในแถว `ov` คลิก `override-open` → `selectOption(override-status, 'OK')` → `fill(override-reason, …)` → `click(override-submit)` ตามลำดับ: (1) `คนยืนไกลๆ` (9 code point) (2) `ผ่าน` (4) (3) `  เงาบังหมวก  ` (10 หลังตัดช่องว่าง) (4) เปิดอีกครั้ง เลือก `ALERT` เหตุผล `หมวกเห็นชัด` (11)
- **ผลที่คาด:** (1)(2) `POST /api/items/:id/override` = **400** · `override-error` มองเห็นได้ · แถวยัง `data-status="WARN"` (3) **200** · `data-status="OK"` · `data-original-status="WARN"` (4) **200** · `data-status="ALERT"` · `data-original-status="WARN"`
- **ความสำคัญ:** P1 · **GIF:** `evidence/gif/TC-G8-1.gif`

#### TC-G8-2 · ประวัติการแก้เพิ่มอย่างเดียว · ผู้ส่งงานไม่เห็นปุ่มแก้
- **อ้างอิง:** FR-07 · FR-10 · G8 · G12 · US-14 · V12
- **เงื่อนไขก่อน:** สถานะท้าย TC-G8-1 (ทำขั้นตอน TC-G8-1 (3)(4) ซ้ำหลัง S-RESET)
- **ขั้นตอน:** (1) `reviewer1` เปิด `/results` อ่านประวัติการแก้ในแถว `ov` (2) S-LOGIN(`staff1`) เปิด `/results` นับ `override-open` (3) `staff1` เรียก `POST /api/items/<id ของ ov>/override` body `{"status":"OK","reason":"ทดสอบสิทธิ์ผู้ส่งงาน"}`
- **ผลที่คาด:** (1) ประวัติ **2** รายการ เรียงตามเวลา: `WARN → OK` และ `OK → ALERT` ทั้งคู่ผู้แก้ `reviewer1` มีเวลาและเหตุผลตรงกับที่กรอก (2) `override-open` = **0** ปุ่ม (3) **403** · แถวยัง `data-status="ALERT"`
- **ความสำคัญ:** P1 · **GIF:** `evidence/gif/TC-G8-2.gif`

#### TC-RES-1 · `/results` ≥ 300 แถวในหน้าเดียว ใหม่อยู่บน
- **อ้างอิง:** FR-06 · US-12 · NFR-08
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET
- **ขั้นตอน:** S-API-SUBMIT(`staff1`) 10 ชุด × 30 (`p5_nh0_nm0_nv0_r001..r300.jpg`) โดยรอชุดก่อนได้สถานะสุดท้ายครบก่อนส่งชุดถัดไป (ไม่ชนเพดาน G6) → S-LOGIN(`staff1`) → `goto('/results')` → เลื่อนลงล่างสุด
- **ผลที่คาด:** `result-row` = **300** แถวในหน้าเดียว · ไม่มีตัวแบ่งหน้า · แถวแรกเป็นไฟล์ในชุดสุดท้าย (`r271`–`r300`) · แถวสุดท้ายเป็นไฟล์ในชุดแรก (`r001`–`r030`)
- **ความสำคัญ:** P2 · **GIF:** `evidence/gif/TC-RES-1.gif`

#### TC-RES-2 · แอตทริบิวต์ของ `result-row` ก่อนและหลังถูกหยิบ
- **อ้างอิง:** FR-06 · FR-03 · FR-04 · US-12 · US-22
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET · S-LOGIN(`staff1`)
- **ขั้นตอน:** S-PAUSE → S-SUBMIT(`p5_nh0_nm0_nv0_q1.jpg` · `p5_nh0_nm0_nv0_q2.jpg`) → อ่านแถว → S-RESUME → S-WAIT(2) → อ่านแถว
- **ผลที่คาด:** ก่อน: ทั้ง 2 แถว `data-unit="U1"` · `data-urgent="false"` · `data-status="QUEUED"` · `data-seq=""` · `data-attempts="0"` · `data-upstream=""` · `data-request-id=""` · หลัง: `q1` `data-seq="1"` · `q2` `data-seq="2"` · `data-attempts="1"` · `data-status="OK"` = `data-original-status` · `data-upstream` ลงท้าย `:8101` หรือ `:8201` · `data-request-id` ตรง `^[0-9a-f]{32}$` · แถวแสดง 5 · 0 · 0 · 0
- **ความสำคัญ:** P2 · **GIF:** `evidence/gif/TC-RES-2.gif`

### 4.7 G9–G11 · รายงานรายวันและ CSV (6 ข้อ)

ทุกข้อ: หลังรายการได้สถานะสุดท้าย → S-LOGIN(`reviewer1`) → `goto('/report')` (วันที่ = `TODAY`) → อ่าน `report-row[data-unit=…]`

#### TC-G9-1 · ตัวหาร 0 → `NA` (มีแต่ INVALID และ ERROR)
- **อ้างอิง:** FR-08 · G9 · G10 · US-15 · V13
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET · S-LOGIN(`staff1`)
- **ขั้นตอน:** S-SUBMIT(`p0_nh0_nm0_nv0.jpg` · `p5_nh0_nm0_nv0_poison.jpg`) → S-WAIT(2) → เปิด `/report` ด้วย `reviewer1`
- **ผลที่คาด:** แถว `U1`: `data-ok-rate="NA"` · `data-alert="none"` · `data-total="2"` · `data-n-ok="0"` · `data-n-invalid="1"` · `data-n-error="1"`
- **ความสำคัญ:** P1 · **GIF:** `evidence/gif/TC-G9-1.gif`

#### TC-G9-2 · ปัดครึ่งขึ้น 6.25 → 6.3 และ 66.66… → 66.7
- **อ้างอิง:** FR-08 · G9 · G10 · US-15 · V13
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET
- **ขั้นตอน:** `staff1` S-SUBMIT(`p5_nh0_nm0_nv0_k01.jpg` + `p5_nh0_nm1_nv0_w01..w15.jpg`) → `staff2` S-SUBMIT(`p5_nh0_nm0_nv0_k02.jpg` · `_k03.jpg` · `p5_nh0_nm1_nv0_w16.jpg`) → รอครบ 19 → `/report`
- **ผลที่คาด:** `U1`: `data-ok-rate="6.3"` · `data-total="16"` · `data-n-ok="1"` · `data-n-warn="15"` · `data-alert="red"` · `U2`: `data-ok-rate="66.7"` · `data-total="3"` · `data-alert="red"`
- **ความสำคัญ:** P2 · **GIF:** `evidence/gif/TC-G9-2.gif`

#### TC-G9-3 · ไม่นับ INVALID/ERROR · รายงานเปลี่ยนตามการแก้ผล
- **อ้างอิง:** FR-08 · FR-07 · G9 · G10 · G8 · US-15 · V13
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET
- **ขั้นตอน:** `staff1` S-SUBMIT 12 ไฟล์: `p5_nh0_nm0_nv0_o01..o09.jpg` · `p5_nh0_nm1_nv0_ov.jpg` · `p0_nh0_nm0_nv0.jpg` · `p5_nh0_nm0_nv0_poison.jpg` → S-WAIT(12) → `/report` → `reviewer1` แก้แถว `ov` เป็น `OK` เหตุผล `หมวกเห็นชัด` → `/report` อีกครั้ง
- **ผลที่คาด:** ก่อนแก้ `U1`: `data-ok-rate="90.0"` · `data-alert="none"` · `data-total="12"` · ok 9 · warn 1 · invalid 1 · error 1 · หลังแก้: `data-ok-rate="100.0"` · `data-total="12"` · `data-n-ok="10"` · `data-n-warn="0"`
- **ความสำคัญ:** P1 · **GIF:** `evidence/gif/TC-G9-3.gif`

#### TC-G10-1 · สีแดงที่ 89.9 / 90.0 / 90.1
- **อ้างอิง:** FR-08 · G10 · G9 · US-16 · V13
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET
- **ขั้นตอน:** (ก) S-API-SUBMIT(`staff1`) OK 80 (`p5_nh0_nm0_nv0_a01..a80`) + WARN 9 (`p5_nh0_nm1_nv0_b01..b09`) เป็น 3 ชุด (30 · 30 · 29) (ค) S-API-SUBMIT(`staff2`) OK 91 (`_c01..c91`) + WARN 10 (`p5_nh0_nm1_nv0_d01..d10`) เป็น 4 ชุด (30 · 30 · 30 · 11) · รอแต่ละชุดได้สถานะสุดท้ายก่อนส่งชุดถัดไป → `/report` → S-RESET → (ข) `staff1` OK 9 (`_e01..e09`) + WARN 1 (`p5_nh0_nm1_nv0_f01`) → `/report`
- **ผลที่คาด:** (ก) `U1` `data-ok-rate="89.9"` · **`data-alert="red"`** · total 89 (ค) `U2` `data-ok-rate="90.1"` · `data-alert="none"` · total 101 (ข) `U1` `data-ok-rate="90.0"` · `data-alert="none"` · total 10
- **ความสำคัญ:** P1 · **GIF:** `evidence/gif/TC-G10-1.gif`

#### TC-G11-1 · CSV คอลัมน์ตามลำดับ และตัวเลขตรงกับ `report-row`
- **อ้างอิง:** FR-08 · G11 · US-17 · V13
- **เงื่อนไขก่อน:** ทำขั้นตอน TC-G9-3 จนแก้ผลแล้ว (U1 = 100.0)
- **ขั้นตอน:** `reviewer1` `/report` → `click(report-export-csv)` พร้อม `waitForEvent('download')` → อ่านไฟล์ · และ `GET /api/report.csv?date=<TODAY>`
- **ผลที่คาด:** HTTP **200** · `Content-Type` ขึ้นต้น `text/csv` · บรรทัดแรก **`date,unit,total,ok,warn,alert,invalid,error,ok_rate`** (9 คอลัมน์ ลำดับนี้) · มี `<TODAY>,U1,12,10,0,0,1,1,100.0` และ `<TODAY>,U2,0,0,0,0,0,0,NA` · ทุกช่องตรงกับ `data-total` `data-n-*` `data-ok-rate` ของ `report-row` แถวเดียวกัน
- **ความสำคัญ:** P1 · **GIF:** `evidence/gif/TC-G11-1.gif`

#### TC-RPT-1 · `report-date` ค่าเริ่มต้นวันนี้ Asia/Bangkok และเปลี่ยนวัน
- **อ้างอิง:** FR-08 · G9 · G11 · US-15
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET · `staff1` ส่ง `p5_nh0_nm0_nv0_01.jpg` → S-WAIT(1)
- **ขั้นตอน:** `reviewer1` `/report` อ่านค่า `report-date` → `fill(report-date, <TODAY − 1 วัน>)` → อ่าน `report-row` → `GET /api/report.csv?date=<TODAY − 1 วัน>`
- **ผลที่คาด:** ค่าเริ่มต้น = `TODAY` · `report-row` = **2** แถว (U1 · U2) · วันนี้ U1 total 1 ok_rate `100.0` · วันก่อน: ทั้ง 2 แถว `data-total="0"` · `data-ok-rate="NA"` · `data-alert="none"` · CSV = **3** บรรทัด (หัว + U1 + U2) ตัวเลขเป็น 0 และ `NA`
- **ความสำคัญ:** P2 · **GIF:** `evidence/gif/TC-RPT-1.gif`

### 4.8 G12 · สิทธิ์ (3 ข้อ)

#### TC-G12-1 · ผู้ส่งงานเห็นเฉพาะไซต์ตัวเอง · ผู้ตรวจทานเห็นทั้ง 2 ไซต์ (V14)
- **อ้างอิง:** FR-06 · FR-10 · G12 · US-12 · US-13 · V14
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET · `staff1` ส่ง `p5_nh0_nm0_nv0_s1.jpg` · `staff2` ส่ง `p5_nh0_nm0_nv0_s2.jpg` · รอครบ 2
- **ขั้นตอน:** S-LOGIN แต่ละบัญชี `staff1` `staff2` `reviewer1` → `/results` → นับแถวตาม `data-unit` และนับ `override-open`
- **ผลที่คาด:** `staff1`: U1 = 1 · U2 = 0 · `override-open` = 0 · `staff2`: U2 = 1 · **U1 = 0** · `override-open` = 0 · `reviewer1`: U1 = 1 · U2 = 1 · `override-open` = **2**
- **ความสำคัญ:** P1 · **GIF:** `evidence/gif/TC-G12-1.gif`

#### TC-G12-2 · สิทธิ์เข้าหน้าเว็บ
- **อ้างอิง:** FR-10 · G12 · US-18 · V14
- **เงื่อนไขก่อน:** `AI_MODE=mock`
- **ขั้นตอน:** `goto` แต่ละเส้นทางตามตาราง แล้วอ่าน URL สุดท้ายและ HTTP code ของเอกสารหลัก: ไม่ล็อกอิน → `/submit` `/results` `/report` `/telemetry` · `staff1` → `/telemetry` `/report` · `reviewer1` → `/telemetry` `/submit` · `admin1` → `/submit` `/results` `/report`
- **ผลที่คาด:** ทุกคู่ในขั้นตอน = ถูกพากลับ `/login` **หรือ** HTTP **403** · คู่ที่เข้าได้ (`staff1` `/submit` · `reviewer1` `/report` · `admin1` `/telemetry`) = **200** และเห็น `submit-files` / `report-row` / `telemetry-pending`
- **ความสำคัญ:** P1 · **GIF:** `evidence/gif/TC-G12-2.gif`

#### TC-G12-3 · สิทธิ์เรียก API
- **อ้างอิง:** FR-10 · FR-02 · FR-07 · G12 · G8 · US-14 · US-18 · V14
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET · `staff1` ส่ง `p5_nh0_nm1_nv0_ov.jpg` → S-WAIT(1) จด `id` ของแถว
- **ขั้นตอน:** เรียก API ตามตาราง: ไม่มี cookie → `POST /api/submit` · `POST /api/items/<id>/override` · `GET /api/report.csv` · `admin1` → `POST /api/submit` (1 ไฟล์ `p5_nh0_nm0_nv0_ad.jpg`) · `POST /api/items/<id>/override` · `reviewer1` → `POST /api/submit` · `staff2` → `POST /api/items/<id>/override` · `staff1` → `GET /api/report.csv` (body override ทุกครั้ง `{"status":"OK","reason":"ทดสอบสิทธิ์การแก้ผล"}`)
- **ผลที่คาด:** ไม่มี cookie = **401** ทั้ง 3 · ที่เหลือ = **403** ทุกคำขอ · `result-row` ยังมี **1** แถว (ไม่มี `ad`) · แถว `ov` ยัง `data-status="WARN"`
- **ความสำคัญ:** P1 · **GIF:** `evidence/gif/TC-G12-3.gif`

### 4.9 Load balance · Failover · API key (3 ข้อ)

#### TC-LB-1 · ส่ง 30 รายการกระจายไป 2 upstream (V15)
- **อ้างอิง:** FR-09 · FR-12 · FR-15 · US-19 · NFR-04 · NFR-06 · V15
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET · จดจำนวนบรรทัด `hw/app/logs/nginx_access.log` เป็น `L0`
- **ขั้นตอน:** S-LOGIN(`staff1`) → S-SUBMIT(`p5_nh0_nm0_nv0_lb01..lb30.jpg`) → S-WAIT(30) → S-LOGIN(`admin1`) `/telemetry` → อ่านบรรทัดล็อกใหม่
- **ผลที่คาด:** ครบ 30 แถว `OK` ภายใน **60 วินาที** · `upstream-row` = **2** แถว `data-count` > 0 ทั้งคู่ ผลรวม = **30** · `data-state="up"` · บรรทัดล็อกใหม่ `/v1/detect` สถานะ 200 = **30** มีที่อยู่ upstream ต่างกัน **2** ค่า · ทุกบรรทัดมี 9 ช่องคั่นด้วย `|` และลงท้าย `|hw-21a-49ym0p` · `data-upstream` ของ `result-row` อยู่ในชุดที่อยู่เดียวกับ `upstream-row`
- **ความสำคัญ:** P1 · **GIF:** `evidence/gif/TC-LB-1.gif`

#### TC-FO-1 · หยุด `mock-ai-1` แล้วไม่มี ERROR (V16)
- **อ้างอิง:** FR-12 · FR-15 · FR-09 · G5 · US-19 · NFR-03 · V16
- **เงื่อนไขก่อน:** `AI_MODE=mock` · S-RESET · S-LOGIN(`staff1`) · ส่ง `p5_nh0_nm0_nv0_pre01..pre10.jpg` → S-WAIT(10) (ให้มี `upstream-row` ทั้ง 2 ตัว)
- **ขั้นตอน:** `docker compose stop mock-ai-1` (child_process ใน `hw/app`) → รอ **10 วินาที** → S-SUBMIT(`p5_nh0_nm0_nv0_fo01..fo20.jpg`) → S-WAIT(30) → S-LOGIN(`admin1`) `/telemetry` → `docker compose start mock-ai-1` (ทำใน `finally`)
- **ผลที่คาด:** `fo01`–`fo20` ได้ `OK` ครบ **20** · `ERROR` = **0** · แถว upstream ที่ลงท้าย `:8201` มี `data-state="down"` · แถวที่ลงท้าย `:8101` มี `data-count` ≥ **20**
- **ความสำคัญ:** P1 · **GIF:** `evidence/gif/TC-FO-1.gif`

#### TC-SEC-1 · NGINX ตรวจ API key และแนบ header ทุกคำตอบ
- **อ้างอิง:** FR-04 · FR-15 · US-19 · NFR-05
- **เงื่อนไขก่อน:** `AI_MODE=mock` · ระบบเปิดแล้ว
- **ขั้นตอน:** จาก container `web` (`docker compose exec -T web node -e "…fetch(…)"`) ส่ง `POST http://nginx:8080/v1/detect` multipart `file=p5_nh1_nm0_nv0.jpg`: (ก) ไม่มี `Authorization` (ข) `Bearer wrong-key` (ค) `Bearer hw-mock-api-key` · และ `GET http://nginx:8080/lb/health` · Playwright แสดงผลทั้ง 4 ในตารางด้วย `page.setContent` เพื่ออัด GIF
- **ผลที่คาด:** (ก)(ข) **401** และยังมี header `X-Request-Id` · ไม่มี header `X-Upstream` (NGINX ปฏิเสธเองตาม DESIGN §5.5 ไม่ได้ส่งต่อไป upstream) · (ง) `bearer hw-mock-api-key` และ (จ) `Bearer HW-MOCK-API-KEY` (ตัวพิมพ์ต่าง = key ผิด) ได้ **401** ไม่มี `X-Upstream` เช่นกัน (ค) **200** body `answer` = `{"P":5,"NH":1,"NM":0,"NV":0}` · `X-Request-Id` ตรง `^[0-9a-f]{32}$` · `X-Upstream` ลงท้าย `:8101` หรือ `:8201` · `/lb/health` = **200** `{"status":"ok","service":"nginx"}`
- **ความสำคัญ:** P2 · **GIF:** `evidence/gif/TC-SEC-1.gif`

### 4.10 BUG_MODE · ไฟล์ผลระยะ B/C (3 ข้อ)

#### TC-BUG-1 · `BUG_MODE=1` ทำให้กติกาผิด ≥ 3 ข้อ โดยไม่มีคำใบ้บนหน้าเว็บ
- **อ้างอิง:** FR-13 · V17
- **เงื่อนไขก่อน:** ชุดทดสอบนี้ผ่านครบกับ `BUG_MODE=0` แล้ว · ผู้รัน **ไม่เปิด** `BUGS-SECRET.md`
- **ขั้นตอน:** ตั้ง `BUG_MODE=1` ใน `hw/app/.env` → `docker compose up -d --build web` → เปิด `/login` `/submit` `/results` `/report` `/telemetry` ค้นข้อความ `BUG` (ไม่สนตัวพิมพ์) → รัน `npx playwright test` ทั้งชุด เก็บผลที่ `hw/test/evidence/bughunt/` → ตั้งกลับ `BUG_MODE=0` → build ใหม่ → รันซ้ำ
- **ผลที่คาด:** ไม่พบคำว่า `BUG` บนหน้าใด (`build-stamp` ไม่บอกโหมดนี้) · Test Case ที่ไม่ผ่านครอบคลุม ≥ **3** กติกาที่ต่างกันในกลุ่ม R1–R4 · G3–G6 · หลังตั้งกลับ `BUG_MODE=0` ผ่านครบ **56/56** ข้อ (ทุกข้อยกเว้นข้อนี้)
- **ความสำคัญ:** P2 · **GIF:** `evidence/gif/TC-BUG-1.gif`

#### TC-TRAIN-1 · ไฟล์ผลการเทรน (`results/train/`)
- **อ้างอิง:** FR-14 · US-21 · NFR-07
- **เงื่อนไขก่อน:** ระยะ B จบแล้ว · ไม่ต้องเปิดเว็บ
- **ขั้นตอน:** Playwright test (Node `fs`) อ่าน `hw/results/train/split.json` · `train-config.json` · `train-log.csv` · `val-log.csv` · `model-card.json` · `data.yaml` → แสดงผลตรวจเป็นตารางด้วย `page.setContent` เพื่ออัด GIF
- **ผลที่คาด:** `split.json` `train` = **2,605** · `val` = **114** · sha256 ซ้ำกันระหว่าง 2 ชุด = **0** · `train-config.json` `base_model` มี `yolo11s` · `epochs` ≥ **10** · `conf_threshold` 1 ค่าในช่วง 0.10–0.90 · `val-log.csv` ≥ **10** บรรทัดข้อมูล · `model-card.json` `train_seconds` ≤ **3,600** และ `files` มี `baseline.pt` กับ `best.pt` พร้อม sha256 · `data.yaml` `nc: 10`
- **ความสำคัญ:** P3 · **GIF:** `evidence/gif/TC-TRAIN-1.gif`

#### TC-SERVE-1 · ไฟล์ผล Serving และชุดวัดผลลับ (`results/serving/` · `results/quality/`)
- **อ้างอิง:** FR-15 · US-20 · NFR-01 · NFR-02 · NFR-03
- **เงื่อนไขก่อน:** ระยะ C จบแล้ว · ไม่ต้องเปิดเว็บ
- **ขั้นตอน:** Playwright test (Node `fs`) อ่าน `hw/results/serving/summary.json` · `nginx_access.log` · `hw/results/quality/baseline_predictions.jsonl` · `predictions.jsonl` → แสดงผลด้วย `page.setContent` เพื่ออัด GIF
- **ผลที่คาด:** `summary.json` `slo` = p95 500 ms และ error rate < 1% · ทุก level ที่ `pass: true` ใน `c1` `c2` `c3` มี `p95_ms` ≤ **500** และ `error_rate_pct` < **1** · `failover.errors_40_90` = **0** · predictions ทั้ง 2 ไฟล์ = **82** บรรทัด · บน validation ของตัวเอง (`COMPARE.md` · `results/train/model-card.json`): `f1_no_hardhat` ของโมเดลที่เทรน ≥ **0.800** และ − ของ Baseline ≥ **0.050** · Baseline และโมเดลที่เทรนใช้ `conf_threshold` และ `imgsz` ค่าเดียวกัน (ค่าบนชุดลับ 82 ภาพคิดโดย `hw_checker` เพราะเฉลยไม่อยู่กับพนักงาน) · ทุกบรรทัดของ `nginx_access.log` มี 9 ช่องและลงท้าย `|hw-21a-49ym0p` (ถ้า failover ไม่ผ่าน บันทึกตามจริง ไม่แก้ตัวเลข)
- **ความสำคัญ:** P3 · **GIF:** `evidence/gif/TC-SERVE-1.gif`

---

## 5. ตาราง Traceability

### 5.1 Functional Requirement → Test Case

| FR | ชื่อ | Test Case |
|---|---|---|
| FR-01 | ยืนยันตัวตน | TC-AUTH-1 · TC-AUTH-2 |
| FR-02 | ส่งรูปเป็นชุดและงานด่วน | TC-G1-1 · TC-G1-2 · TC-G2-1 · TC-G2-2 · TC-G3-1 · TC-G6-1 · TC-G6-2 · TC-G6-3 · TC-G12-3 |
| FR-03 | Outbox ใน PostgreSQL | TC-G1-2 · TC-G3-1 · TC-G4-1 · TC-RES-2 |
| FR-04 | Dispatcher | TC-G4-1 · TC-G4-2 · TC-G5-1 · TC-G5-2 · TC-RES-2 · TC-SEC-1 |
| FR-05 | Rule Engine | TC-R1-1 · TC-R1-2 · TC-R1-3 · TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-R2-4 · TC-R3-1 · TC-R3-2 · TC-R3-3 · TC-R4-1 · TC-R4-2 · TC-R4-3 · TC-R4-4 · TC-R4-5 · TC-R4-6 · TC-PRI-1 · TC-PRI-2 · TC-R3-4 · TC-MOCK-1 |
| FR-06 | หน้าผล `/results` | TC-R1-1 · TC-RES-1 · TC-RES-2 · TC-MOCK-2 · TC-G12-1 |
| FR-07 | แก้ผลพร้อมประวัติ | TC-G8-1 · TC-G8-2 · TC-G9-3 · TC-G12-3 |
| FR-08 | รายงานรายวันและ CSV | TC-G9-1 · TC-G9-2 · TC-G9-3 · TC-G10-1 · TC-G11-1 · TC-RPT-1 |
| FR-09 | หน้า `/telemetry` | TC-TEL-1 · TC-G6-1 · TC-LB-1 · TC-FO-1 |
| FR-10 | RBAC | TC-AUTH-2 · TC-G8-2 · TC-G12-1 · TC-G12-2 · TC-G12-3 |
| FR-11 | `build-stamp` และ health | TC-SYS-1 · TC-AUTH-1 |
| FR-12 | โหมดจำลองและ Test API | TC-MOCK-1 · TC-MOCK-2 · TC-TAPI-1 · TC-G5-1 · TC-LB-1 · TC-FO-1 |
| FR-13 | `BUG_MODE=1` | TC-BUG-1 |
| FR-14 | เตรียมข้อมูลและเทรน | TC-TRAIN-1 |
| FR-15 | Serving 2 GPU และชุดวัดผล | TC-SERVE-1 · TC-LB-1 · TC-FO-1 · TC-SEC-1 |

### 5.2 Business Rule → Test Case (พร้อมค่าขอบที่ตรวจ)

| BR | ค่าขอบที่ตรวจ | Test Case |
|---|---|---|
| G1 | 0 → ปฏิเสธ · 30 → รับ · 31 → ปฏิเสธ | TC-G1-1 · TC-G1-2 |
| G2 | 5,242,879 → รับ · 5,242,880 → รับ · 5,242,881 → ปฏิเสธ · PNG รับ · ไฟล์ปลอม/GIF ปฏิเสธ | TC-G2-1 · TC-G2-2 |
| G3 | ด่วน 4 → รับ · 5 → รับ · 6 → ปฏิเสธ · ด่วนไม่ถูก G6 ปฏิเสธ | TC-G3-1 · TC-G6-1 |
| G4 | ด่วนติดกัน 3 → ด่วนต่อได้ · 4 → ถัดไปปกติ · ไม่มีปกติรอ → ด่วน 6 ติดกัน | TC-G4-1 · TC-G4-2 |
| G5 | ล้มเหลว 2 แล้วสำเร็จ (attempts 3) · ล้มเหลว 3 → ERROR (attempts 3) · ไม่มีครั้งที่ 4 · Failover ไม่เกิด ERROR | TC-G5-1 · TC-G5-2 · TC-FO-1 |
| G6 | `P_q + n` 199 → รับ · 200 → รับ · 201 → 429 `Retry-After: 60` · 208 → 60 · 209 → 120 · ส่งพร้อมกันไม่เกิน 200 | TC-G6-1 · TC-G6-2 · TC-G6-3 · TC-TEL-1 |
| G7 | `INVALID` > `ALERT` > `WARN` > `OK` (5 แบบชนกัน) | TC-PRI-1 · TC-PRI-2 |
| G8 | 9 → ปฏิเสธ · 10 → รับ · 11 → รับ · "ผ่าน" → ปฏิเสธ · `original_status` คงเดิม · ผู้ส่งงาน 403 | TC-G8-1 · TC-G8-2 · TC-G12-3 |
| G9 | ตัวหาร 0 → `NA` · 6.25 → 6.3 · 66.66… → 66.7 · ไม่นับ INVALID/ERROR · ใช้ค่าหลังแก้ | TC-G9-1 · TC-G9-2 · TC-G9-3 · TC-RPT-1 |
| G10 | 89.9 → `red` · 90.0 → `none` · 90.1 → `none` · `NA` → `none` | TC-G10-1 · TC-G9-1 · TC-G9-3 |
| G11 | หัว CSV 9 คอลัมน์ตามลำดับ · ตัวเลขตรงกับ `report-row` | TC-G11-1 · TC-RPT-1 |
| G12 | `staff2` ไม่เห็น U1 · `admin1` ส่งงาน/แก้ผลไม่ได้ · `staff1` เปิด `/telemetry` ไม่ได้ · ไม่ล็อกอิน 401 | TC-G12-1 · TC-G12-2 · TC-G12-3 · TC-AUTH-1 |
| R1 | NH = 0 · 1 · 2 | TC-R1-1 · TC-R1-2 · TC-R1-3 · TC-PRI-1 |
| R2 | NM = 0 · 1 · 2 · 3 | TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-R2-4 · TC-PRI-2 |
| R3 | P = 4 NV = 1 · 2 · 3 · P = 1 NV = 1 · P = 2 NV = 1 | TC-R3-1 · TC-R3-2 · TC-R3-3 · TC-R3-4 · TC-PRI-2 |
| R4 | P = 0 · 1 · 2 · 15 · 16 · 17 | TC-R4-1 · TC-R4-2 · TC-R4-3 · TC-R4-4 · TC-R4-5 · TC-R4-6 · TC-PRI-1 |

### 5.3 Test Case ขั้นต่ำของโจทย์ (หัวข้อ 9)

| รหัสในโจทย์ | Test Case ในแผนนี้ |
|---|---|
| TC-R1-1 ถึง TC-R1-3 | TC-R1-1 · TC-R1-2 · TC-R1-3 |
| TC-R2-1 ถึง TC-R2-4 | TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-R2-4 |
| TC-R3-1 ถึง TC-R3-3 | TC-R3-1 · TC-R3-2 · TC-R3-3 |
| TC-R4-1 ถึง TC-R4-6 | TC-R4-1 · TC-R4-2 · TC-R4-3 · TC-R4-4 · TC-R4-5 · TC-R4-6 |
| TC-PRI-1 | TC-PRI-1 |
| TC-MOCK-1 | TC-MOCK-1 |

**ตรวจครอบคลุม:** FR covered 15/15 · BR covered 16/16 · Test Case ขั้นต่ำ 18/18 · Test Case ทั้งหมด 57 ข้อ  
**User Story:** US-01–US-22 มี Test Case ทุกเรื่อง (US-20 · US-21 ตรวจผ่านไฟล์ผลใน TC-SERVE-1 · TC-TRAIN-1)

---

## 6. Entry และ Exit Criteria

**Entry (เริ่มรัน D4 ได้เมื่อ)**
- `docker compose up -d --build` แล้ว `/api/health` = 200 ภายใน 600 วินาที
- `make_fixtures.py` สร้างไฟล์ครบทุกชื่อในแผนนี้ และไฟล์ไบต์พอดีมีขนาด 5,242,879 / 5,242,880 / 5,242,881 ไบต์ตรง
- `.env` เป็นค่าตามหัวข้อ 2 (`BUG_MODE=0`)

**Exit (ระยะ D4 จบเมื่อครบทุกข้อ)**

| รหัส | เงื่อนไข (ตัวเลข) |
|---|---|
| EX-1 | Test Case **P1** ผ่าน **100%** (40/40) กับ `BUG_MODE=0` |
| EX-2 | Test Case ขั้นต่ำของโจทย์ผ่าน **18/18** |
| EX-3 | Test Case ทั้งหมดผ่าน ≥ **95%** (≥ 54/57) และข้อที่ไม่ผ่านทุกข้อจัดเป็น เว็บผิด / แผนผิด / สคริปต์ผิด ครบ **100%** |
| EX-4 | รันทั้งชุด **2 รอบติดกัน** ได้ผลรายข้อเหมือนกัน (Test Case ที่ผลไม่คงที่ = **0**) · รันทั้งชุดเสร็จภายใน **30 นาที** |
| EX-5 | GIF ครบ **57/57** ไฟล์ · ทุกไฟล์ ≤ **3 MB** และยาว ≤ **20 วินาที** · GIF ของ Test Case รวม ≤ **78 MB** (เหลือ ≥ 9 MB ให้ GIF ฉาก GPU 3 ไฟล์ ใต้เพดานรวม 90 MB) |
| EX-6 | Traceability: FR **15/15** และ BR **16/16** มี Test Case ที่รันแล้ว ≥ 1 ข้อ |
| EX-7 (สำหรับ D5) | กับ `BUG_MODE=1` มี Test Case ไม่ผ่านใน ≥ **3** กติกาที่ต่างกัน (เป้าหมายจับได้ 3/3) |

---

## 7. ลำดับการรันและงบ GIF

| ลำดับ | กลุ่ม | จำนวน | เวลาโดยประมาณ | GIF โดยประมาณ |
|---|---|---|---|---|
| 1 | 4.1 ระบบ · ล็อกอิน · Test API | 4 | 2 นาที | 4 × 1.0 MB |
| 2 | 4.2 R1–R4 · G7 · Mock | 21 | 5 นาที | 21 × 0.8 MB |
| 3 | 4.3–4.4 ส่งงาน · Dispatcher | 9 | 5 นาที | 9 × 1.3 MB |
| 4 | 4.5–4.6 G6 · telemetry · แก้ผล · results | 8 | 7 นาที | 8 × 1.5 MB |
| 5 | 4.7–4.8 รายงาน · สิทธิ์ | 9 | 6 นาที | 9 × 1.3 MB |
| 6 | 4.9 LB · Failover · API key (Failover รันท้ายสุดเพราะหยุด container) | 3 | 2 นาที | 3 × 1.5 MB |
| 7 | 4.10 ไฟล์ผล B/C (รันหลังระยะ C) · BUG_MODE (รันในระยะ D5) | 3 | 3 นาที | 3 × 1.0 MB |
| | **รวม** | **57** | **≈ 30 นาที** | **≈ 63 MB** (≤ 78 MB ตาม EX-5) |

---

## 8. ความเสี่ยงและวิธีรับมือ

| ความเสี่ยง | ผลกระทบ | วิธีรับมือ |
|---|---|---|
| Test Case ที่ส่งหลายชุด (TC-G6-* · TC-G10-1 · TC-RES-1) ทำให้วิดีโอยาวเกิน 20 วินาที | GIF เกินเพดาน | ส่งชุดผ่าน S-API-SUBMIT และตัด GIF เหลือ 20 วินาทีท้ายที่เป็นการตรวจผล |
| TC-FO-1 หยุด `mock-ai-1` แล้วไม่เปิดกลับ | ข้อถัดไปพังต่อเนื่อง | เปิดกลับใน `finally` และรันเป็นข้อสุดท้ายของกลุ่มเว็บ |
| `X-Upstream` ในโหมดจำลองเป็นที่อยู่ IP ของ container (ไม่ใช่ชื่อ service) | ตรวจชื่อ upstream ผิด | ตรวจเฉพาะพอร์ตท้าย `:8101` / `:8201` |
| ผลที่คาดของรหัส HTTP ที่ DESIGN ไม่ได้ระบุตรง (เช่น ปฏิเสธเหตุผลแก้ผล = 400) | อาจไม่ตรงกับเว็บ | ระยะ D4 แยกเป็น "แผนผิด" ถ้าเว็บใช้รหัส 4xx อื่นที่สอดคล้องกับ DESIGN และบันทึกใน `TEST-REPORT.md` |
