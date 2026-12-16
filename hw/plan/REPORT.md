# REPORT · sitegate

**run:** `sitegate-20261215-180803` · `/workspace/.agent-team/sitegate-20261215-180803` · โจทย์: สร้างระบบ SiteGate (แทร็ก A ข้อ 7 · เลขผู้สอบ 21 · ป้ายเครื่อง hw-21a-49ym0p) ครบทั้งเว็บ Next.js + PostgreSQL Outbox + Dispatcher + โหมดจำลอง NGINX/mock-ai พอร์ต 3430 และชุด AI: เทรน YOLO11s (≤ 60 นาที), Serving FastAPI Micro-batching 2 GPU หลัง NGINX least_conn, eval/loadgen/failover และ Live Training Dashboard ตามเอกสารใน /workspace/cwn-id21-track-a/hw/docs

## ตารางบล็อก (แผน vs จริง)

| บล็อก | สกิล | บัญชีแผน | บัญชีจริง | นาทีแผน | นาทีจริง | tokens (ไม่รวม cache read) | ครั้ง | สถานะ | ไฟล์ผล |
|---|---|---|---|---|---|---|---|---|---|
| **B01** | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 7.50 | 0.85 | 18,855 | 1 | ok | ✅ docker-compose.yml |
| B02 | 🖼️ image | cyolo1(ทำ) | cyolo1(ทำ) | 7.50 | 0.72 | 18,520 | 2 | ok | ✅ web/public/logo.png |
| **B03** | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 18.75 | 0.77 | 19,781 | 1 | ok | ✅ web/db/schema.sql |
| B04 | 🔍 review | yolo2(ทำ), cyolo1(ตรวจ) | yolo2(ทำ), cyolo1(ตรวจ) | 18.12 | 3.97 | 147,311 | 2 | ok | ✅ web/lib/rules.ts |
| B05 | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 7.50 | 0.55 | 15,991 | 1 | ok | ✅ nginx/nginx.conf |
| B06 | 🔍 review | yolo1(ทำ), cyolo1(ตรวจ) | yolo2(ทำ), cyolo1(ตรวจ) | 36.25 | 6.37 | 176,319 | 2 | ok | ✅ web/dispatcher/index.ts |
| **B07** | 🧠 yolo | yolo2(ทำ) | yolo1(ทำ) | 25.00 | 5.25 | 102,439 | 1 | ok | ✅ web/app/api/submit/route.ts |
| **B08** | 🧠 yolo | yolo2(ทำ) | yolo2(ทำ) | 25.00 | 2.15 | 69,423 | 1 | ok | ✅ web/app/results/page.tsx |
| B09 | 🧠 yolo | yolo1(ทำ) | yolo1(ทำ) | 25.00 | 3.13 | 318,550 | 2 | ok | ✅ ai/train/train.py |
| B10 | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 18.75 | 2.52 | 41,775 | 1 | ok | ✅ ai/serve/cluster.sh |
| B11 | 🧠 yolo | yolo1(ทำ) | yolo1(ทำ) | 12.50 | 11.68 | 251,618 | 1 | ok | ✅ ai/loadgen/loadgen.py |
| **B12** | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 18.75 | 2.93 | 37,912 | 1 | ok | ✅ TEST.md |

- tokens รวมของบล็อก **1,218,494** = ผลรวมจาก ledger ของ run (16 การเรียก) **1,218,494** ✅ ตรงกัน
- การเรียกที่ไม่ใช่บล็อก (ตรวจความพร้อม ฯลฯ): 0 ครั้ง · 0 tokens (ไม่นับในตาราง)
- เวลารวม: แผน 101.9 นาที · จริง 30.3 นาที
- บล็อกเสร็จ 12/12

## ภาพ

![Gantt จริง](gantt-actual.png)

![แผน vs จริง](compare.png)

## ความต่างระหว่างแผนกับของจริง

- B06: แผน yolo1(ทำ), cyolo1(ตรวจ) → จริง yolo2(ทำ), cyolo1(ตรวจ)
- B07: แผน yolo2(ทำ) → จริง yolo1(ทำ)
- (export ส่งเป็นฝั่ง yolo/cyolo ไม่ผูกบัญชี เพื่อให้ failover ของ agent-team ทำงาน → agent-team เลือกบัญชีในฝั่งเองตามโหลด/โควตา ดู references/run.md)

## ตัวปรับเวลา k (calib.json)

`/workspace/plans/calib.json`: {"cyolo": 0.1069, "image": 0.0956, "review": 0.19, "yolo": 0.2539}

k = นาทีจริง ÷ นาทีแผน (ก่อนคูณ k) แยกตามสกิล · `plan` ครั้งถัดไปคูณเวลาแต่ละบล็อกด้วย k ของสกิลนั้น

## บล็อกที่คลาดจากแผนมากที่สุด และรอบแก้ต่อ (เขียนเพิ่มโดยผู้สอบ)

**บล็อกที่คลาดมากที่สุด**

- **ด้านเวลา: B03** แผน 18.75 นาที ใช้จริง 0.77 นาที (เร็วกว่าแผนราว 24 เท่า) เพราะค่า k เริ่มต้นของสกิล cyolo ประเมินงานเขียน schema ไฟล์เดียวไว้สูงเกิน
- **ด้านผลกระทบ: B09** (สคริปต์เทรน) ครั้งแรกหมดเวลาที่ 600 วินาที ซึ่งเป็นค่าเริ่มต้นของ export ทุกบล็อก ทำให้ B11 ถูกบล็อกต่อ จึง resume run เดิมด้วย `--set B09.timeout=1800` (รวม B08 · B11 · B12) แล้วผ่านใน 188 วินาที
- **B02** (โลโก้) ครั้งแรกได้ `bad_output` เพราะ `codex exec` ไม่มีเครื่องมือ `image_gen` และสกิล imagegen ใช้ทางสำรองได้เฉพาะเมื่อผู้ใช้ยินยอมพร้อม `OPENAI_API_KEY` จึงเพิ่มคำสั่งให้วาดด้วย Python ไลบรารีมาตรฐาน (`make_logo.py`) แล้ว resume ผ่าน

**ข้อผิดของแผนเอง (ผู้สอบ)**

`blocks.json` รอบแรกกำหนด `output` เป็นไฟล์เดียวต่อบล็อก แต่ dag-planner แปลงเป็นคำสั่ง "เขียนเฉพาะ `<output>`" บล็อก B01 · B07 · B08 จึงเขียนเพียงไฟล์เดียว ได้แก่ compose, route submit และหน้า results ผลคือเว็บยัง build ไม่ได้ B12 รายงานตรง ๆ ใน `TEST.md` ว่าไม่ผ่าน จึงมี run ต่อ 2 run ที่ใช้ `output` แบบโฟลเดอร์:

| run | บล็อก | ผล | tokens |
|---|---|---|---|
| `sitegate-20261215-180803` (แผนหลัก) | B01–B12 | 12/12 ok แต่เว็บยัง build ไม่ได้ | 1,218,494 |
| `sitegate-fix-20261215-184250` | F1 โครง Next.js · F2 API ที่เหลือ · F3 หน้าเว็บที่เหลือ · F4 รวมระบบ | F1–F3 ok · F4 ไม่ได้ APPROVED ใน 2 รอบ เพราะผู้ตรวจพบ mock อ่านชื่อไฟล์ผิด (25/26) ไม่มี fail2/poison มี startup race และไม่มี `/lb/health` | 420,246 |
| `sitegate-fix2-20261216-004642` | G1 แก้ 4 ข้อ · G2 รวมระบบ | 2/2 ok · 26/26 ค่าขอบตรง · G5 ผ่าน · health 200 ทั้งเว็บและ NGINX | 139,118 |

รายงานและ Gantt ของ run ต่ออยู่ที่ `plan/sitegate-fix/` และ `plan/sitegate-fix2/` ส่วนโฟลเดอร์ run อยู่ที่ `agent-team/fix-runs/` · tokens รวมทั้ง 3 run = **1,777,858**

**บทเรียนที่ใส่ในแผนแทร็ก B แล้ว:** กำหนด `output` เป็นโฟลเดอร์ · ตั้ง `timeout` ตามขนาดบล็อก (S 1200 · M 1800 · L 2400 วินาที) · ให้บล็อกรวมระบบแก้จุดเชื่อมต่อได้

## หมายเหตุเรื่องบัญชี

ตอนรัน SiteGate ทั้ง 3 run ช่อง `yolo1` และ `yolo2` ล็อกอินด้วยบัญชี Claude เดียวกัน เนื่องจากบริษัทมีบัญชี Claude Code เพียงบัญชีเดียว ผู้สอบยืนยันด้วย `/status` ของทั้งสองช่องเมื่อ 16 ธ.ค. 2569 ว่าอีเมลตรงกัน ดังนั้น:

- ทีมจริงของ SiteGate คือ Claude 1 บัญชี (ช่อง `yolo1` · `yolo2`) + Codex 1 บัญชี (ช่อง `cyolo1`) ไม่ใช่ 3 บัญชี
- ชื่อ `yolo1` / `yolo2` ในตารางข้างบนและใน `agent-team/ledger.jsonl` คือช่อง (worker) ไม่ใช่บัญชีคนละบัญชี ทั้งสองช่องใช้โควตาก้อนเดียวกัน ตัวเลขโควตาของสองช่องจึงขึ้นเท่ากันทุกครั้ง
- ผู้ตรวจไขว้ยังเป็นคนละค่าย (Codex ตรวจงาน Claude) ตามเดิม
- แทร็ก B (InvoiceFlow) แยกบัญชีครบ: `yolo1` = Claude Code บัญชีบริษัท · `yolo2` = Claude Code บัญชีส่วนตัวของผู้สอบ · `cyolo1` = Codex บัญชีส่วนตัว (แผนฟรี) ซึ่งเป็นบัญชีเดียวกับที่ใช้ใน SiteGate
