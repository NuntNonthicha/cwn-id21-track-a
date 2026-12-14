# System Design Document · SiteGate (โจทย์ 7)

**ระบบ:** SiteGate — ตรวจอุปกรณ์ความปลอดภัยหน้าประตูไซต์ (`Person` · `NO-Hardhat` · `NO-Mask` · `NO-Safety Vest`)  
**แทร็ก:** A · YOLO11s Fine-tune · FastAPI Micro-batching · NGINX 1.27 `least_conn` + Passive Failover  
**เลขผู้สอบ:** 21 · **ป้ายเครื่อง (`STUDENT_TAG`):** `hw-21a-<nonce6>` (รอ nonce จากผู้สอนวัน T0)  
**อ้างอิง:** [REQUIREMENTS.md](REQUIREMENTS.md) · [USER-STORIES.md](USER-STORIES.md) · `problems/07_sitegate.md` · `README.md` โจทย์กลาง

---

## 1. สถาปัตยกรรม (Architecture · Mermaid 1/4)

ระบบมี 2 ฝั่งที่คุยกันด้วย HTTP โดยตรง **ไม่มีโบรกเกอร์ข้อความ**:
1. **เครื่องเรา** (`hw/app/docker-compose.yml`): `web` (Next.js พอร์ต `3430` + Dispatcher ใน process เดียวกัน) · `db` (PostgreSQL = ข้อมูลหลัก + Outbox) · ชุดโหมดจำลอง `nginx` + `mock-ai-0` + `mock-ai-1`
2. **เครื่องที่เช่า** (1 โหนด × 2 GPU VRAM ≥ 24 GB · ป้าย `hw-21a-<nonce6>`): NGINX 1.27 พอร์ต `8080` (พอร์ตเดียวที่เปิดออกอินเทอร์เน็ต) → FastAPI micro-batching พอร์ต `8101–8104` (`CUDA_VISIBLE_DEVICES=0`) และ `8201–8204` (`CUDA_VISIBLE_DEVICES=1`)

```mermaid
flowchart LR
    U["เบราว์เซอร์ / Playwright"] -->|"HTTP พอร์ต 3430"| WEB["web: Next.js พอร์ต 3430<br>Rule Engine lib/rules.ts"]

    subgraph LOCAL["เครื่องเรา - docker compose"]
        WEB <-->|"SQL + advisory lock"| DB[("db: PostgreSQL<br>Outbox + overrides")]
        WEB -->|"เก็บไฟล์รูป"| VOL[("volume uploads")]
        DISP["Dispatcher ใน web<br>G4 ด่วน 4 ต่อ ปกติ 1<br>G5 ลองซ้ำไม่เกิน 3"] <-->|"FOR UPDATE SKIP LOCKED"| DB
        DISP -->|"อ่านไฟล์รูป"| VOL
        MNGX["nginx โหมดจำลอง<br>least_conn + Failover"]
        M0["mock-ai-0 พอร์ต 8101"]
        M1["mock-ai-1 พอร์ต 8201"]
        MNGX --> M0
        MNGX --> M1
        MNGX -->|"log_format hw"| MLOG["hw/app/logs/nginx_access.log"]
    end

    subgraph GPU["เครื่องที่เช่า 1 โหนด 2 GPU - hw-21a-nonce6"]
        NGX["NGINX 1.27 พอร์ต 8080<br>ตรวจ API key + least_conn + Failover"]
        G0["GPU 0: FastAPI YOLO11s<br>พอร์ต 8101-8104"]
        G1["GPU 1: FastAPI YOLO11s<br>พอร์ต 8201-8204"]
        NGX --> G0
        NGX --> G1
        NGX -->|"log_format hw"| GLOG["results/serving/nginx_access.log"]
    end

    DISP -->|"AI_MODE=mock<br>Bearer AI_API_KEY"| MNGX
    DISP -->|"AI_MODE=gpu<br>Bearer AI_API_KEY"| NGX
```

**หลักการออกแบบ**
- เครื่องที่เช่าเรียกกลับมาหาเครื่องเราไม่ได้ → **Dispatcher เป็นฝ่ายเรียก NGINX เสมอ** (ดึงจาก Outbox แล้วส่ง HTTP ออกไป)
- **กติกาคิดที่เว็บ** ฝั่ง GPU/Mock ส่งกลับเฉพาะผลของโมเดล (`raw` + `answer`) · `web/lib/rules.ts` เป็นที่เดียวที่มีตัวเลขของ R1–R4 · G1–G10 (โหมดจำลองและโหมด GPU ใช้โค้ดชุดเดียวกัน)
- สลับโหมดด้วย `.env`: `AI_MODE=mock` + `AI_BASE_URL=http://nginx:8080` · `AI_MODE=gpu` + `AI_BASE_URL=http://<ที่อยู่เครื่องเช่า>:<พอร์ตที่ map กับ 8080>` + `AI_API_KEY`

---

## 2. แบบจำลองข้อมูล (ER Diagram · Mermaid 2/4)

```mermaid
erDiagram
    UNITS ||--o{ USERS : assigns
    UNITS ||--o{ BATCHES : owns
    UNITS ||--o{ ITEMS : belongs_to
    USERS ||--o{ SESSIONS : holds
    USERS ||--o{ BATCHES : submits
    USERS ||--o{ OVERRIDES : performs
    BATCHES ||--|{ ITEMS : contains
    ITEMS ||--o{ DETECTIONS : produces
    ITEMS ||--o{ OVERRIDES : audited_by

    UNITS {
        text code PK
        text name
    }
    USERS {
        int id PK
        text username UK
        text password_hash
        text role
        text unit_code FK
    }
    SESSIONS {
        text token_hash PK
        int user_id FK
        timestamptz expires_at
    }
    BATCHES {
        uuid id PK
        text unit_code FK
        int submitted_by FK
        boolean urgent
        int item_count
        timestamptz created_at
    }
    ITEMS {
        uuid id PK
        uuid batch_id FK
        text unit_code FK
        date submit_date
        text filename
        text mime_type
        bigint size_bytes
        text storage_path
        boolean urgent
        bigint enqueue_order UK
        int seq
        int attempts
        text status
        text original_status
        int cnt_p
        int cnt_nh
        int cnt_nm
        int cnt_nv
        text x_upstream
        text x_request_id
        text last_error
        timestamptz created_at
        timestamptz picked_at
        timestamptz finished_at
    }
    DETECTIONS {
        bigint id PK
        uuid item_id FK
        text cls
        numeric conf
        int x1
        int y1
        int x2
        int y2
    }
    OVERRIDES {
        bigint id PK
        uuid item_id FK
        int edited_by FK
        text status_before
        text status_after
        text reason
        timestamptz edited_at
    }
    DISPATCHER_STATE {
        int id PK
        boolean paused
        int consecutive_urgent
        int next_seq
    }
    UPSTREAM_STATS {
        text upstream PK
        int response_count
        timestamptz last_response_at
        timestamptz last_ok_at
        timestamptz last_fail_at
    }
```

**ดัชนีและข้อบังคับ**
- `items_outbox_idx ON items (urgent, enqueue_order) WHERE status = 'QUEUED'` — หยิบรายการเก่าสุดของแต่ละกลุ่มได้เร็ว
- `items_pending_normal_idx ON items (status) WHERE urgent = false AND status IN ('QUEUED','PROCESSING')` — นับ `P_q` ของ G6 และ `telemetry-pending`
- `items_unit_date_idx ON items (unit_code, submit_date)` — รายงานรายวัน G9–G11
- `CHECK (attempts BETWEEN 0 AND 3)` · `CHECK (status IN ('QUEUED','PROCESSING','OK','WARN','ALERT','INVALID','ERROR'))` · `CHECK (cnt_* BETWEEN 0 AND 999)`
- `enqueue_order` เป็น `bigserial` = ลำดับเวลาที่รับ (ในชุดเรียงตามลำดับไฟล์) · `seq` เขียนครั้งเดียวตอนหยิบครั้งแรก (`UNIQUE`)
- `original_status` เขียนครั้งเดียวตอนได้สถานะครั้งแรก · `overrides` INSERT อย่างเดียว (G8)
- `submit_date = (now() AT TIME ZONE 'Asia/Bangkok')::date` (G9)

---

## 3. ลำดับการทำงาน (Sequence Diagram · Mermaid 3/4)

```mermaid
sequenceDiagram
    actor S as Staff U1 or U2
    participant W as Web Next.js 3430
    participant DB as PostgreSQL Outbox
    participant D as Dispatcher
    participant N as NGINX least_conn 8080
    participant G as FastAPI GPU0 GPU1 or mock-ai
    actor R as Reviewer

    S->>W: 1 POST /api/submit files and urgent flag
    W->>W: 2 check G1 size 1-30, G3 urgent max 5, G2 JPG PNG max 5 MiB
    W->>DB: 3 advisory lock then count normal QUEUED plus PROCESSING for G6
    alt G1 G2 G3 fail
        W-->>S: 400 and submit-error, no rows saved
    else normal batch and P_q plus n over 200
        W-->>S: 429 with Retry-After, no rows saved
    else accepted
        W->>DB: 4 INSERT batch and items as QUEUED, attempts 0, seq empty
        W-->>S: 201 Created
    end

    loop while Dispatcher not paused
        D->>DB: 5 claim next item by G4 rule with FOR UPDATE SKIP LOCKED
        Note over D,DB: first claim sets seq, PROCESSING, attempts 1
        loop until success or attempts reach 3
            D->>N: 6 POST /v1/detect with Bearer key and X-Attempt
            N->>G: 7 least_conn, next upstream on connect error or timeout
            alt HTTP 200 within 60 s
                G-->>N: raw boxes and answer P NH NM NV
                N-->>D: 200 plus X-Upstream and X-Request-Id
                D->>D: 8 evaluate R1 to R4 and G7 in lib/rules.ts
                D->>DB: 9 save status, original_status, counts, boxes, upstream stats
            else non 200 or timeout or connect error
                N-->>D: error
                D->>DB: 10 attempts below 3 then attempts plus 1 and resend, else ERROR
            end
        end
    end

    S->>W: 11 GET /results own unit only
    R->>W: 12 POST /api/items/id/override with reason of 10 chars or more
    W->>DB: 13 INSERT overrides and UPDATE status, original_status kept
    R->>W: 14 GET /report and /api/report.csv
```

---

## 4. แผนภาพสถานะของรายการ (State Diagram · Mermaid 4/4)

```mermaid
stateDiagram-v2
    [*] --> QUEUED : batch accepted by G1 G2 G3 G6
    QUEUED --> PROCESSING : first claim by G4, seq assigned, attempts 1
    PROCESSING --> PROCESSING : send failed and attempts below 3, attempts plus 1
    PROCESSING --> ERROR : third send failed, G5
    PROCESSING --> INVALID : P is 0 or P is 16 or more, R4 wins by G7
    PROCESSING --> ALERT : NH 1 or more, or NM 2 or more, or NV over half of P
    PROCESSING --> WARN : no ALERT and NM is 1 or NV at most half of P
    PROCESSING --> OK : no rule matched

    OK --> WARN : override G8
    OK --> ALERT : override G8
    OK --> INVALID : override G8
    WARN --> OK : override G8
    WARN --> ALERT : override G8
    WARN --> INVALID : override G8
    ALERT --> OK : override G8
    ALERT --> WARN : override G8
    ALERT --> INVALID : override G8
    INVALID --> OK : override G8
    INVALID --> WARN : override G8
    INVALID --> ALERT : override G8

    ERROR --> [*] : final, staff resubmits as new item
```

การแก้ผลทุกครั้งเก็บ `status_before` ใน `overrides` และไม่แตะ `original_status` (สถานะที่คิดจากผลของโมเดลครั้งแรก)

---

## 5. API Contract · Dispatcher ↔ NGINX ↔ Upstream (แทร็ก A)

ใช้สัญญาเดียวกันทั้งโหมด GPU และโหมดจำลอง (`mock-ai-0`/`mock-ai-1` ตอบรูปแบบเดียวกัน)

### 5.1 Endpoints

| Method และ Path | ผู้ตอบ | Auth | หน้าที่ |
|---|---|---|---|
| `GET /lb/health` | NGINX เอง | ไม่ต้อง | `200 {"status":"ok","service":"nginx"}` |
| `GET /health` | upstream แต่ละตัว | ไม่ต้อง | ความพร้อมของ process (`{"status":"ok","server":"gpu0-8101"}`) |
| `POST /v1/detect` | NGINX → upstream (`least_conn`) | `Authorization: Bearer <AI_API_KEY>` | ตรวจรูป 1 ไฟล์ คืนกรอบ 10 คลาส + `answer` 4 ค่า |

### 5.2 Request `POST /v1/detect`

| Header | ค่า | หมายเหตุ |
|---|---|---|
| `Authorization` | `Bearer <AI_API_KEY>` | NGINX ตรวจก่อนส่งต่อ ขาดหรือผิด → `401` (upstream ตรวจซ้ำ) |
| `Content-Type` | `multipart/form-data` | field `file` = ไบต์ของรูป พร้อมชื่อไฟล์เดิม เช่น `p6_nh0_nm1_nv3.jpg` |
| `X-Attempt` | `1` · `2` · `3` | เลขครั้งที่ส่งของรายการนี้ (= `items.attempts`) ให้ mock ตอบ `fail2` ได้ถูกแม้ NGINX สลับ container |
| `X-Item-Id` | uuid ของรายการ | ใช้ trace ภายใน |

- Timeout: Dispatcher ตั้ง 60,000 ms ต่อครั้ง (นับจนได้คำตอบครบ) · NGINX `proxy_connect_timeout 2s` · `proxy_read_timeout 60s` · `client_max_body_size 6m`

### 5.3 Response `200 OK`

**Response headers** (NGINX แนบด้วย `always` ทุกคำตอบ รวม error):
- `X-Request-Id: <32 ตัวอักษรฐาน 16>` (`$request_id`)
- `X-Upstream: <$upstream_addr>` เช่น `127.0.0.1:8201` (ถ้า NGINX ลองหลายตัวจะเป็น `127.0.0.1:8101, 127.0.0.1:8201` — ตัวสุดท้ายคือผู้ตอบ)

**Body** (ตัวเลข `conf_threshold` เป็นค่าตัวอย่าง ค่าจริงเลือกจาก Validation Set ภายหลัง)

```json
{
  "server": "gpu1-8201",
  "batch_size": 6,
  "queue_ms": 3.1,
  "model_ms": 14.8,
  "raw": {
    "boxes": [
      {"cls": "Person",         "conf": 0.9312, "xyxy": [40, 88, 170, 610]},
      {"cls": "Person",         "conf": 0.8875, "xyxy": [210, 92, 330, 600]},
      {"cls": "NO-Hardhat",     "conf": 0.7421, "xyxy": [222, 95, 290, 160]},
      {"cls": "Hardhat",        "conf": 0.9020, "xyxy": [60, 90, 130, 150]},
      {"cls": "NO-Safety Vest", "conf": 0.1830, "xyxy": [215, 200, 325, 380]}
    ],
    "conf_threshold": 0.35,
    "imgsz": 640
  },
  "answer": {"P": 2, "NH": 1, "NM": 0, "NV": 0}
}
```

- `raw.boxes` = ทุกกรอบที่ `conf ≥ 0.10` ของ 10 คลาสของ Dataset (`conf` ทศนิยม 4 ตำแหน่ง · `xyxy` พิกเซลของภาพต้นฉบับ) · `raw.conf_threshold` 1 ค่าในช่วง 0.10–0.90 ใช้ตลอด
- `answer` = จำนวนกรอบที่ `conf ≥ conf_threshold` ของ `Person` → `P` · `NO-Hardhat` → `NH` · `NO-Mask` → `NM` · `NO-Safety Vest` → `NV` (จำนวนเต็ม 0–999) · ตัวอย่างข้างบน `NO-Safety Vest` conf 0.1830 < 0.35 จึงไม่ถูกนับ
- Dispatcher ตรวจ schema ของ `answer` (4 ช่อง จำนวนเต็ม 0–999) ไม่ผ่าน → ถือเป็นการส่งที่ล้มเหลว 1 ครั้ง (G5)

### 5.4 Error

| รหัส | ผู้ตอบ | ความหมาย | Dispatcher ทำอะไร |
|---|---|---|---|
| `400` | upstream | อ่านรูปไม่ได้ | ล้มเหลว 1 ครั้ง (G5) |
| `401` | NGINX / upstream | API key ขาดหรือผิด | ล้มเหลว 1 ครั้ง + log เตือนการตั้งค่า (ไม่ log ค่า key) |
| `413` | NGINX | ไฟล์เกิน `client_max_body_size` | ล้มเหลว 1 ครั้ง (ไม่ควรเกิด เพราะ G2 กันไว้แล้ว) |
| `500` | upstream | inference ล้มเหลว · mock `poison` ทุกครั้ง · mock `fail2` ครั้งที่ 1–2 | ล้มเหลว 1 ครั้ง |
| `502` `503` `504` | NGINX | upstream ทั้งหมดเชื่อมต่อไม่ได้หรือ timeout | ล้มเหลว 1 ครั้ง |
| timeout 60 s / เชื่อมต่อ NGINX ไม่ได้ | Dispatcher | ไม่มีคำตอบ | ล้มเหลว 1 ครั้ง · `X-Upstream`/`X-Request-Id` เว้นว่าง |

ทุกกรณีที่ไม่ใช่ HTTP 200 ภายใน 60 วินาที = ส่งไม่สำเร็จ 1 ครั้งตาม G5

### 5.5 NGINX config และรูปแบบล็อก

```nginx
log_format hw '$request_id|$msec|$upstream_addr|$upstream_response_time|$request_time|$status|$request_method|$uri|hw-21a-<nonce6>';
access_log /root/hw/results/serving/nginx_access.log hw;   # โหมดจำลอง: mount ออกมาที่ hw/app/logs/nginx_access.log
error_log  /root/hw/results/serving/nginx_error.log warn;

map $http_authorization $auth_ok { default 0; "Bearer ${AI_API_KEY}" 1; }   # แทนค่าด้วย envsubst ตอนเริ่ม container/สคริปต์

upstream detect_servers {
    least_conn;
    server 127.0.0.1:8101 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8102 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8103 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8104 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8201 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8202 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8203 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8204 max_fails=1 fail_timeout=10s;
    keepalive 64;
}

server {
    listen 8080;
    location = /lb/health { return 200 '{"status":"ok","service":"nginx"}'; }
    location /v1/ {
        if ($auth_ok = 0) { return 401; }
        proxy_pass http://detect_servers;
        proxy_next_upstream error timeout non_idempotent;
        proxy_connect_timeout 2s;
        proxy_read_timeout 60s;
        client_max_body_size 6m;
        add_header X-Request-Id $request_id always;
        add_header X-Upstream   $upstream_addr always;
    }
}
```

- `proxy_next_upstream` **ไม่ใส่ `http_500`** เพื่อให้ 1 คำขอของ Dispatcher = 1 ครั้งของ G5 (ถ้าใส่ `poison` จะถูกลองหลาย upstream ใน 1 ครั้ง และ `fail2` นับผิด)
- `non_idempotent` จำเป็นเพราะ `POST` ไม่ถูกส่งต่อ upstream อื่นโดยค่าเริ่มต้น → ทำให้ Failover ทำงานเมื่อกลุ่ม GPU 1 ถูกหยุด
- ค่า `max_fails=1 fail_timeout=10s` เป็นค่าเริ่มต้นของบทเรียน ค่าที่ใช้จริงรายงานใน `SERVING.md`
- แบบ Serving: `nginx_c1.conf` / `nginx_c2.conf` = upstream `127.0.0.1:8101` ตัวเดียว (`MAX_BATCH=1` / micro-batching) · `nginx.conf` (c3) = 8 upstream ข้างบน
- โหมดจำลอง: upstream คือ `mock-ai-0:8101` และ `mock-ai-1:8201`

---

## 6. การออกแบบ Outbox และ Dispatcher (G3 · G4 · G5 · G6)

ตัวเลขทุกตัว (`MAX_BATCH = 30` · `MAX_URGENT_BATCH = 5` · `MAX_BYTES = 5 * 1024 * 1024` · `QUEUE_CAP = 200` · `URGENT_STREAK_MAX = 4` · `MAX_ATTEMPTS = 3`) อยู่ใน `web/lib/rules.ts` ไฟล์เดียว

### 6.1 G3 · ชุดด่วนไม่เกิน 5 รายการ (ที่ `POST /api/submit`)
1. ตรวจสิทธิ์: เฉพาะบทบาทผู้ส่งงาน (`staff1`/`staff2`) อื่น → 403
2. G1: `n = files.length` ต้อง `1 ≤ n ≤ 30` · ผิด → 400
3. G3: ถ้า `urgent = true` ต้อง `n ≤ 5` · `n = 6` ขึ้นไป → 400 `{"error":"ชุดด่วนส่งได้ไม่เกิน 5 รูป"}` ไม่บันทึกแถวใด
4. G2: ทุกไฟล์ต้องนามสกุล + magic bytes เป็น JPEG/PNG และ `size ≤ 5,242,880` · ผิดแม้ 1 ไฟล์ → 400
5. ทุกรายการในชุดด่วนได้ `items.urgent = true` → `data-urgent="true"`

### 6.2 G6 · เพดาน 200 และ HTTP 429 (transaction เดียวกับการ INSERT)
```sql
BEGIN;
SELECT pg_advisory_xact_lock(7006);            -- กัน staff1/staff2 ส่งพร้อมกันแล้วเกินเพดาน
SELECT count(*) AS p_q FROM items
 WHERE urgent = false AND status IN ('QUEUED','PROCESSING');
-- ถ้า urgent = false และ p_q + n > 200  → ROLLBACK แล้วตอบ 429
-- มิฉะนั้น INSERT batches + items (status 'QUEUED')  → COMMIT แล้วตอบ 201
```
- `excess = P_q + n − 200` · `Retry-After = max(60, ceil(excess / 8) * 60)` วินาที (คิดด้วยจำนวนเต็ม: `Math.max(60, Math.ceil(excess / 8) * 60)` โดย `excess` เป็นจำนวนเต็มบวก)
- ตัวอย่าง: `P_q + n` = 201 → `60` · 208 → `60` · 209 → `120` · 216 → `120` · 217 → `180`
- ตอบ `HTTP 429` + header `Retry-After` + JSON `{"error":"คิวรูปปกติเต็ม ลองใหม่ใน <x> วินาที","retry_after":x}` → หน้า `/submit` แสดงใน `submit-error`
- ชุดด่วน (`urgent = true`) **ข้ามการตรวจนี้** และไม่ถูกนับใน `P_q`
- ไฟล์รูปเขียนลง volume ก่อน COMMIT ในโฟลเดอร์ชั่วคราว ย้ายเข้าที่จริงหลัง COMMIT · ROLLBACK → ลบทิ้ง

### 6.3 G4 · ลำดับ 4 : 1 และ `data-seq`
- ตาราง `dispatcher_state` (1 แถว `id = 1`): `paused` · `consecutive_urgent` (จำนวนด่วนที่หยิบติดกันนับจากปกติรายการล่าสุด) · `next_seq`
- Worker แต่ละตัว (ค่าเริ่มต้น 4 ตัว) หยิบงานด้วย **claim transaction** ที่ serialize ผ่านการล็อกแถว `dispatcher_state`:

```sql
BEGIN;
SELECT paused, consecutive_urgent, next_seq FROM dispatcher_state WHERE id = 1 FOR UPDATE;
-- paused = true → COMMIT แล้วรอ 100 ms
SELECT EXISTS (SELECT 1 FROM items WHERE status = 'QUEUED' AND urgent = false) AS has_normal;
-- force_normal = has_normal AND consecutive_urgent >= 4
-- force_normal = true  → หยิบปกติที่เก่าสุดเท่านั้น
SELECT id, urgent FROM items
 WHERE status = 'QUEUED' AND urgent = false
 ORDER BY enqueue_order LIMIT 1 FOR UPDATE SKIP LOCKED;
-- force_normal = false → ด่วนที่เก่าสุดก่อน ไม่มีด่วนจึงได้ปกติที่เก่าสุด
SELECT id, urgent FROM items
 WHERE status = 'QUEUED'
 ORDER BY urgent DESC, enqueue_order LIMIT 1 FOR UPDATE SKIP LOCKED;
UPDATE items SET status = 'PROCESSING', seq = :next_seq + 1, attempts = 1, picked_at = now() WHERE id = :id;
UPDATE dispatcher_state
   SET next_seq = next_seq + 1,
       consecutive_urgent = CASE WHEN :picked_urgent THEN consecutive_urgent + 1 ELSE 0 END
 WHERE id = 1;
COMMIT;   -- ส่ง HTTP นอก transaction
```

- ตรรกะ: ถ้ามีปกติรอและหยิบด่วนติดกันครบ 4 แล้ว → บังคับหยิบปกติที่เก่าสุด (`strict`) · มิฉะนั้นเลือกด่วนที่เก่าสุดก่อน ถ้าไม่มีด่วนจึงหยิบปกติ · หยิบปกติเมื่อใด `consecutive_urgent = 0`
- `FOR UPDATE SKIP LOCKED` กันไม่ให้ 2 worker หยิบแถวเดียวกัน และไม่รอแถวที่ถูกล็อก · การล็อก `dispatcher_state` ทำให้ `seq` และตัวนับ 4 : 1 เรียงตรงแม้มีหลาย worker
- `seq` ให้ครั้งเดียวตอนหยิบครั้งแรก (เริ่มที่ 1 หลัง `POST /api/test/reset` ตั้ง `next_seq = 0`) การลองซ้ำไม่เปลี่ยน `seq` และไม่แตะตัวนับ
- ค่าขอบ: ด่วนติดกัน 3 + มีปกติรอ → ถัดไปเป็นด่วนได้ · ด่วนติดกัน 4 + มีปกติรอ → ถัดไปต้องปกติ · ไม่มีปกติรอ → ด่วนติดกันกี่รายการก็ได้
- สมมติฐาน: ถ้าตัวนับเกิน 4 ระหว่างไม่มีปกติรอ แล้วมีปกติเข้ามา รายการถัดไปเป็นปกติทันที (ไม่ทำให้เกิดด่วนติดกันเกิน 4 ขณะมีปกติรอ)
- ผลที่คาดของ V9 (หยุด → ปกติ 10 → ด่วน 5 + 5 → เปิด): `seq` 1–4 ด่วน · 5 ปกติ · 6–9 ด่วน · 10 ปกติ · 11–12 ด่วน · 13–20 ปกติ → ด่วนครบ 10 ก่อนปกติรายการที่ 3 (`seq` 13)

### 6.4 G5 · ส่งรวมไม่เกิน 3 ครั้ง
- Worker ที่หยิบได้ส่ง `POST /v1/detect` พร้อม `X-Attempt = attempts` และ timeout 60 วินาที (AbortController)
- **สำเร็จ** (HTTP 200 + `answer` ผ่าน schema): `evaluateStatus({P, NH, NM, NV})` → บันทึก `status` = `original_status` = ผลที่คิดได้ · `cnt_*` · `detections` · `x_upstream` · `x_request_id` · `finished_at`
- **ล้มเหลว** (ไม่ใช่ 200 · timeout · เชื่อมต่อไม่ได้ · schema ผิด): บันทึก `last_error` และ header ที่ได้รับ (ถ้ามี)
  - `attempts < 3` → `UPDATE items SET attempts = attempts + 1` แล้วส่งซ้ำทันทีด้วย `X-Attempt` ใหม่
  - `attempts = 3` → `status = 'ERROR'` · `original_status = 'ERROR'` · ไม่มีครั้งที่ 4 (`CHECK (attempts <= 3)` กันอีกชั้น)
- ผู้ส่งงานส่งรูปเดิมใหม่ได้ → เป็นรายการใหม่ `attempts` เริ่ม 0
- กู้คืนเมื่อ Dispatcher เริ่มใหม่: แถว `PROCESSING` ค้างจากรอบก่อน ถือว่าครั้งล่าสุดล้มเหลว → `attempts < 3` กลับเป็น `QUEUED` (คง `seq` เดิม) · `attempts = 3` → `ERROR`
- ค่าขอบ: ล้มเหลว 2 ครั้งแล้วครั้งที่ 3 สำเร็จ → ผลปกติ `data-attempts=3` · ล้มเหลว 3 ครั้ง → `ERROR` `data-attempts=3`

### 6.5 สถิติ upstream และ `data-state` ของ `/telemetry`
- แยก `X-Upstream` ด้วย `", "`: ที่อยู่ตัวสุดท้าย = ผู้ตอบ → `response_count + 1` · `last_response_at = now()` · ถ้า 200 → `last_ok_at` · ไม่ใช่ 200 → `last_fail_at` · ที่อยู่ก่อนหน้า (NGINX ลองแล้วเชื่อมต่อไม่ได้) → `last_fail_at = now()`
- `data-count` = `response_count` ตั้งแต่ reset · `data-upstream` = ที่อยู่ตาม `X-Upstream`
- `data-state = "down"` เมื่อ (ก) คำขอล่าสุดไป upstream นี้ล้มเหลว (`last_fail_at > last_ok_at`) หรือ (ข) ไม่มีคำตอบจาก upstream นี้ใน 30 วินาทีล่าสุดขณะที่ upstream อื่นมี · มิฉะนั้น `"up"`
- `telemetry-pending` = `count(*) WHERE urgent = false AND status IN ('QUEUED','PROCESSING')` (ค่าเดียวกับ `P_q` ของ G6)

---

## 7. ข้อกำหนดของเว็บเพื่อการตรวจ (ครบ 5 ส่วน · README L725–808)

### ส่วนที่ 1 · การเปิดระบบ
```bash
cd hw/app
cp .env.example .env
docker compose up -d --build
```
- หลังคำสั่งที่ 3 จบ `GET http://127.0.0.1:3430/api/health` ตอบ 200 `{"status":"ok"}` ภายใน **600 วินาที** โดยไม่ต้องแก้ไฟล์ใด (`web` รอ `db` healthy แล้ว migrate + seed เอง)
- `hw/app/.env.example` (โหมดจำลอง): `AI_MODE=mock` · `AI_BASE_URL=http://nginx:8080` · `AI_API_KEY=hw-mock-api-key` · `ENABLE_TEST_API=1` · `TEST_KEY=hw-test-key` · `BUG_MODE=0` · `MOCK_DELAY_MS=200` · `STUDENT_TAG=hw-21a-<nonce6>` · `VAST_INSTANCE_ID=` (ว่างในโหมดจำลอง) · `TZ=Asia/Bangkok`
- ชื่อ service ใน `docker-compose.yml`: `web` · `db` · `nginx` · `mock-ai-0` · `mock-ai-1` (Dispatcher รันใน process ของ `web` ไม่เพิ่ม service)
- NGINX โหมดจำลอง: `least_conn` + Failover (`proxy_next_upstream error timeout non_idempotent` · `max_fails=1 fail_timeout=10s`) + `log_format hw` เขียนที่ `hw/app/logs/nginx_access.log` (bind mount)
- ชุด 30 รายการได้สถานะสุดท้ายครบภายใน **60 วินาที** (200 ms ต่อรายการ ÷ 4 worker × 2 upstream ≈ 2 วินาที)

### ส่วนที่ 2 · บัญชีทดสอบ (seed อัตโนมัติ · รหัสผ่านทุกบัญชี `Hw-test-pass` ใช้ได้เฉพาะโหมดจำลอง)

| ชื่อผู้ใช้ | บทบาท | หน่วยงาน | ในเรื่องนี้ | เข้าได้ |
|---|---|---|---|---|
| `staff1` | ผู้ส่งงาน | `U1` | หัวหน้ากะไซต์ 1 | `/submit` · `/results` (เฉพาะ `U1`) |
| `staff2` | ผู้ส่งงาน | `U2` | หัวหน้ากะไซต์ 2 | `/submit` · `/results` (เฉพาะ `U2`) |
| `reviewer1` | ผู้ตรวจทาน | ทุกหน่วยงาน | ผู้จัดการความปลอดภัย | `/results` (ทุกไซต์ + แก้ผล) · `/report` (+ CSV) |
| `admin1` | ผู้ดูแลระบบ | — | เจ้าหน้าที่ไอที | `/telemetry` เท่านั้น |

### ส่วนที่ 3 · ตัวประมวลผลจำลองและ API สำหรับทดสอบ
- `mock-ai-0` (พอร์ต 8101) และ `mock-ai-1` (พอร์ต 8201) ใช้ API contract หัวข้อ 5 (`GET /health` · `POST /v1/detect` · ตรวจ Bearer key) · หน่วง `MOCK_DELAY_MS` ms ต่อรายการ
- ลำดับการตัดสินจากชื่อไฟล์ (ตัด path และนามสกุลแล้ว ไม่สนตัวพิมพ์):
  1. มี `poison` → HTTP 500 ทุกครั้ง
  2. มี `fail2` → `X-Attempt` = 1 หรือ 2 → HTTP 500 · ≥ 3 → ตอบปกติ
  3. จับ `^p(\d+)_nh(\d+)_nm(\d+)_nv(\d+)(_.*)?$` (มีข้อความต่อท้ายได้ เช่น `p6_nh0_nm1_nv3_a.jpg`) → `answer = {P, NH, NM, NV}`
  4. ไม่ตรงรูปแบบ หรือค่าใดเกิน 999 → ค่าตั้งต้น `p3_nh0_nm0_nv0` (`{"P":3,"NH":0,"NM":0,"NV":0}`)
  5. สร้าง `raw.boxes` จำนวนตรงกับ `answer` (`conf: 0.9000` ≥ `conf_threshold: 0.25`)
- Test API (เปิดเมื่อ `ENABLE_TEST_API=1` · ต้องมี `X-Test-Key: hw-test-key` ไม่ตรง → 403):
  - `POST /api/test/reset` → ล้าง `items` `batches` `detections` `overrides` `upstream_stats` และไฟล์อัปโหลด คงบัญชีผู้ใช้ · `dispatcher_state` = `paused=false, consecutive_urgent=0, next_seq=0` → `200 {"ok":true}`
  - `POST /api/test/dispatcher` body `{"paused": true}` / `{"paused": false}` → `200 {"paused": ...}`

### ส่วนที่ 4 · หน้าเว็บและ data-testid

| หน้า | เส้นทาง | `data-testid` | ใครเข้าได้ |
|---|---|---|---|
| เข้าสู่ระบบ | `/login` | `login-username` · `login-password` · `login-submit` · `login-error` | ทุกคน |
| ส่งงาน | `/submit` | `submit-files` (`<input type="file" multiple accept=".jpg,.jpeg,.png">`) · `submit-urgent` (checkbox) · `submit-send` · `submit-error` | ผู้ส่งงาน |
| ผล | `/results` | `result-row` (1 แถวต่อรายการ) · ปุ่ม `override-open` ในแถว (เฉพาะผู้ตรวจทาน) | ผู้ส่งงาน (ไซต์ตัวเอง) · ผู้ตรวจทาน |
| แก้ผล | กล่องโต้ตอบใน `/results` | `override-status` (select: OK/WARN/ALERT/INVALID) · `override-reason` · `override-submit` · `override-error` | ผู้ตรวจทาน |
| รายงานรายวัน | `/report` | `report-date` (`<input type="date">`) · `report-row` (1 แถวต่อไซต์) · `report-export-csv` | ผู้ตรวจทาน |
| สถานะระบบ | `/telemetry` | `telemetry-pending` · `upstream-row` (1 แถวต่อ upstream) | ผู้ดูแลระบบ |
| ทุกหน้า | footer | `build-stamp` = `STUDENT_TAG` · `AI_MODE` · short commit · เวลา UTC ของเซิร์ฟเวอร์ (+ instance id ของ Vast.ai ในโหมด GPU) | — |

**แอตทริบิวต์ที่ต้องมี**
- `result-row`: `data-item` (ชื่อไฟล์) · `data-unit` · `data-urgent` (`true`/`false`) · `data-status` · `data-original-status` · `data-seq` (เริ่ม 1 · ว่างเมื่อยังไม่ถูกหยิบ) · `data-attempts` (0–3) · `data-upstream` · `data-request-id` · แสดง `P` `NH` `NM` `NV` ในแถว
- `report-row`: `data-unit` · `data-ok-rate` (`90.0` หรือ `NA`) · `data-alert` (`red`/`none`) · `data-total` · `data-n-ok` · `data-n-warn` · `data-n-alert` · `data-n-invalid` · `data-n-error`
- `upstream-row`: `data-upstream` · `data-state` (`up`/`down`) · `data-count`
- `/results` หน้าเดียวไม่แบ่งหน้า (≥ 300 แถว) ใหม่อยู่บน · `/report` เปิดมาเป็นวันนี้ตาม Asia/Bangkok · `total` = `OK + WARN + ALERT + INVALID + ERROR` (เฉพาะที่ได้สถานะสุดท้าย)
- คำขอที่ถูกปฏิเสธแสดงข้อความใน `submit-error`/`override-error` และไม่บันทึกรายการใดในชุด · G6 ตอบ 429 + `Retry-After` ที่ API ส่งชุด
- ผู้ไม่มีสิทธิ์ → redirect `/login` หรือ 403

### ส่วนที่ 5 · สิ่งที่ชุดทดสอบของผู้สอนตรวจ (หมวด V · 22 คะแนน · K14)

| รหัส | ตรวจอะไร | กลไกที่รองรับในระบบนี้ |
|---|---|---|
| **V1** | เปิดระบบ · `/api/health` · ล็อกอิน 4 บัญชี · รหัสผิดเข้าไม่ได้ · รายการปกติได้ `OK` | compose + auto migrate/seed · `gate.jpg` → ค่าตั้งต้น `p3_nh0_nm0_nv0` → `OK` |
| **V2** | R1 ค่าขอบ NH = 0 · 1 · 2 | `evaluateStatus` · `NH >= 1` → `ALERT` |
| **V3** | R2 ค่าขอบ NM = 0 · 1 · 2 · 3 | `NM === 1` → `WARN` · `NM >= 2` → `ALERT` |
| **V4** | R3 ค่าขอบ P = 4, NV = 1 · 2 · 3 | จำนวนเต็ม `NV * 100 <= 50 * P` → `WARN` มิฉะนั้น `ALERT` |
| **V5** | R4 ค่าขอบ P = 0 · 1 · 2 · 15 · 16 · 17 | `P === 0 \|\| P >= 16` → `INVALID` |
| **V6** | G7 | ลำดับ `INVALID > ALERT > WARN > OK` (`p16_nh1_nm0_nv0` → `INVALID`) |
| **V7** | G1 30/31 · G2 5,242,880/5,242,881 ไบต์ | ตรวจครบก่อน INSERT ใน `POST /api/submit` |
| **V8** | G3 ด่วน 5 รับ / 6 ปฏิเสธ · `data-urgent` | `MAX_URGENT_BATCH = 5` |
| **V9** | G4 ลำดับ `data-seq` | claim transaction หัวข้อ 6.3 + `POST /api/test/dispatcher` |
| **V10** | G5 `fail2` → ผลปกติ attempts 3 · `poison` → `ERROR` attempts 3 | `X-Attempt` + loop หัวข้อ 6.4 |
| **V11** | G6 ค้าง 200 รับ · 201 → 429 + `Retry-After: 60` · ด่วนยังรับ | advisory lock + สูตรหัวข้อ 6.2 |
| **V12** | G8 สิทธิ์ · เหตุผล 9/10/11 · สถานะเดิมยังอยู่ | `[...reason.trim()].length >= 10` + `overrides` เพิ่มอย่างเดียว |
| **V13** | G9 · G10 (89.9/90.0/90.1) · ไม่นับ `INVALID` · เปลี่ยนตามการแก้ผล · CSV | `rate10 = floor((2000*OK + D) / (2*D))` · แดงเมื่อ `rate10 < 900` · `/api/report.csv` 9 คอลัมน์ |
| **V14** | G12 | `lib/access.ts` ตรวจทั้ง middleware และทุก API |
| **V15** | ส่ง 30 รายการ → `upstream-row` 2 แถว `data-count` > 0 + log มี 2 upstream | `least_conn` + 4 worker พร้อมกัน |
| **V16** | stop `mock-ai-1` → รอ 10 วินาที → ส่ง 20 → ไม่มี `ERROR` | `proxy_next_upstream error timeout non_idempotent` + ลองซ้ำ G5 |
| **V17** | `BUG_MODE=1` ผิด ≥ 3 กติกา | 3 กติกาในกลุ่ม R1–R4 และ G3–G6 ตาม `BUGS-SECRET.md` |

---

## 8. โครงไฟล์เป้าหมายใต้ `hw/app/`

```text
hw/app/
├── docker-compose.yml     # web (3430) · db · nginx (8080) · mock-ai-0 · mock-ai-1
├── .env.example           # AI_MODE=mock · STUDENT_TAG=hw-21a-<nonce6> · TEST_KEY=hw-test-key
├── logs/                  # nginx_access.log · nginx_error.log (โหมดจำลอง)
├── nginx/                 # nginx.conf.template (least_conn + failover + log_format hw)
├── mock-ai/               # server ตอบจากชื่อไฟล์ p<P>_nh<NH>_nm<NM>_nv<NV> · poison · fail2
├── web/
│   ├── lib/rules.ts       # ตัวเลขกติกาทั้งหมด + evaluateStatus + BUG_MODE
│   ├── dispatcher/        # claim G4 · ส่ง + ลองซ้ำ G5 · upstream_stats
│   ├── app/               # /login /submit /results /report /telemetry /api/*
│   └── db/                # schema.sql · seed
└── ai/
    ├── train/             # เตรียม construction-site-safety รุ่น 28 · train.py (baseline.pt จบ epoch 3)
    ├── serving/           # FastAPI micro-batch · nginx.conf · nginx_c1.conf · nginx_c2.conf
    └── bench/             # วัดคุณภาพชุดลับ · loadgen · failover
```
