# REPORT · sitegate-fix

**run:** `sitegate-fix-20261215-184250` · `/workspace/.agent-team/sitegate-fix-20261215-184250` · โจทย์: ต่อเติมเว็บ SiteGate (แทร็ก A ข้อ 7 · เลขผู้สอบ 21 · ป้ายเครื่อง hw-21a-49ym0p) ใน /workspace/plans/sitegate/app ให้ docker compose up -d --build เปิดได้ครบและ /api/health ตอบ 200 ตามเอกสารใน /workspace/cwn-id21-track-a/hw/docs · รอบก่อนแต่ละบล็อกเขียนได้ไฟล์เดียว จึงขาดโครง Next.js, route และหน้าเว็บส่วนใหญ่

## ตารางบล็อก (แผน vs จริง)

| บล็อก | สกิล | บัญชีแผน | บัญชีจริง | นาทีแผน | นาทีจริง | tokens (ไม่รวม cache read) | ครั้ง | สถานะ | ไฟล์ผล |
|---|---|---|---|---|---|---|---|---|---|
| **F1** | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 2.00 | 7.50 | 58,454 | 1 | ok | ✅ web |
| **F2** | 🧠 yolo | yolo1(ทำ) | yolo1(ทำ) | 6.35 | 10.40 | 139,422 | 1 | ok | ✅ web/app/api |
| F3 | 🧠 yolo | yolo2(ทำ) | yolo2(ทำ) | 6.35 | 3.62 | 93,075 | 1 | ok | ✅ web/app |
| **F4** | 🔍 review | cyolo1(ทำ), yolo1(ตรวจ) | cyolo1(ทำ), yolo2(ตรวจ) | 4.28 | 7.40 | 129,295 | 4 | bad_output — ไม่ได้ APPROVED ภายใน max_rounds=2 | ✅ TEST.md |

- tokens รวมของบล็อก **420,246** = ผลรวมจาก ledger ของ run (7 การเรียก) **420,246** ✅ ตรงกัน
- การเรียกที่ไม่ใช่บล็อก (ตรวจความพร้อม ฯลฯ): 0 ครั้ง · 0 tokens (ไม่นับในตาราง)
- เวลารวม: แผน 12.6 นาที · จริง 25.3 นาที
- บล็อกเสร็จ 3/4

## ภาพ

![Gantt จริง](gantt-actual.png)

![แผน vs จริง](compare.png)

## ความต่างระหว่างแผนกับของจริง

- F4: แผน cyolo1(ทำ), yolo1(ตรวจ) → จริง cyolo1(ทำ), yolo2(ตรวจ)
- (export ส่งเป็นฝั่ง yolo/cyolo ไม่ผูกบัญชี เพื่อให้ failover ของ agent-team ทำงาน → agent-team เลือกบัญชีในฝั่งเองตามโหลด/โควตา ดู references/run.md)

## ตัวปรับเวลา k (calib.json)

`/workspace/plans/calib.json`: {"cyolo": 0.4, "yolo": 0.2803}

k = นาทีจริง ÷ นาทีแผน (ก่อนคูณ k) แยกตามสกิล · `plan` ครั้งถัดไปคูณเวลาแต่ละบล็อกด้วย k ของสกิลนั้น
