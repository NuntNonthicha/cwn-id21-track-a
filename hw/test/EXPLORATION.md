# EXPLORATION · D1 · SiteGate (แทร็ก A ข้อ 7)

| รายการ | ค่า |
|---|---|
| วันที่ / เวลา (UTC) | 2026-12-16 · 09:56 – 10:27 UTC |
| สภาพแวดล้อม | container `multi-account` · stack จาก clone ที่ `/workspace/clone-a/hw/app` (compose project `app`: `web` `db` `nginx` `mock-ai-0` `mock-ai-1`) · เว็บ `http://127.0.0.1:3430` · NGINX `http://127.0.0.1:8080` · `.env` = สำเนา `.env.example` (`AI_MODE=mock` · `BUG_MODE=0` · `ENABLE_TEST_API=1`) ไม่ได้แก้ · `build-stamp` = `hw-21a-49ym0p · mock · 0f1e931` |
| เครื่องมือ | `playwright-cli` **0.1.26** (Chromium headless, session `a`) + `curl` · สคริปต์ช่วยเล็ก ๆ ใน `/workspace/plans/sitegate/explore` (`pa` = playwright-cli ที่บันทึกทุกคำสั่งลง `cmdlog.txt` · `lg` = ล็อกอินผ่านหน้า `/login` · `sb` = ส่งชุดผ่านหน้า `/submit` · `ov` = แก้ผลผ่านกล่องแก้ผล · `apa`/`asub` = curl พร้อม cookie ของบัญชี · `tk` = Test API · `cnt` = นับแถวด้วย `GET /api/results` ของ reviewer1) · ไม่ได้ใช้สคริปต์เก่าใน `/usr/local/bin` (ชี้ไปที่ของแทร็ก B) |
| commit ที่รันอยู่ | `0f1e931` (หัว repo ตอนสำรวจ = `457e1a4` ซึ่งเปลี่ยนแค่เอกสาร/หลักฐาน D5) |
| ข้อมูลทดสอบ | ภาพจริง 64×64 จาก `ffmpeg testsrc` (JPEG/PNG/GIF) · JPEG ที่เติม COM segment ให้ได้ขนาดพอดีไบต์ (วิธีเดียวกับ `hw/test/e2e/files.ts`) · ไฟล์ปลอม (ASCII, PDF, JPEG ที่มีแค่ `FF D8 FF` + ขยะ) |
| หลักฐาน | `hw/test/evidence/exploration/CH-n/` (PNG · `cmdlog.txt` = คำสั่งและผลทุกคำสั่ง · ไฟล์ข้อความผลวัด) รวม 2.5 MB · ค่า cookie ใน log ถูกแทนด้วย `<redacted …>` และรหัสผ่าน seed ถูกแทนด้วย `<seed-password>` |

**วิธีอ่านตาราง:** คอลัมน์ "ผลที่คาด" เขียนจาก `hw/docs/REQUIREMENTS.md` (FR, G1–G12, R1–R4, AS-n) · `hw/docs/DESIGN.md` และ `hw/test/TEST-PLAN.md` ก่อนลงมือทำขั้นนั้น · "ผลที่พบ" คือสิ่งที่เห็นจริงจากหน้าเว็บ / HTTP / log / ฐานข้อมูล · ข้อสรุป: **ตรง** = ตรงกับเอกสาร · **ไม่ตรง** = ขัดกับบรรทัดที่อ้างในเอกสาร (รหัส M-n) · **ข้อสังเกต** = เอกสารไม่ได้ระบุหรือกำกวม แต่พฤติกรรมน่าตั้งคำถาม (รหัส O-n) · ข้อความที่ขึ้นต้นด้วย **สมมติฐาน** คือการเดาสาเหตุที่ยังไม่ได้พิสูจน์

**ข้อจำกัดที่ต้องบอกตรง ๆ:** ทุกใบใช้เวลาจริง 2–10 นาที (สั้นกว่า timebox 20–30 นาที) เพราะสั่งงานผ่าน CLI แบบสคริปต์ ไม่ใช่คลิกด้วยมือ · `POST /api/test/reset` ก่อนเริ่มทุกใบ · ระหว่าง CH-3 restart `web` 1 ครั้ง และหยุด `mock-ai-1` 1 ครั้ง แล้วเปิดคืน ยืนยันด้วย `docker compose ps` (ทั้ง 5 service `Up`) · ไม่ได้เปิดไฟล์ต้นฉบับของเว็บ (`hw/app/web/**`) เลย

---

## CH-1 · การส่งชุดรูป (G1–G3 · atomic · ชนิดไฟล์)

- **เวลา:** 09:56:41 – 10:01:19 UTC
- **สิ่งที่สำรวจ:** ส่งผ่านหน้า `/submit` (เลือกไฟล์แล้วกด `submit-send`) และ `POST /api/submit` ตรง · ชุด 0/30/31 · JPEG 5,242,879/880/881 ไบต์ · ไฟล์ ASCII, PDF, PDF ชื่อ `.jpg`, PNG ชื่อ `.jpg`, JPEG ชื่อ `.png`, GIF, JPEG ที่มีแค่หัวไฟล์ · `.jpeg` `.JPG` `.PNG` · ด่วน 4/5/6 · ค่า `urgent` 9 แบบ · ผิดสองข้อพร้อมกัน · ดับเบิลคลิก / คลิกซ้ำระหว่างรอ · กดส่งซ้ำหลังสำเร็จ · ชื่อไฟล์แปลก · ส่งพร้อมกันสองบัญชี · นับแถวหลังทุกขั้นด้วย `cnt`

| # | สิ่งที่ทำ | ผลที่คาด | ผลที่พบ | สรุป | หลักฐาน |
|---|---|---|---|---|---|
| 1 | `/submit` ไม่เลือกไฟล์ กดส่ง | G1 (REQ L57): 0 → ปฏิเสธ มี `submit-error` ไม่มีแถว | ฝั่งหน้าเว็บกันไว้ก่อน: `กรุณาเลือกรูปอย่างน้อย 1 รูป` · ไม่มี `POST /api/submit` · แถว 0 | ตรง | CH-1/01-empty-batch.png |
| 2 | API ส่ง multipart ที่ไม่มีไฟล์ | G1 + DESIGN §6.1 L366: 400 | 400 `{"error":"ส่งได้ชุดละ 1–30 รูป","rule":"G1"}` | ตรง | CH-1/cmdlog.txt |
| 3 | UI เลือก 31 ไฟล์ กดส่ง | G1: 31 → ปฏิเสธทั้งชุด ไม่บันทึกแถวใด | 400 · `ส่งได้ชุดละ 1–30 รูป` · แถว 0 → 0 | ตรง | CH-1/02-31-files-G1.png |
| 4 | UI เลือก 30 ไฟล์ กดส่ง | G1: 30 → รับ 30 แถว | 201 · `ส่งแล้ว 30 รูป` · แถว 30 ได้ `OK` | ตรง | CH-1/03-30-files-ok.png |
| 5 | API ชุดเดียว JPEG 5,242,879 + 5,242,880 ไบต์ | G2 (REQ L58): ทั้งคู่ ≤ 5,242,880 → รับ | 201 · `count 2` (ขนาดไฟล์ยืนยันด้วย `ls -l`) | ตรง | CH-1/cmdlog.txt |
| 6 | UI JPEG ปกติ + JPEG 5,242,881 ไบต์ | G2: เกิน 1 ไบต์ → ปฏิเสธทั้งชุด แม้มีไฟล์ดี | 400 · `ไฟล์ p5_nh0_nm0_nv0_sz5242881.jpg ใหญ่เกิน 5 MB` · แถว 32 → 32 | ตรง | CH-1/04-G2-5242881.png |
| 7 | API: ไฟล์ ASCII ชื่อ `.jpg` (คู่กับไฟล์ดี) · PDF จริง · PDF ชื่อ `.jpg` · GIF จริง | G2 + AS-4 (REQ L17): ไม่ใช่ JPG/PNG → ปฏิเสธทั้งชุด | 400 ทั้ง 4 แบบ `ไฟล์ … ไม่ใช่ภาพ JPG หรือ PNG` (`rule: G2`) · แถวไม่เพิ่ม | ตรง | CH-1/cmdlog.txt |
| 8 | API: PNG จริงตั้งชื่อ `.jpg` · JPEG จริงตั้งชื่อ `.png` | AS-4: นามสกุลกับ magic bytes "ต้องตรงทั้งคู่" → ปฏิเสธ | 400 ทั้งคู่ | ตรง | CH-1/cmdlog.txt |
| 9 | API: `.jpeg` · `.JPG` · `.PNG` | AS-4: ไม่สนตัวพิมพ์ → รับ | 201 · `count 3` | ตรง | CH-1/cmdlog.txt |
| 10 | API: `…_hdronly.jpg` = `FF D8 FF` + `GARBAGE` (เปิดเป็นภาพไม่ได้) | AS-4 ตรวจแค่ magic bytes ไม่ได้บอกว่าต้องถอดรหัสภาพได้ → คาดว่ารับ | 201 · ได้ `OK` attempts 1 (mock อ่านชื่อไฟล์ ไม่อ่านภาพ) | ข้อสังเกต (O-3) | CH-1/cmdlog.txt |
| 11 | UI ด่วน 4 และ 5 ไฟล์ | G3 (REQ L59): 4, 5 → รับ · `urgent = true` | 201 ทั้งคู่ `ส่งแล้ว n รูป (ด่วน)` · API แสดง `urgent: True` | ตรง | CH-1/cmdlog.txt |
| 12 | UI ด่วน 6 ไฟล์ | G3: 6 → ปฏิเสธทั้งชุด | 400 · `ชุดด่วนส่งได้ไม่เกิน 5 รูป` · แถวไม่เพิ่ม | ตรง | CH-1/05-urgent6-G3.png |
| 13 | API 6 ไฟล์ กับ `urgent` = `true` `on` `1` `yes` `TRUE` / `false` `0` `""` | ค่าที่หมายถึงจริง → G3 400 · ค่าเท็จ → ชุดปกติ 201 | 5 ค่าแรก 400 G3 · 3 ค่าหลัง 201 `urgent:false` | ตรง | CH-1/cmdlog.txt |
| 14 | API 6 ไฟล์ `urgent=maybe` | ไม่ได้กำหนด | 201 เป็นชุดปกติแบบเงียบ ๆ | ข้อสังเกต (O-1) | CH-1/cmdlog.txt |
| 15 | API ผิดสองข้อพร้อมกัน: ด่วน 6 + ไฟล์เกินขนาด · 31 ไฟล์ + ไฟล์ปลอม | ปฏิเสธทั้งชุด บอกเหตุอย่างน้อย 1 ข้อ | 400 `rule: G3` · 400 `rule: G1` · แถวไม่เพิ่ม | ตรง | CH-1/cmdlog.txt |
| 16 | API body JSON · multipart ที่ใช้ชื่อ field `file` แทน `files` | JSON → ปฏิเสธ · ชื่อ field ไม่ได้กำหนด | JSON 400 `ต้องส่งแบบ multipart/form-data พร้อมไฟล์รูป` · field `file` → 201 รับ | ตรง · ข้อสังเกต (O-2) | CH-1/cmdlog.txt |
| 17 | ดับเบิลคลิกปุ่มส่ง (2 ไฟล์) · คลิก 3 ครั้งด้วย JS ที่ 0/60/150 ms (30 ไฟล์) | ไม่เกิดชุดซ้ำ | ดับเบิลคลิก: `POST` 1 ครั้ง แถว +2 · ที่ 60 ms ปุ่ม `disabled` ข้อความ `กำลังส่ง…` · `POST` 1 ครั้ง แถว +30 | ตรง | CH-1/cmdlog.txt |
| 18 | หลังส่งสำเร็จ กดส่งอีกครั้งโดยไม่เลือกไฟล์ใหม่ | ไม่ส่งชุดเดิมซ้ำ | ฟอร์มล้างไฟล์แล้ว `กรุณาเลือกรูปอย่างน้อย 1 รูป` · ไม่มี `POST` ใหม่ | ตรง | CH-1/cmdlog.txt |
| 19 | API ชื่อ `../../../etc/p5_nh1_nm0_nv0.jpg` · `<img src=x onerror=alert(1)>.jpg` · `รูป หน้าประตู p5_nh1_nm0_nv0.jpg` · ชื่อยาว 249 ตัว (`p5_nh1_nm0_nv0_` + `x` ×230 + `.jpg`) | รับ ชื่อแสดงเป็นข้อความ ไม่รันสคริปต์ ไม่เขียนไฟล์นอกโฟลเดอร์ | 201 · `../` ถูกตัดเหลือชื่อฐาน → `ALERT` P5 NH1 · ชื่อ `<img…>` แสดงเป็นข้อความ (`main img` = 0, console 0 error) · ชื่อไทยไม่ตรงรูปแบบ → ค่าตั้งต้น `OK` · ไม่มี `/etc/p5*` ใน container `web` | ตรง | CH-1/06-results-odd-names.png |
| 20 | API ไฟล์ที่ `filename=` ว่าง (ในชุด 5 ไฟล์) | ไม่ได้กำหนด | 400 ทั้งชุด `ไฟล์  ไม่ใช่ภาพ JPG หรือ PNG` (ชื่อในข้อความว่าง) | ข้อสังเกต (O-4) | CH-1/cmdlog.txt |
| 21 | API staff1 และ staff2 ส่งชุด 30 ไฟล์พร้อมกัน | ทั้งสองชุดรับ แถวเพิ่ม 60 | 201 ทั้งคู่ · แถว 136 → 196 | ตรง | CH-1/cmdlog.txt |

**สิ่งที่พบ (CH-1):** ไม่พบชุดที่ผิดกติกาหลุดเข้าคิวบางส่วน — ทุกครั้งที่ได้ 400 จำนวนแถวไม่เปลี่ยน · ข้อความ error บอกกติกา (และชื่อไฟล์เมื่อเป็น G2) · ปุ่มส่งถูก disable ระหว่างรอ · ข้อสังเกต 4 ข้อ (O-1 ถึง O-4 ในตารางสรุป)

**ข้อเสนอ test case:** `TC-EXP-1` JPEG ที่มีแค่ `FF D8 FF` → ตกลงว่าต้องรับหรือปฏิเสธ แล้วเขียน assert ตามนั้น · `TC-EXP-2` `urgent=maybe` ×6 → ตกลงว่าต้อง 400 หรือเป็นชุดปกติ

---

## CH-2 · กติกาความปลอดภัย R1–R4 และลำดับ G7

- **เวลา:** 10:01:34 – 10:03:06 UTC
- **สิ่งที่สำรวจ:** ส่ง (UI, staff1) ชื่อไฟล์ค่าขอบ 30 ชื่อ + ชื่อแปลก/ผิดรูปแบบ 20 ชื่อ แล้วอ่าน `/results` ทั้ง `data-*` และเซลล์ `P` `NH` `NM` `NV` เทียบกับ `GET /api/results`

| # | สิ่งที่ทำ | ผลที่คาด | ผลที่พบ | สรุป | หลักฐาน |
|---|---|---|---|---|---|
| 1 | `p5_nh0/nh1/nh2_nm0_nv0` | R1 (REQ L76): `OK` · `ALERT` · `ALERT` | `OK` · `ALERT` · `ALERT` | ตรง | CH-2/results-table.txt |
| 2 | `p5_nh0_nm0/nm1/nm2/nm3_nv0` | R2 (REQ L77–78): `OK` · `WARN` · `ALERT` · `ALERT` | ตรงทั้ง 4 | ตรง | CH-2/results-table.txt |
| 3 | `p4_nh0_nm0_nv1/nv2/nv3` | R3 (REQ L79): 25% `WARN` · 50% พอดี `WARN` · 75% `ALERT` | `WARN` · `WARN` · `ALERT` | ตรง | CH-2/results-table.txt |
| 4 | R3 ที่ P อื่น: `p3 nv1` (33%) · `p3 nv2` (67%) · `p1 nv1` (100%) · `p2 nv1` (50%) · `p5 nv2/nv3` · `p15 nv7` (46.7%) · `p15 nv8` (53.3%) | `NV×100 ≤ 50×P` → `WARN` มิฉะนั้น `ALERT` | `WARN` `ALERT` `ALERT` `WARN` `WARN` `ALERT` `WARN` `ALERT` | ตรง | CH-2/results-table.txt |
| 5 | `p0` `p1` `p2` `p15` `p16` `p17` (`_nh0_nm0_nv0`) | R4 (REQ L80–81): `INVALID` `OK` `OK` `OK` `INVALID` `INVALID` | ตรงทั้ง 6 | ตรง | CH-2/results-table.txt |
| 6 | G7: `p16_nh1_nm0_nv0` · `p5_nh0_nm1_nv3` · `p0_nh0_nm0_nv1` · `p5_nh0_nm1_nv1` · `p4_nh0_nm1_nv3` · `p0_nh1_nm2_nv0` · `p16_nh0_nm1_nv0` | G7 (REQ L63) + AS-3 (L16): `INVALID` · `ALERT` · `INVALID` · `WARN` · `ALERT` · `INVALID` · `INVALID` | ตรงทั้ง 7 | ตรง | CH-2/results-table.txt |
| 7 | `p5_nh1_nm0_nv0_a.jpg` · `P5_NH1_NM0_NV0.jpg` · `.png` · `.jpeg` · `p5_nh1_nm0_nv0_.jpg` | DESIGN §7 L462–465: ตัดนามสกุล ไม่สนตัวพิมพ์ ข้อความต่อท้าย `_…` ได้ → `ALERT` | `ALERT` P5 NH1 ทั้ง 5 | ตรง | CH-2/results-table.txt |
| 8 | `p05_nh01_nm00_nv00.jpg` (ศูนย์นำหน้า) | อ่านเป็นฐาน 10 → `ALERT` P5 NH1 | `ALERT` P5 NH1 NM0 NV0 | ตรง | CH-2/results-table.txt |
| 9 | ผิดรูปแบบ: `p5_nh1_nm0` (ไม่มี nv) · `…nv0x` · `…nv0-a` · `x_p5_nh1…` · `p5_nh_nm0_nv0` · `p-1_…` · `p5_nh1_nm0_nv0.jpg.jpg` | AS-2 (REQ L15): ไม่ตรงรูปแบบ → ค่าตั้งต้น `p3_nh0_nm0_nv0` → `OK` | ทั้ง 7 ได้ `OK` P3 · หน้าเว็บไม่บอกว่าใช้ค่าตั้งต้น ทั้งที่หลายชื่อ "ดูเหมือน" NH1 | ตรงตาม AS-2 · ข้อสังเกต (O-5) | CH-2/results-table.txt |
| 10 | ค่าเกิน 999: `p1000_…` · `p5_nh1000_…` · ค่า 999 พอดี: `p999_…` · `p5_nh999_…` | AS-2: เกิน 999 → ค่าตั้งต้น `OK` · 999 → ใช้ค่าจริง | `OK` P3 ×2 · `INVALID` P999 · `ALERT` NH999 | ตรง | CH-2/results-table.txt |
| 11 | `p5_nh0_nm0_nv0_nh1.jpg` (ส่วนต่อท้ายดูเหมือนค่า) | ส่วนต่อท้ายไม่ถูกอ่าน → `OK` P5 NH0 | `OK` P5 NH0 | ตรง | CH-2/results-table.txt |
| 12 | `p5_nh1_nm0_nv0_poisonless.jpg` | DESIGN L463: "มี `poison`" → 500 ทุกครั้ง → `ERROR` attempts 3 | `ERROR` attempts 3 · เซลล์ P/NH/NM/NV แสดง `0 0 0 0` (API `p=0`…) · เซลล์สถานะแสดง `HTTP 500: <!DOCTYPE HTML> <html …` | ตรง · ข้อสังเกต (O-6 · O-7 · O-8) | CH-2/row-text.txt |
| 13 | `p4_nh0_nm0_nv2_fail2.jpg` | G5 + DESIGN L464: ล้ม 2 ครั้ง ครั้งที่ 3 ได้ผลปกติ → `WARN` attempts 3 | `WARN` attempts 3 | ตรง | CH-2/results-table.txt |
| 14 | เทียบ `data-status` `data-original-status` `data-seq` `data-attempts` และเซลล์ P/NH/NM/NV กับ `GET /api/results` ทุกแถว | FR-06 (REQ L34): ตรงกัน | 50 แถว ไม่ตรง 0 · หัวตารางเรียง P NH NM NV ถูกคอลัมน์ | ตรง | CH-2/ui-vs-api.txt · 01-results.png |
| 15 | ลำดับแถวในหน้า `/results` | FR-06: ใหม่อยู่บน | เรียง `seq` 50 → 1 | ตรง | CH-2/results-table.txt |

**สิ่งที่พบ (CH-2):** R1–R4 และ G7 ถูกทุกจุดขอบที่ลอง (รวม R3 ที่ P คี่และ 50% พอดีที่ P = 2, 4) · ไม่พบสถานะที่แสดงผิดคอลัมน์ · ข้อสังเกต O-5 ถึง O-8

**ข้อเสนอ test case:** `TC-EXP-3` `p15_nh0_nm0_nv7` → `WARN` และ `p15_nh0_nm0_nv8` → `ALERT` (ขอบ R3 ที่ P คี่ ซึ่ง TEST-PLAN ยังไม่มี) · `TC-EXP-4` `p5_nh1_nm0.jpg` (ไม่มี nv) → assert ค่าตั้งต้น P3 เพื่อตรึง AS-2

---

## CH-3 · คิว Dispatcher · ลองซ้ำ · 429 · NGINX

- **เวลา:** 10:03:25 – 10:09:10 UTC
- **สิ่งที่สำรวจ:** หยุด Dispatcher แล้วส่งปกติ/ด่วนสลับกัน · ด่วนล้วนแล้วตามด้วยปกติ · `fail2`/`poison` พร้อมนับบรรทัด `nginx_access.log` · เติมคิวให้ `P_q` = 199/200 แล้วทดสอบ 429 และ `Retry-After` · ยิงพร้อมกัน 20 คำขอที่ `P_q` = 190 · `docker compose restart web` ระหว่างมีงาน `PROCESSING` · `docker compose stop mock-ai-1` · เรียก NGINX ตรง

| # | สิ่งที่ทำ | ผลที่คาด | ผลที่พบ | สรุป | หลักฐาน |
|---|---|---|---|---|---|
| 1 | หยุด Dispatcher · ส่งตามลำดับ ปกติ N01–05 → ด่วน U01–05 → ปกติ N06–10 → ด่วน U06–10 · `GET /api/telemetry` (admin1) | FR-09 (REQ L37): `pending` = ปกติ 10 (ไม่นับด่วน) | `{"pending":10,"paused":true,…}` | ตรง | CH-3/cmdlog.txt |
| 2 | เปิด Dispatcher แล้วอ่าน `seq` | G4 (REQ L60) + DESIGN L417: U01–04, N01, U05–08, N02, U09–10, N03–N10 | `1:U01 2:U02 3:U03 4:U04 5:N01 6:U05 … 9:U08 10:N02 11:U09 12:U10 13:N03 … 20:N10` | ตรง | CH-3/g4-seq.txt · 01-g4-results.png |
| 3 | หยุด → ด่วน V1–V10 (2 ชุด ไม่มีปกติรอ) → เปิด | G4: ไม่มีปกติรอ → ด่วนติดกันกี่ใบก็ได้ | `21–30: V1–V10` | ตรง | CH-3/g4-seq.txt |
| 4 | หยุด → ปกติ X1 แล้วด่วน W1–W5 → เปิด (ตัวนับด่วนค้างที่ 10) | DESIGN L416: ตัวนับเกิน 4 แล้วมีปกติเข้ามา → ปกติทันที · หลัง X1 ไม่มีปกติรอ → W1–W5 ติดกันได้ | `31:X1 32–36:W1–W5` | ตรง | CH-3/g4-seq.txt |
| 5 | หยุด → ปกติ Y1 Y2 แล้วด่วน Z1–Z3 → เปิด (ตัวนับ = 5) | ปกติ Y1 ก่อน → Z1–Z3 → Y2 | `37:Y1 38–40:Z1–Z3 41:Y2` | ตรง | CH-3/g4-seq.txt |
| 6 | ส่ง `…_fail2.jpg` `fail2.jpg` `…_poison.jpg` `poison.jpg` แล้วนับบรรทัด NGINX ที่เกิดใหม่ | G5 (REQ L61): fail2 → ผลปกติ attempts 3 · poison → `ERROR` attempts 3 · ไม่มีครั้งที่ 4 → 12 บรรทัดพอดี | fail2 `WARN`/`OK` attempts 3 · poison `ERROR` attempts 3 ทั้งคู่ · NGINX 12 บรรทัด (500 ×10, 200 ×2) ทุกบรรทัดปิดด้วย `hw-21a-49ym0p` | ตรง | CH-3/nginx-fail2-poison.txt |
| 7 | หลังทุกอย่างปกติ ส่ง `poison_only.jpg` 1 ใบ แล้วดู telemetry | DESIGN L432 (ก): upstream ที่คำขอล่าสุดล้มเหลว → `down` | ทั้งสอง upstream `down` (`last_fail_at > last_ok_at`) ทั้งที่ container ทำงานปกติ | ตรงตาม DESIGN · ข้อสังเกต (O-9) | CH-3/cmdlog.txt (AFTER-POISON) |
| 8 | หยุด Dispatcher · เติม `P_q` = 199 · ส่ง 1 ใบ แล้วอีก 1 ใบ | G6 (REQ L62): 200 → รับ · 201 → 429 `Retry-After: 60` | 201 แล้ว 429 `retry-after: 60` · body `{"error":"คิวรูปปกติเต็ม ลองใหม่ใน 60 วินาที","rule":"G6","retry_after":60}` | ตรง | CH-3/cmdlog.txt |
| 9 | ที่ `P_q` = 200 ส่ง n = 8, 9, 16, 17, 30 | DESIGN L380–381: 208 → 60 · 209 → 120 · 216 → 120 · 217 → 180 · 230 → 240 | `60` `120` `120` `180` `240` | ตรง | CH-3/cmdlog.txt |
| 10 | ที่ `P_q` = 200 ส่งด่วน 5 ใบ | G6: ด่วนไม่ถูกนับ ไม่ถูกปฏิเสธ | 201 · `pending` ยัง 200 | ตรง | CH-3/cmdlog.txt |
| 11 | ที่ `P_q` = 200 ส่งด่วน 6 ใบ · ไฟล์ปลอม 1 ใบ | กติกาของตัวเอง (G3/G2) ไม่ใช่ 429 | 400 `rule: G3` · 400 `rule: G2` | ตรง | CH-3/cmdlog.txt |
| 12 | ส่ง 1 ใบผ่าน UI ที่ `P_q` = 200 | DESIGN L382: `submit-error` บอกเหตุและเวลารอ | 429 · `คิวรูปปกติเต็ม ลองใหม่ใน 60 วินาที` | ตรง | CH-3/02-ui-429.png |
| 13 | reset · เติม `P_q` = 190 · ยิงพร้อมกัน 20 คำขอ n = 1 (staff1/staff2 สลับ) | NFR-06 advisory lock: รับไม่เกิน 10 · `pending` = 200 | 201 ×10 · 429 ×10 · `pending` 200 | ตรง (ลอง 1 รอบ) | CH-3/g6-concurrent.txt |
| 14 | เปิด Dispatcher กับคิว 200 ใบ · 2 วินาทีต่อมา `docker compose restart web` (ตอนนั้น `PROCESSING` 4 ใบ) | DESIGN L426: แถว `PROCESSING` ค้าง → กลับ `QUEUED` คง `seq` เดิม · ไม่มีงานค้าง · attempts ≤ 3 | health กลับใน 2 วินาที · 15 วินาทีต่อมา `OK` 200/200 · 4 ใบ attempts 2 (ที่เหลือ 1) · `seq` ไม่ซ้ำ | ตรง | CH-3/restart.txt |
| 15 | `docker compose stop mock-ai-1` รอ 10 วินาที ส่ง 20 ใบ (UI) | NFR-03 (REQ L93): ไม่มี `ERROR` | `OK` 20/20 attempts 1 · 18 ใบ upstream `172.19.0.2:8101` · 2 ใบ `172.19.0.4:8201, 172.19.0.2:8101` (NGINX ลองตัวถัดไปเอง) · เปิด `mock-ai-1` คืน `docker compose ps` ครบ 5 `Up` | ตรง | CH-3/nginx-failover.txt |
| 16 | เปิด `/telemetry` (admin1) ขณะ `mock-ai-1` หยุด | FR-09: ตัวที่หยุด `down` อีกตัว `up` | `172.19.0.2:8101 up 23` · `172.19.0.4:8201 down 3` | ตรง | CH-3/03-telemetry-mock1-stopped.png |
| 17 | NGINX ตรง: `/lb/health` · ไม่มี key · `Bearer wrong` · key ถูก · ไฟล์ 32 MB + 100 ไบต์ · `GET /` · ค้นค่า key ใน log | DESIGN §5.1/§5.2 (L253, L261, L266, L270–272): 200 · 401 · 401 · 200 พร้อม `X-Request-Id` `X-Upstream` · 413 · ไม่มี key ใน log | 200 · 401 (ไม่มี `X-Upstream`) · 401 (ไม่มี `X-Upstream`) · 200 มีทั้งสอง header · 413 · 401 · ค่า key ใน log 0 บรรทัด · บรรทัดที่ไม่มีป้าย 0 | ตรง | CH-3/nginx-direct.txt |
| 18 | NGINX ตรง: `Authorization: bearer hw-mock-api-key` และ `Bearer HW-MOCK-API-KEY` | DESIGN L261: "NGINX ตรวจก่อนส่งต่อ ขาดหรือผิด → `401`" (upstream ตรวจซ้ำ) | ได้ 401 แต่ **มี `X-Upstream`** ทั้งสองแบบ = NGINX ส่งต่อไป upstream แล้ว upstream เป็นผู้ปฏิเสธ | **ไม่ตรง (M-2)** | CH-3/nginx-direct.txt |
| 19 | ดู body จาก `POST /v1/detect` (ชื่อ `p6_nh0_nm1_nv3.jpg`) และนับตาราง `detections` | DESIGN §7 ส่วนที่ 3 L467: mock สร้าง `raw.boxes` จำนวนตรงกับ `answer` (`conf 0.9000` ≥ `conf_threshold 0.25`) · §5.3 L276–298 มี `server` `conf_threshold` `imgsz` · §6.4 L421 บันทึก `detections` | `{"answer":{"P":6,"NH":0,"NM":1,"NV":3},"raw":{"boxes":[]}}` (ไม่มี `conf_threshold` `server` `imgsz`) · `detections` = 0 แถว ขณะที่ผลรวม `cnt_*` ของรายการ = 1,117 | **ไม่ตรง (M-1)** | CH-3/nginx-direct.txt |

**สิ่งที่พบ (CH-3):** ไม่พบลำดับที่ผิด G4 (รวมกรณีตัวนับค้างจากช่วงไม่มีปกติรอ) · retry ไม่เกิน 3 · 429 และ `Retry-After` ถูกทุกจุด · ไม่พบงานค้าง `PROCESSING` หลัง restart · Failover ผ่าน · ไม่พบ race ของ G6 ที่ความพร้อมกัน 20 (ลองรอบเดียว — ไม่ได้พิสูจน์ว่าไม่มี race ที่ความพร้อมกันสูงกว่านี้) · ไม่ตรงกับ DESIGN 2 ข้อ (M-1, M-2) และข้อสังเกต O-9
- **M-2 สมมติฐาน (ยังไม่ได้พิสูจน์):** `map $http_authorization $auth_ok { … "Bearer ${AI_API_KEY}" 1; }` (`hw/app/nginx/nginx.conf:16`) เทียบสตริงแบบไม่สนตัวพิมพ์ จึงถือว่าค่าที่ต่างแค่ตัวพิมพ์ผ่าน · ผลรวมยังเป็น 401 เพราะ upstream ตรวจซ้ำ แต่ชั้น NGINX ไม่ได้กันเองตามที่ DESIGN เขียน
- **M-2 ผลหลังรายงาน (agent หลัก):** ทำซ้ำด้วย curl ได้ผลเดียวกัน (`bearer …` → 401 มี `X-Upstream: 172.19.0.2:8101`) · สมมติฐานยืนยัน: string ใน `map` ของ NGINX เทียบแบบไม่สนตัวพิมพ์ · **แก้แล้ว** ใน commit เดียวกับ D1 — ใช้ regex `"~^Bearer ${AI_API_KEY}$"` (case-sensitive) · TC-SEC-1 เพิ่ม (ง)(จ) · config เดิม → TC-SEC-1 ไม่ผ่านที่ (ง)(จ) · config ใหม่ → TC-SEC-1 · TC-LB-1 · TC-FO-1 ผ่าน
- **M-1 ผลกระทบ:** สถานะคิดจาก `answer` จึงไม่กระทบกติกา แต่โหมดจำลองไม่มีกรอบให้ตรวจเลย (ตาราง `detections` ว่าง)

**ข้อเสนอ test case:** `TC-EXP-5` เรียก `/v1/detect` ด้วย `Bearer HW-MOCK-API-KEY` → assert 401 **และไม่มี** `X-Upstream` (แบบเดียวกับ TC-SEC-1) · `TC-EXP-6` `p6_nh0_nm1_nv3.jpg` → `raw.boxes.length` = 10 และมี `raw.conf_threshold` · `TC-EXP-7` restart `web` ระหว่างมี `PROCESSING` → ทุกแถวถึงสถานะสุดท้าย, attempts ≤ 3, `seq` ไม่ซ้ำ

---

## CH-4 · สิทธิ์ 4 บัญชี (G12 · FR-10)

- **เวลา:** 10:09:10 – 10:19:12 UTC
- **สิ่งที่สำรวจ:** ข้อมูล U1 2 ใบ + U2 2 ใบ · เปิดทุกหน้า (`/` `/submit` `/results` `/report` `/telemetry` `/login`) ด้วย 4 บัญชี · เรียก 7 endpoint ด้วย cookie ของแต่ละบัญชีและไม่มี cookie · `?unit=` · แก้ผลข้ามบทบาท · คุณสมบัติ cookie · login แปลก ๆ · ใช้ cookie เดิมหลัง logout · cookie ปลอม · Test API · logout แล้วกด back · สองแท็บสลับบัญชี · header/footer ทุกหน้า

| # | สิ่งที่ทำ | ผลที่คาด | ผลที่พบ | สรุป | หลักฐาน |
|---|---|---|---|---|---|
| 1 | เปิด 5 หน้าด้วย staff1 / staff2 | G12 (REQ L68) · DESIGN L455–456: `/submit` `/results` (เฉพาะไซต์ตน) · `/report` `/telemetry` → `/login` หรือ 403 | `/` → `/submit` · `/results` 2 แถว ไซต์ตนเท่านั้น `override-open` 0 · `/report` `/telemetry` → `/login` | ตรง | CH-4/pages.txt |
| 2 | เปิด 5 หน้าด้วย reviewer1 | ดูทุกไซต์ + แก้ผล + รายงาน · ไม่มี `/submit` `/telemetry` | `/` → `/results` 4 แถว (U1, U2) `override-open` 4 · `/report` ได้ · `/submit` `/telemetry` → `/login` | ตรง | CH-4/pages.txt |
| 3 | เปิด 5 หน้าด้วย admin1 | `/telemetry` อย่างเดียว | `/` → `/telemetry` · หน้าอื่น → `/login` | ตรง | CH-4/pages.txt |
| 4 | 7 endpoint × (staff1, staff2, reviewer1, admin1, ไม่มี cookie): `GET /api/results` `/api/report` `/api/report.csv` `/api/telemetry` · `POST /api/submit` · `POST /api/items/<U2>/override` · `GET /api/auth/me` | FR-10 (REQ L38): ไม่มีสิทธิ์ → 403 · ไม่มี session → 401 | ตรงตามคาดทุกช่อง (staff: report/csv/telemetry/override 403 · reviewer: telemetry/submit 403 · admin: results/report/csv/submit/override 403 · ไม่มี cookie 401 ทั้ง 7) | ตรง | CH-4/api-matrix.txt |
| 5 | staff1 `GET /api/results` · `?unit=U2` · `?unit=ALL` · `?unit_code=U2` | staff เห็นเฉพาะไซต์ตน ไม่ว่าส่งพารามิเตอร์อะไร | `unit U1` 3 แถว U1 ทุกแบบ · พารามิเตอร์ถูกเพิกเฉย | ตรง | CH-4/session-tests.txt |
| 6 | staff2 แก้ผลรายการไซต์ตัวเองผ่าน API · staff1 `GET /api/items/<id>/override` | G8: เฉพาะผู้ตรวจทาน → 403 | 403 · GET → 405 | ตรง | CH-4/session-tests.txt |
| 7 | อ่าน `Set-Cookie` ตอน login (ค่าถูกปิด) | NFR-05 (REQ L95): `HttpOnly` + `SameSite=Lax` | `sg_session=<redacted>; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200` | ตรง | CH-4/session-tests.txt |
| 8 | API login: รหัสผิด · `staff1' OR 1=1--` · `STAFF1` · ค่าว่าง · `staff1 ` (ช่องว่างท้าย) | ปฏิเสธพร้อมข้อความ · ช่องว่างท้ายไม่ได้กำหนด | 401 `ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง` ×4 · `staff1 ` → 200 ล็อกอินเป็น staff1 | ตรง · ข้อสังเกต (O-11) | CH-4/session-tests.txt |
| 9 | UI login รหัสผิด | FR-01 (REQ L29): `login-error` | อยู่ `/login` · `ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง` | ตรง | CH-4/02-login-error.png |
| 10 | เก็บ cookie staff1 → `POST /api/auth/logout` (ได้ 200 + `Max-Age=0`) → ใช้ cookie เดิมซ้ำ | TEST-PLAN TC-AUTH-2 (L74): หลัง logout `/api/auth/me` = 401 · DESIGN ER (L60, L78–82) มีตาราง `SESSIONS` (`token_hash` `expires_at`) = session ฝั่งเซิร์ฟเวอร์ที่ยกเลิกได้ | cookie เดิม: `/api/auth/me` **200** · `/api/results` **200** · `POST /api/submit` **201** (ทำซ้ำ 2 รอบ) · ฐานข้อมูลไม่มีตาราง `sessions` (มี `accounts batches detections dispatcher_state items overrides telemetry units`) · payload ของ cookie คือ `{"u":"staff1","exp":…}` + ลายเซ็น | **ไม่ตรง (M-3)** | CH-4/session-tests.txt |
| 11 | `Cookie: sg_session=deadbeef` | 401 | 401 | ตรง | CH-4/session-tests.txt |
| 12 | Test API: ไม่มี key · key ผิด · cookie reviewer1 แทน key · body `{"paused":"yes"}` | FR-12 (REQ L40) · DESIGN L468: key ไม่ตรง → 403 | 403 ×3 `X-Test-Key ไม่ถูกต้อง` · body ผิด → 400 | ตรง | CH-4/session-tests.txt |
| 13 | staff1 (ล็อกอินอยู่) เปิด `/report` | FR-10: `/login` หรือ 403 | ไปหน้า `/login` โดยไม่บอกเหตุ ขณะที่ header ยังแสดง `staff1 · ผู้ส่งงาน · U1` | ตรง · ข้อสังเกต (O-12) | CH-4/01-staff1-report-redirect.png |
| 14 | logout จากหน้า `/submit` → back 2 ครั้ง → reload | ไม่เห็นข้อมูลเดิม | `/login` ทุกขั้น แถว 0 | ตรง | CH-4/03-after-logout-back.png |
| 15 | แท็บ 1 เปิด `/submit` เป็น staff1 เลือกไฟล์ค้าง · แท็บ 2 login เป็น reviewer1 · กลับแท็บ 1 กดส่ง | เซิร์ฟเวอร์ใช้สิทธิ์ของ cookie ปัจจุบัน → 403 | 403 `ไม่มีสิทธิ์` · header แท็บ 1 ยังแสดง `staff1` | ตรง · ข้อสังเกต (O-12) | CH-4/04-stale-tab-submit.png |
| 16 | ตรวจ header และ `build-stamp` ทุกหน้า 3 บทบาท | FR-11 (REQ L39): `build-stamp` ท้ายทุกหน้า | `build-stamp` มีทุกหน้า · แต่หน้า `/results` (ทั้ง staff1 และ reviewer1) **ไม่มี header** — ไม่มีเมนูและไม่มีปุ่ม "ออกจากระบบ" · ตารางกว้างเกิน 1280 px คอลัมน์ "ประวัติการแก้" ถูกตัด | ตรง (FR-11) · ข้อสังเกต (O-10) | CH-4/05-results-no-header.png · pages.txt |

**สิ่งที่พบ (CH-4):** ไม่พบหน้าหรือคำขอที่บัญชีไม่มีสิทธิ์ทำได้ (4 บัญชี × 6 หน้า, 7 endpoint × 5 สภาพ cookie, `?unit=`, แก้ผลข้ามบทบาท, Test API) · **แต่** cookie ที่ได้ก่อน logout ยังใช้ได้หลัง logout (M-3) · ข้อสังเกต O-10 ถึง O-12
- **M-3 สมมติฐาน (ยังไม่ได้พิสูจน์ในโค้ด เพราะไม่ได้เปิดไฟล์ต้นฉบับเว็บ):** session เป็น token ที่ลงลายเซ็นแบบ stateless (`{"u","exp"}` อายุ 12 ชั่วโมง) logout ทำแค่สั่งให้เบราว์เซอร์ลบ cookie จึงไม่มีอะไรให้ยกเลิกฝั่งเซิร์ฟเวอร์ · TC-AUTH-2 ผ่านได้เพราะเบราว์เซอร์ลบ cookie เอง ไม่ได้ทดสอบการเล่นซ้ำ
- **M-3 ผลกระทบ:** ผู้ที่ได้ cookie ไป (เครื่องใช้ร่วมกันหน้าประตูไซต์ ฯลฯ) ใช้ต่อได้จนหมดอายุ 12 ชั่วโมง แม้เจ้าของกด "ออกจากระบบ" แล้ว · `HttpOnly` ช่วยกันการขโมยผ่านสคริปต์ แต่ไม่ช่วยกรณีนี้
- **M-3 ผลหลังรายงาน (agent หลัก):** ทำซ้ำด้วย curl ได้ผลเดียวกัน (login 200 → logout 200 `Max-Age=0` → cookie เดิม `/api/auth/me` 200 · `/api/results` 200) · **แก้แล้ว** (commit ถัดจาก D1): ตาราง `sessions` (sha256 ของ cookie) ตาม DESIGN L60/L78–82 · logout ลบแถว · ทุกที่ตรวจ session ผ่าน `lib/auth.ts` ที่เดียว (ลบโค้ดตรวจซ้ำใน `api/submit/route.ts` และ `results/page.tsx`) · TC-AUTH-2 ข้อ (5): ก่อนแก้ไม่ผ่าน 4 จุด หลังแก้ผ่าน · curl หลัง logout: `/api/auth/me` 401 · `/api/results` 401

**ข้อเสนอ test case:** `TC-EXP-8` เก็บค่า cookie → `POST /api/auth/logout` → ส่ง cookie เดิมซ้ำ → `/api/auth/me` ต้อง 401 · `TC-EXP-9` staff1 `GET /api/results?unit=U2` → ทุกแถว `unit = U1`

---

## CH-5 · แก้ผล · รายงานรายวัน · CSV (G8–G11)

- **เวลา:** 10:19:39 – 10:27:12 UTC
- **สิ่งที่สำรวจ:** ข้อมูล U1: OK 179 + WARN 20 + INVALID 2 + ERROR 1 · U2: OK 9 + WARN 1 (ส่งผ่าน API) · แก้ผลด้วยกล่องแก้ผล (UI reviewer1) ด้วยเหตุผลไทย 4/9/10/11 code point · เหตุผลมีช่องว่างหัวท้าย · แก้ซ้ำ · แก้ INVALID / ERROR · ดับเบิลคลิกบันทึก · API ด้วยเหตุผลและสถานะแปลก ๆ · รายการ `QUEUED` · XSS · เทียบ `report-row` กับ CSV ที่ดาวน์โหลดจากปุ่ม · วันที่ย้อนหลัง/ผิดรูปแบบ · ปัดครึ่งขึ้น

| # | สิ่งที่ทำ | ผลที่คาด | ผลที่พบ | สรุป | หลักฐาน |
|---|---|---|---|---|---|
| 1 | เปิด `/report` | G9 (REQ L65): U1 = 179 ÷ 199 = 89.9497…% → `89.9` · G10 (L66): แดง · `total` 202 รวม INVALID/ERROR แต่ไม่อยู่ในตัวหาร · U2 = 9 ÷ 10 = `90.0` ไม่แดง | U1 `data-ok-rate=89.9` `data-alert=red` สีตัวอักษร `rgb(185,28,28)` ข้อความ `แดง` · `total 202` · U2 `90.0` `none` | ตรง | CH-5/report-1.txt · 01-report-89.9-vs-90.0.png |
| 2 | `GET /api/report.csv` | G11 (REQ L67): หัวคอลัมน์ตามลำดับ · ตัวเลขตรง `report-row` | `date,unit,total,ok,warn,alert,invalid,error,ok_rate` · `2026-12-16,U1,202,179,20,0,2,1,89.9` · `…U2,10,9,1,0,0,0,90.0` · `text/csv` · ชื่อไฟล์ `sitegate-report-2026-12-16.csv` | ตรง | CH-5/csv-1.txt |
| 3 | UI แก้ WARN→OK เหตุผล `คนยืนไกลๆ` (9) และ `ผ่าน` (4) | G8 (REQ L64): 9 → ปฏิเสธ · `override-error` · สถานะไม่เปลี่ยน | `เหตุผลต้องมีอย่างน้อย 10 ตัวอักษร` ทั้งคู่ · กล่องยังเปิด · แถวยัง `WARN` | ตรง | CH-5/02-reason-9cp.png |
| 4 | UI เหตุผล `  เงาบังหมวก  ` (10 หลังตัดช่องว่าง) | REQ L51: นับหลังตัดช่องว่าง → 10 → รับ · `original_status` คงเดิม | แถว `OK` `data-original-status=WARN` · รายงาน U1 → 180/199 = `90.5` ไม่แดง | ตรง | CH-5/03-reason-10-after-trim-ok.png |
| 5 | UI แก้ใบเดิมซ้ำ OK→ALERT เหตุผล `หมวกเห็นชัด` (11) | FR-07 (REQ L35) + AS-7: `original_status` ยัง WARN · ประวัติเพิ่มอย่างเดียว · แสดงประวัติในแถว | `ALERT` `orig WARN` · ประวัติ 2 แถว (WARN→OK, OK→ALERT · reviewer1 · เวลา · เหตุผล) แสดงในแถวผล · `cnt_*` ไม่เปลี่ยน | ตรง | CH-5/cmdlog.txt |
| 6 | UI แก้ INVALID→WARN | G9 ใช้สถานะหลังแก้ → ตัวหารเพิ่ม: 179 ÷ 200 = `89.5` แดง | `89.5` `red` · `invalid` 2 → 1 | ตรง | CH-5/cmdlog.txt |
| 7 | UI กดแก้ผลรายการ `ERROR` | AS-7 (REQ L20): แก้ไม่ได้ (ให้ส่งใหม่) | กล่องแสดง `แก้ได้เฉพาะรายการที่มีผล OK/WARN/ALERT/INVALID` · แถวยัง `ERROR` · แต่ปุ่ม `override-open` แสดงในแถว `ERROR` | ตรง · ข้อสังเกต (O-16) | CH-5/04-error-item-override.png |
| 8 | UI แก้ WARN→OK อีกใบ ให้ U1 = 180 ÷ 200 | G10: `90.0` → ไม่แดง (ขอบที่ได้จากการแก้ผล) | `90.0` `none` | ตรง | CH-5/cmdlog.txt |
| 9 | ดับเบิลคลิก `override-submit` (2 รอบ) · คลิกเดียวเป็นตัวเทียบ | ไม่ควรบันทึกซ้ำ | ดับเบิลคลิก: ประวัติ **2 แถว** ทั้ง 2 รอบ (WARN→OK แล้ว OK→OK ห่าง 170 ms · WARN→ALERT แล้ว ALERT→ALERT ห่าง 311 ms) · คลิกเดียว: 1 แถว | ข้อสังเกต (O-13) | CH-5/dblclick-overrides.txt |
| 10 | ดูคำขอเครือข่ายตอนกดบันทึกในกล่องแก้ผล | TEST-PLAN TC-OVR (L222): กล่องแก้ผลเรียก `POST /api/items/:id/override` (ผิด → 400 · ถูก → 200) | ไม่มีคำขอไป `/api/items/…` เลย · กล่องส่ง `POST /results?override=<id>` → 303 แล้ว `GET /results?override=…&err=…&st=OK&reason=<เหตุผล>` | **ไม่ตรง (M-4)** · ข้อสังเกต (O-17) | CH-5/cmdlog.txt (ผลของ `ov`) |
| 11 | API เหตุผล 9 code point · 9 + ช่องว่างนำ · ช่องว่างล้วน 12 · ไม่มี `reason` · `ทดสอบเหตุผ` (10 code point แต่เห็น 9 ตัว) | G8 + REQ L51: ≤ 9 หลังตัด → 400 · 10 code point → รับ | 400 `rule: G8` ×4 · `ทดสอบเหตุผ` → 200 | ตรง | CH-5/cmdlog.txt |
| 12 | API สถานะ `ERROR` · `FOO` · `ok` (ตัวเล็ก) | DESIGN L479: OK/WARN/ALERT/INVALID เท่านั้น | `ERROR` `FOO` → 400 · `ok` → 200 (ถูกแปลงเป็น `OK`) | ตรง · ข้อสังเกต (O-15) | CH-5/cmdlog.txt |
| 13 | API แก้รายการ `ERROR` · รายการ `QUEUED` (หยุด Dispatcher) · id ไม่ใช่ UUID · UUID ที่ไม่มี | AS-7: ห้าม · ไม่พบ → 404 · `QUEUED` ไม่นับใน `total` (DESIGN L488) | 409 · 409 · 404 · 404 · ระหว่าง `QUEUED` U2 `total` ยัง 10 → เสร็จแล้ว 11 | ตรง | CH-5/cmdlog.txt |
| 14 | API แก้เป็นสถานะเดิม (WARN→WARN) · เหตุผล 500 / 501 / 5,000 code point | ไม่ได้กำหนด (AS-5 ตัดขอบ 500/501 ของข้อความออก) | 200 ทุกแบบ · สร้างประวัติที่ไม่มีการเปลี่ยนแปลง · เหตุผล 5,000 ตัวแสดงเต็มในคอลัมน์ประวัติ | ข้อสังเกต (O-14 · O-15) | CH-5/cmdlog.txt · 05-history-long-and-xss.png |
| 15 | เหตุผล `<img src=x onerror=alert(1)><script>alert(2)</script>` แล้วเปิด `/results` | ไม่รันสคริปต์ | แสดงเป็นข้อความ · `main script` 0 · `main img` 0 · console 0 | ตรง | CH-5/05-history-long-and-xss.png |
| 16 | กด `report-export-csv` (ดาวน์โหลดจริง) เทียบกับ `report-row` | G11: ตรงทุกตัวเลข | `U1,202,180,16,4,1,1,90.0` · `U2,11,10,1,0,0,0,90.9` = `data-*` และเซลล์ในหน้าทุกตัว · ขึ้นบรรทัด LF · ไม่มี BOM | ตรง | CH-5/sitegate-report-2026-12-16.csv.txt · report-rows-final.txt · 06-report-final.png |
| 17 | `report-date` = เมื่อวาน (UI และ API) · API `date=2026-13-45` `abc` `2026-2-3` `2026-12-16'` · หน้า `/report?date=2026-13-45` | ไม่มีข้อมูล → `NA` ไม่แดง · ผิดรูปแบบ → ปฏิเสธ | เมื่อวาน `0,…,NA` `none` (ลิงก์ CSV เปลี่ยนเป็น `?date=2026-12-15`) · API 400 `วันที่ต้องเป็นรูปแบบ YYYY-MM-DD` ×4 · หน้าเว็บแสดง `วันที่ไม่ถูกต้อง แสดงรายงานของวันนี้แทน` | ตรง | CH-5/07-report-yesterday-NA.png · cmdlog.txt |
| 18 | U2 = OK 1 จาก 16 (เพิ่ม WARN 5 แล้วแก้ OK→WARN 9 ใบผ่าน API) | G9: 6.25% ปัดครึ่งขึ้น → `6.3` แดง | `2026-12-16,U2,16,1,15,0,0,0,6.3` · `data-alert=red` | ตรง | CH-5/g9-half-up.txt · 08-report-6.3-red.png |

**สิ่งที่พบ (CH-5):** ไม่พบตัวเลขที่ไม่ตรงกันระหว่างหน้าเว็บกับ CSV · สถานะเดิมไม่ถูกเขียนทับแม้แก้ซ้ำ · INVALID/ERROR ไม่อยู่ในตัวหาร และหลังแก้ใช้สถานะใหม่ · ขอบ 89.9 (แดง) / 90.0 (ไม่แดง) และปัดครึ่งขึ้น 6.25 → 6.3 ถูก · ไม่ตรงกับ TEST-PLAN 1 ข้อ (M-4) · ข้อสังเกต O-13 ถึง O-17 · **ไม่ได้ทดสอบ:** อัตรา 89.95 พอดี (ต้องมีตัวหาร 2,000 รายการ) และรายการที่ส่งข้ามเที่ยงคืนเวลา Bangkok (ต้องเลื่อนนาฬิกา)
- **M-4 ผลกระทบ:** กติกา G8 ถูกบังคับทั้งสองทาง (กล่องแก้ผลและ API ตรง) แต่ test ที่รอ response ของ `/api/items/:id/override` หลังคลิกในกล่องจะรอไม่เจอ และข้อสรุปใน TEST-PLAN ว่ากล่องแก้ผลได้ "400" จาก endpoint นั้นไม่ตรงกับที่เกิดจริง (ได้ 303)

**ข้อเสนอ test case:** `TC-EXP-10` ดับเบิลคลิก `override-submit` → ประวัติต้องเพิ่ม 1 แถว · `TC-EXP-11` แก้เป็นสถานะเดิม → ตกลงว่าต้อง 400 หรือรับ แล้ว assert · `TC-EXP-12` OK 1 จาก 16 → `6.3` แดง (ปัดครึ่งขึ้นจากข้อมูลจริง ไม่ใช่แค่ unit test)

---

## สรุปสิ่งที่พบทั้งหมด

| ใบ | ขั้น (แถว) | ตรง | ไม่ตรง | ข้อสังเกตที่เกิดในใบ |
|---|---|---|---|---|
| CH-1 | 21 | 21 (บางแถวมีข้อสังเกตร่วม) | 0 | O-1 O-2 O-3 O-4 |
| CH-2 | 15 | 15 | 0 | O-5 O-6 O-7 O-8 |
| CH-3 | 19 | 17 | 2 (M-1, M-2) | O-9 |
| CH-4 | 16 | 15 | 1 (M-3) | O-10 O-11 O-12 |
| CH-5 | 18 | 17 | 1 (M-4) | O-13 O-14 O-15 O-16 O-17 |
| **รวม** | **89** | **85** | **4** | **17** |

### ไม่ตรงกับเอกสาร (M)

| รหัส | ใบ | สิ่งที่พบ | เอกสารที่ขัด | ความรุนแรง | หลักฐาน |
|---|---|---|---|---|---|
| M-1 | CH-3 | mock ตอบ `raw.boxes: []` ไม่มี `conf_threshold` `server` `imgsz` · ตาราง `detections` ว่าง (0 แถว ขณะที่ผลรวม `cnt_*` = 1,117) | DESIGN.md L467 (สร้าง `raw.boxes` จำนวนตรงกับ `answer`) · §5.3 L276–298 · §6.4 L421 | ต่ำ (ไม่กระทบสถานะ เพราะคิดจาก `answer`) | CH-3/nginx-direct.txt |
| M-2 | CH-3 | NGINX ส่งต่อคำขอที่ key ต่างแค่ตัวพิมพ์ (`bearer …`, `Bearer HW-MOCK-API-KEY`) ไปถึง upstream (`X-Upstream` มีค่า) — ผลสุดท้ายยัง 401 เพราะ upstream ตรวจซ้ำ | DESIGN.md L261 (NGINX ตรวจก่อนส่งต่อ ผิด → 401) | ต่ำ | CH-3/nginx-direct.txt |
| M-3 | CH-4 | cookie ที่ได้ก่อน logout ยังใช้ได้หลัง logout (`/api/auth/me` 200 · `POST /api/submit` 201) · ฐานข้อมูลไม่มีตาราง `sessions` | DESIGN.md L60, L78–82 (ตาราง `SESSIONS` `token_hash` `expires_at`) · TEST-PLAN.md L74 (หลัง logout `/api/auth/me` = 401 — ผ่านเพราะเบราว์เซอร์ลบ cookie เอง) | กลาง (ความปลอดภัย: cookie ที่หลุดใช้ได้ถึง 12 ชั่วโมงแม้ logout แล้ว) | CH-4/session-tests.txt |
| M-4 | CH-5 | กล่องแก้ผลไม่เรียก `POST /api/items/:id/override` แต่ส่ง `POST /results?override=<id>` → 303 | TEST-PLAN.md L222 (คาด `POST /api/items/:id/override` = 400/200 จากกล่องแก้ผล) · REQUIREMENTS.md L35 (FR-07 ระบุ endpoint นี้ — endpoint มีอยู่และบังคับกติกาเดียวกัน) | ต่ำ | CH-5/cmdlog.txt |

### ข้อสังเกต (O)

| รหัส | ใบ | สิ่งที่พบ | ประเภท | ความรุนแรง | หลักฐาน |
|---|---|---|---|---|---|
| O-1 | CH-1 | `urgent=maybe` (ค่าที่ไม่รู้จัก) กลายเป็นชุดปกติแบบเงียบ ๆ | ช่องว่างของข้อกำหนด | ต่ำ | CH-1/cmdlog.txt |
| O-2 | CH-1 | `POST /api/submit` รับไฟล์จาก field ชื่อ `file` ด้วย (ไม่ใช่แค่ `files`) | ข้อสังเกต | ต่ำ | CH-1/cmdlog.txt |
| O-3 | CH-1 | JPEG ที่มีแค่ `FF D8 FF` + ขยะผ่าน G2 (ตรวจแค่หัวไฟล์) และได้ `OK` ในโหมดจำลอง · **สมมติฐาน ยังไม่ได้ทดสอบ:** ในโหมด GPU upstream น่าจะตอบ 400 → `ERROR` หลังลองครบ 3 ครั้ง | ช่องว่างของข้อกำหนด | ต่ำ | CH-1/cmdlog.txt |
| O-4 | CH-1 | ไฟล์ที่ `filename` ว่างทำให้ทั้งชุดถูกปฏิเสธด้วยข้อความ `ไฟล์  ไม่ใช่ภาพ…` (ชื่อว่าง ผู้ใช้ไม่รู้ว่าไฟล์ไหน) | ข้อความ | ต่ำ | CH-1/cmdlog.txt |
| O-5 | CH-2 | ชื่อไฟล์จำลองที่ผิดรูปแบบเล็กน้อย (ไม่มี `nv`, `nv0x`, `-a`, ข้อความนำหน้า, `.jpg.jpg`) ได้ค่าตั้งต้น `OK` โดยไม่มีอะไรบอก (ตรง AS-2) — เสี่ยงให้ชุดทดสอบผ่านแบบหลอก ๆ | ความเสี่ยงของชุดทดสอบ | ต่ำ | CH-2/results-table.txt |
| O-6 | CH-2 | รายการ `ERROR` เก็บและแสดง P/NH/NM/NV = `0 0 0 0` แยกไม่ออกจากผล P = 0 จริง | การแสดงผล | ต่ำ | CH-2/row-text.txt |
| O-7 | CH-2 | คำว่า `poison` ที่อยู่ที่ใดก็ได้ในชื่อ (เช่น `_poisonless`) ทำให้เป็น `ERROR` (ตรง DESIGN L463) — ชื่อไฟล์ทดสอบต้องระวัง | ความเสี่ยงของชุดทดสอบ | ต่ำ | CH-2/results-table.txt |
| O-8 | CH-2/CH-3 | `last_error` เก็บ HTML ดิบ (`HTTP 500: <!DOCTYPE HTML>…`) และแสดงในเซลล์สถานะของแถว `ERROR` · รายการ `fail2` ที่สำเร็จแล้วยังมี `last_error` ค้างใน API | การแสดงผล | ต่ำ | CH-2/row-text.txt · CH-3/cmdlog.txt |
| O-9 | CH-3 | `/telemetry` แสดงทั้งสอง upstream `down` หลังรายการ `poison` ใบเดียว ทั้งที่ container ทำงานปกติ (ตรง DESIGN L432 กฎ ก) — ผู้ดูแลอาจเข้าใจผิดว่าเครื่องล่ม | ข้อสังเกต | ต่ำ | CH-3/cmdlog.txt |
| O-10 | CH-4 | หน้า `/results` ไม่มี header: ไม่มีเมนูและไม่มีปุ่ม "ออกจากระบบ" (หน้าอื่นมี) · ตารางกว้างเกิน 1280 px คอลัมน์ "ประวัติการแก้" ถูกตัด | UX | กลาง (ผู้ใช้ที่อยู่หน้าผลต้องพิมพ์ URL เองเพื่อไปหน้าอื่นหรือออกจากระบบ) | CH-4/05-results-no-header.png |
| O-11 | CH-4 | login ด้วย `staff1 ` (ช่องว่างท้าย) สำเร็จ — ชื่อผู้ใช้ถูกตัดช่องว่าง | ข้อสังเกต | ต่ำ | CH-4/session-tests.txt |
| O-12 | CH-4 | ถูกปฏิเสธสิทธิ์ทางหน้าเว็บแล้วพาไป `/login` โดยไม่บอกเหตุ ทั้งที่ header ยังแสดงว่าล็อกอินอยู่ · แท็บเก่าไม่รู้ว่าบัญชีเปลี่ยน (`ไม่มีสิทธิ์` ไม่บอกเหตุ) | UX | ต่ำ | CH-4/01-staff1-report-redirect.png · 04-stale-tab-submit.png |
| O-13 | CH-5 | ดับเบิลคลิกปุ่มบันทึกในกล่องแก้ผลสร้างประวัติ 2 แถว (แถวที่ 2 เป็น X→X) — ทำซ้ำได้ 2/2 ครั้ง คลิกเดียวได้ 1 แถว | ร่องรอยการแก้ผลซ้ำซ้อน | กลาง (ประวัติ G8 มีแถวขยะ สถานะไม่เสีย) | CH-5/dblclick-overrides.txt |
| O-14 | CH-5 | แก้เป็นสถานะเดิมได้ (API) และสร้างประวัติที่ไม่มีการเปลี่ยนแปลง | ข้อสังเกต | ต่ำ | CH-5/cmdlog.txt |
| O-15 | CH-5 | เหตุผลไม่มีเพดาน (5,000 code point รับและแสดงเต็มในหน้า `/results`) · API รับสถานะตัวเล็ก `ok` | ข้อกำหนดไม่ครบ | ต่ำ | CH-5/cmdlog.txt · 05-history-long-and-xss.png |
| O-16 | CH-5 | ปุ่ม `override-open` แสดงในแถว `ERROR` ทั้งที่ AS-7 ห้ามแก้ (เซิร์ฟเวอร์ปฏิเสธถูกต้อง) | UX | ต่ำ | CH-5/04-error-item-override.png |
| O-17 | CH-5 | เมื่อเหตุผลไม่ผ่าน เหตุผลที่พิมพ์ถูกใส่ใน query string ของ URL (`…&reason=<เหตุผล>`) จึงไปอยู่ในประวัติเบราว์เซอร์และ log ของเซิร์ฟเวอร์ | ข้อสังเกต | ต่ำ | CH-5/cmdlog.txt |

**นับรวม:** 89 แถว · ไม่ตรง 4 (กลาง 1 · ต่ำ 3) · ข้อสังเกต 17 (กลาง 2 · ต่ำ 15) · ระดับสูง 0

**ไม่ได้ทดสอบในรอบนี้:** อัตรา 89.95 พอดี (ตัวหาร 2,000) · รายการข้ามเที่ยงคืน Asia/Bangkok · กรณี timeout 60 วินาทีของ G5 (mock ไม่มีชื่อไฟล์ที่ทำให้ช้า) · NGINX ตอบ 502/503 เมื่อ upstream หยุดทั้งสองตัว · race ของ G6 ที่ความพร้อมกันเกิน 20 · `/results` ≥ 300 แถว (สูงสุดที่เปิดในรอบนี้ 212 แถว) · โหมด GPU ทั้งหมด
