# PLAN-REVIEW · ตรวจไขว้ Test Plan (D3) · แทร็ก A ข้อ 7 SiteGate

| | ผู้เขียน Test Plan | ผู้ตรวจไขว้ |
|---|---|---|
| CLI · ค่าย | Claude Code · Anthropic | **Codex CLI · OpenAI** (`gpt-6-luna` · effort `medium`) |
| บัญชี | Claude Code ในเครื่องผู้สอบ | **`cyolo1`** (Codex บัญชีส่วนตัว) ใน container `multi-account` |
| หลักฐาน | `test/TEST-PLAN.md` | run `20261216-131833-pkwy` node `D3A` · `agent-team/d3-review/ledger.jsonl` (`"account": "cyolo1"` · `"cli": "codex"` · 13:18:39–13:19:24 +07:00) |

ผู้ตรวจได้รับ `TEST-PLAN.md` · `REQUIREMENTS.md` · `USER-STORIES.md` · `DESIGN.md` · `TEST-DATA.md` และไฟล์โจทย์ `07_sitegate.md` (ไม่ได้รับ `BUGS-SECRET.md`) · คำตอบดิบอยู่ที่ `test/PLAN-REVIEW-raw.md`

## ข้อที่พบและผลการแก้

ผลรวม: สูง **0** · กลาง **2** · ต่ำ **1**

| # | รุนแรง | Test Case | ข้อที่พบ (สรุป) | ผลการแก้ |
|---|---|---|---|---|
| 1 | กลาง | TC-SERVE-1 | ตรวจแค่ว่า predictions ครบ 82 บรรทัด ไม่ตรวจเกณฑ์ `f1_no_hardhat` ≥ 0.800 และ − Baseline ≥ 0.050 | **แก้แล้ว** · เพิ่มผลที่คาดบน validation ของตัวเอง (`COMPARE.md` · `model-card.json`) และให้ตรวจว่า Baseline กับโมเดลที่เทรนใช้ `conf_threshold` · `imgsz` เดียวกัน · ค่าบนชุดลับคิดโดย `hw_checker` เพราะเฉลยไม่อยู่กับพนักงาน |
| 2 | กลาง | TC-G5-1 | `fail2` ตรวจแค่ attempts = 3 ไม่ตรวจว่าเป็น 500 · 500 · 200 | **แก้แล้ว** · เพิ่มการอ่าน `hw/app/logs/nginx_access.log`: `fail2` = `500` `500` `200` ตามลำดับ · `poison` = `500` 3 บรรทัดพอดี |
| 3 | ต่ำ | จำนวน Test Case | ผู้ตรวจนับได้ 53 ข้อ ไม่ตรงกับที่ประกาศ 57 | **ตรวจแล้ว ไม่แก้** · นับหัวข้อ `#### TC-…` และแถว `\| **TC-…` ที่นิยาม Test Case ได้ **57** รหัสไม่ซ้ำ (P1 **40** ตรงกับ EX-1 40/40) · รหัสอีก 3 ตัว (`TC-PRI-5` `TC-R3-5` `TC-MOCK-3`) เป็นรหัสของ `TEST-DATA.md` ที่ Test Case รวมไว้ ไม่ใช่ Test Case แยก |
