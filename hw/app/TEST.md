# SiteGate Integration Test · G2 · รอบแก้ไข 3 (sitegate-fix2)

วันที่ทดสอบ: 2026-12-16 (Asia/Bangkok) · ป้ายเครื่อง `hw-21a-49ym0p` · Node v22.23.5  
โฟลเดอร์: `/workspace/plans/sitegate-fix2/app` (symlink ไป `/workspace/plans/sitegate/app`) · compose project `app`  
ทดสอบหลังการแก้ของ G1: `mock-ai/server.py` (AS-2 ค่า > 999 → ค่าตั้งต้น · `fail2` · `poison`), `web/instrumentation.ts` (สร้าง schema ก่อนเริ่ม dispatcher), `nginx/nginx.conf` (`location = /lb/health`)  
G2 ไม่ได้แก้ source/config ใด ๆ ในรอบนี้ เขียนเฉพาะไฟล์นี้ (สคริปต์ทดสอบเก็บไว้ที่ `/tmp/g2/run26.sh`, `/tmp/g2/runG5.sh` นอกโปรเจกต์)

## สรุปเกณฑ์เสร็จ

| เกณฑ์ | ผล | สถานะ |
|---|---|---|
| `cp .env.example .env` (มีอยู่แล้ว · `cmp .env .env.example` เหมือนกัน) && `docker compose up -d --build` | exit 0 · 9.7 วินาที · 5 services running | ผ่าน |
| `/api/health` | HTTP 200 `{"status":"ok"}` (ภายใน 1 วินาทีหลัง up) | ผ่าน |
| `/lb/health` | HTTP 200 `{"status":"ok","service":"nginx"}` | ผ่าน |
| 26 รายการ TEST-DATA §2.1–2.2 | **26/26 ตรง** (รัน 3 รอบ ตรงทุกรอบ) | ผ่าน |
| G5 `fail2` / `poison` | `fail2` → ผลปกติ `attempts=3` · `poison` → `ERROR` `attempts=3` ไม่มีครั้งที่ 4 | ผ่าน |
| rules self-test | `{ passed: 288, failed: 0 }` | ผ่าน |
| dispatcher self-test | `{ passed: 55, failed: 0 }` | ผ่าน |
| startup race | log ของ web ไม่มี `recovery failed` / `relation "items" does not exist` ทั้ง cold start (DB volume ใหม่) และ restart | ผ่าน |

**เกณฑ์เสร็จทั้งหมด: ผ่าน**

## 1. Build / Start / Health

```
docker compose down -v            # ลบ volume postgres_data เพื่อทดสอบ cold start ที่ DB ว่าง (กรณีที่เคยเกิด race)
docker compose up -d --build      # real 0m9.737s · exit 0
docker compose ps --format '{{.Service}} {{.State}} {{.Status}}'
  db running Up 6 seconds (healthy)
  mock-ai-0 running
  mock-ai-1 running
  nginx running
  web running
curl http://127.0.0.1:3430/api/health  -> {"status":"ok"}  HTTP 200 (ครั้งที่ 1 ของ loop รอ 1 วินาที)
curl http://127.0.0.1:8080/lb/health   -> {"status":"ok","service":"nginx"}  HTTP 200
```

รอบที่สอง: `docker compose down && docker compose up -d --build` (เก็บ volume) → `/api/health` 200 · `/lb/health` 200 · 5 services running

## 2. Startup log (ตรวจ race)

`docker compose logs --no-color web` หลัง cold start (DB volume ใหม่) และหลัง restart ได้เหมือนกันทั้งสองครั้ง:

```
web-1  |  ✓ Starting...
web-1  |  ✓ Ready in 203ms
web-1  | [dispatcher] started: http://nginx:8080 workers=4
```

`docker compose logs web | grep -iE "error|fail|not exist|race|recovery"` → พบแค่บรรทัด `[dispatcher] item … ERROR after 3 attempts: HTTP 500` ของไฟล์ `poison` (ผลที่คาดของ G5) ไม่มี `recovery failed` หรือ `relation "items" does not exist` แล้ว  
`nginx_error.log` มีแค่ `[warn] a client request body is buffered to a temporary file` (คำเตือนเรื่อง buffer ของรูปขนาด ~17 KB ไม่ใช่ error)

## 3. 26 ค่าขอบ TEST-DATA §2.1–2.2

ไฟล์ทดสอบ: JPEG จริง 640 × 640 ขนาด 17,295 ไบต์ (สร้างด้วย `sharp` จาก `web/node_modules` เพราะเครื่องนี้ไม่มี Pillow · magic bytes `ff d8 ff`) คัดลอกเป็น 26 ชื่อตามตาราง

ขั้นตอน (`/tmp/g2/run26.sh`):
1. `POST /api/test/reset` + `X-Test-Key: hw-test-key` → HTTP 200 `{"ok":true}`
2. `POST /api/auth/login` `{"username":"staff1","password":"Hw-test-pass"}` → HTTP 200
3. `POST /api/submit` multipart 26 ไฟล์ (field `files`) → HTTP 201 `count=26`
4. poll `GET /api/results?batch=<batch_id>` ทุก 0.5 วินาทีจนไม่มี `QUEUED`/`PROCESSING`

ผลรอบสุดท้าย: batch `6a9b3742-9fba-4ea1-b4ba-9ba469a75998` · terminal ครบ 26/26 ภายใน 2.2 วินาที · **MATCH 26/26**  
(รอบก่อนหน้า: batch `badd54ff-…` 26/26 ใน 2.3 วินาที · batch `8b1713f1-…` หลัง restart 26/26 ใน 2.4 วินาที)

| TC | ไฟล์ | คาด | ได้ | P/NH/NM/NV | attempts | ตรง |
|---|---|---|---|---|---|---|
| TC-R1-1 | `p5_nh0_nm0_nv0_r1.jpg` | `OK` | `OK` | 5/0/0/0 | 1 | ✓ |
| TC-R1-2 | `p5_nh1_nm0_nv0.jpg` | `ALERT` | `ALERT` | 5/1/0/0 | 1 | ✓ |
| TC-R1-3 | `p5_nh2_nm0_nv0.jpg` | `ALERT` | `ALERT` | 5/2/0/0 | 1 | ✓ |
| TC-R2-1 | `p5_nh0_nm0_nv0_r2.jpg` | `OK` | `OK` | 5/0/0/0 | 1 | ✓ |
| TC-R2-2 | `p5_nh0_nm1_nv0.jpg` | `WARN` | `WARN` | 5/0/1/0 | 1 | ✓ |
| TC-R2-3 | `p5_nh0_nm2_nv0.jpg` | `ALERT` | `ALERT` | 5/0/2/0 | 1 | ✓ |
| TC-R2-4 | `p5_nh0_nm3_nv0.jpg` | `ALERT` | `ALERT` | 5/0/3/0 | 1 | ✓ |
| TC-R3-1 | `p4_nh0_nm0_nv1.jpg` | `WARN` | `WARN` | 4/0/0/1 | 1 | ✓ |
| TC-R3-2 | `p4_nh0_nm0_nv2.jpg` | `WARN` | `WARN` | 4/0/0/2 | 1 | ✓ |
| TC-R3-3 | `p4_nh0_nm0_nv3.jpg` | `ALERT` | `ALERT` | 4/0/0/3 | 1 | ✓ |
| TC-R4-1 | `p0_nh0_nm0_nv0.jpg` | `INVALID` | `INVALID` | 0/0/0/0 | 1 | ✓ |
| TC-R4-2 | `p1_nh0_nm0_nv0.jpg` | `OK` | `OK` | 1/0/0/0 | 1 | ✓ |
| TC-R4-3 | `p2_nh0_nm0_nv0.jpg` | `OK` | `OK` | 2/0/0/0 | 1 | ✓ |
| TC-R4-4 | `p15_nh0_nm0_nv0.jpg` | `OK` | `OK` | 15/0/0/0 | 1 | ✓ |
| TC-R4-5 | `p16_nh0_nm0_nv0.jpg` | `INVALID` | `INVALID` | 16/0/0/0 | 1 | ✓ |
| TC-R4-6 | `p17_nh0_nm0_nv0.jpg` | `INVALID` | `INVALID` | 17/0/0/0 | 1 | ✓ |
| TC-PRI-1 | `p16_nh1_nm0_nv0.jpg` | `INVALID` | `INVALID` | 16/1/0/0 | 1 | ✓ |
| TC-MOCK-1 | `gate.jpg` | `OK` | `OK` | 3/0/0/0 | 1 | ✓ |
| TC-PRI-2 | `p5_nh0_nm1_nv3.jpg` | `ALERT` | `ALERT` | 5/0/1/3 | 1 | ✓ |
| TC-PRI-3 | `p0_nh0_nm0_nv1.jpg` | `INVALID` | `INVALID` | 0/0/0/1 | 1 | ✓ |
| TC-PRI-4 | `p5_nh1_nm1_nv1.jpg` | `ALERT` | `ALERT` | 5/1/1/1 | 1 | ✓ |
| TC-PRI-5 | `p15_nh0_nm1_nv0.jpg` | `WARN` | `WARN` | 15/0/1/0 | 1 | ✓ |
| TC-R3-4 | `p1_nh0_nm0_nv1.jpg` | `ALERT` | `ALERT` | 1/0/0/1 | 1 | ✓ |
| TC-R3-5 | `p2_nh0_nm0_nv1.jpg` | `WARN` | `WARN` | 2/0/0/1 | 1 | ✓ |
| TC-MOCK-2 | `p6_nh0_nm1_nv3_a.jpg` | `WARN` | `WARN` | 6/0/1/3 | 1 | ✓ |
| TC-MOCK-3 | `p1000_nh0_nm0_nv0.jpg` | `OK` | `OK` | 3/0/0/0 | 1 | ✓ |

ข้อที่รอบก่อนล้ม (`TC-MOCK-3` `p1000_nh0_nm0_nv0.jpg` เคยได้ `ERROR`) ตอนนี้ได้ `OK` ค่า 3/0/0/0 attempts=1 ตาม AS-2

## 4. G5 ลองซ้ำ (`fail2` · `poison`)

`/tmp/g2/runG5.sh`: reset → login `staff1` → ชุดเดียว 4 ไฟล์ → poll

| ไฟล์ | คาด (TEST-DATA §3 G5 / เกณฑ์งาน) | ได้ |
|---|---|---|
| `p5_nh0_nm0_nv0_ok.jpg` | `OK` attempts=1 | `OK` attempts=1 |
| `p5_nh1_nm0_nv0_fail2.jpg` (ชื่อตาม TEST-DATA) | `ALERT` attempts=3 | `ALERT` attempts=3 |
| `p5_nh0_nm0_nv0_fail2.jpg` (เกณฑ์งาน "fail2 จบ OK") | `OK` attempts=3 | `OK` attempts=3 |
| `p5_nh0_nm0_nv0_poison.jpg` | `ERROR` attempts=3 ไม่มีครั้งที่ 4 | `ERROR` attempts=3 · `last_error` = `HTTP 500: …` |

- ทำซ้ำ 2 รอบ (ก่อนและหลัง restart) ได้ผลเหมือนกัน
- ยืนยันว่าไม่มีครั้งที่ 4: ใน `logs/nginx_access.log` ช่วงชุด G5 มี `/v1/detect` ที่ตอบ 500 รวม **7 ครั้ง** = fail2 2 + fail2 2 + poison 3 (ถ้ามีครั้งที่ 4 จะเป็น 8) และส่ง `poison` ใหม่เพียงไฟล์เดียว → 3 บรรทัดสุดท้ายของ log เป็น 500 สามครั้ง (กระจายไป `172.19.0.3` และ `172.19.0.4`)
- ส่ง `poison` ซ้ำได้เป็นรายการใหม่: id `7c129693-…` (batch `62d4e739`) `ERROR` attempts=3 แยกจากรายการเดิม `f02b6ff7-…` (batch `4a23db63`)
- dispatcher ส่ง `X-Attempt` 1,2,3 (`web/dispatcher/index.ts:211`) ผ่าน nginx ไปถึง mock · nginx ไม่ retry 500 เอง (`proxy_next_upstream error timeout non_idempotent` ไม่มี `http_500`)

## 5. Unit self-test

```
node --experimental-strip-types -e "import('./web/lib/rules.ts').then(m=>{const r=m.runSelfTest(); console.log(r); process.exit(r.failed?1:0)})"
  rules self-test: 288 passed, 0 failed
  { passed: 288, failed: 0, failures: [] }        exit 0
node --experimental-strip-types -e "import('./web/dispatcher/index.ts').then(m=>m.runSelfTest()).then(r=>{console.log(r); process.exit(r.failed?1:0)})"
  dispatcher self-test: 55 passed, 0 failed
  { passed: 55, failed: 0, failures: [] }         exit 0
```
(dispatcher มี Node warning `MODULE_TYPELESS_PACKAGE_JSON` ไม่ทำให้คำสั่งล้ม)

## ขอบเขตที่ไม่ได้ทดสอบในรอบนี้

- TEST-DATA §3 ข้อ G1–G4, G6, G8–G12 และ G5 timeout (59/60 วินาที; มีใน dispatcher self-test แต่ไม่ได้ทดสอบ end-to-end) และ §4 V15/V16 (load balance/failover) ไม่อยู่ในเกณฑ์ของบล็อกนี้ จึงไม่ได้รัน end-to-end (V15 ดูได้บางส่วน: access log มี upstream 2 ที่อยู่ `172.19.0.3:8101` และ `172.19.0.4:8101`)
- ทดสอบผ่าน HTTP API โดยตรง ไม่ได้คลิกผ่านหน้าเว็บ
- ระบบยังเปิดอยู่หลังทดสอบ (5 services running) · DB ถูกล้างด้วย `down -v` และ `/api/test/reset` ระหว่างทดสอบ
