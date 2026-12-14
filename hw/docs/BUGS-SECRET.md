# Secret Bugs Specification (`BUG_MODE=1`) · SiteGate (โจทย์ 7)

> [!CAUTION]
> **เอกสารลับสำหรับระยะ D (Bug Hunt) และ V17** — ห้ามมีคำใบ้ของบั๊กเหล่านี้บนหน้าเว็บ ใน log หรือในข้อความตอบกลับของ API

**กติกาที่เลือก:** 3 ข้อจากกลุ่ม R1–R4 และ G3–G6 — **R3 · R4 · G6** · ทุกข้อผิด **ที่ค่าขอบจุดเดียว** อีก 2 จุดของเส้นเดียวกันยังถูก · เปิดด้วย `BUG_MODE=1` ซึ่งอ่านที่ `web/lib/rules.ts` ไฟล์เดียว (`BUG_MODE=0` หรือไม่ตั้ง → ถูกทุกข้อ)

---

## ตาราง 3 บั๊ก

| # | กติกา · เส้น | ค่าคงที่ใน `web/lib/rules.ts` | พฤติกรรมถูก (`BUG_MODE=0`) | พฤติกรรมผิด (`BUG_MODE=1`) | ค่าขอบที่เผยบั๊ก | จุดอื่นของเส้นเดียวกัน | TC / ชุดตรวจที่จับได้ |
|---|---|---|---|---|---|---|---|
| **BUG-01** | **R3** เสื้อสะท้อนแสง · เส้น NV ÷ P = 50% | `VEST_WARN_MAX_PCT = 50` | `NV ≥ 1` และ `NV × 100 ≤ 50 × P` → `WARN` (50% พอดียังเตือน) | ใช้ `<` แทน `≤`: `NV × 100 < 50 × P` → `WARN` มิฉะนั้น `ALERT` | **`p4_nh0_nm0_nv2.jpg` (50% พอดี) ควรได้ `WARN` แต่ได้ `ALERT`** | `p4_nh0_nm0_nv1` → `WARN` ✓ · `p4_nh0_nm0_nv3` → `ALERT` ✓ | TC-R3-2 · **V4** |
| **BUG-02** | **R4** จำนวนคน · เส้น P = 16 | `MAX_PERSONS = 15` | `P = 0` หรือ `P ≥ 16` (`P > 15`) → `INVALID` | ใช้ `P > MAX_PERSONS + 1` (= `P ≥ 17`) → `P = 16` หลุดไปตรวจตามปกติ | **`p16_nh0_nm0_nv0.jpg` ควรได้ `INVALID` แต่ได้ `OK`** | `p15_nh0_nm0_nv0` → `OK` ✓ · `p17_nh0_nm0_nv0` → `INVALID` ✓ · เส้น P = 1 ถูกทั้งหมด | TC-R4-5 · **V5** (และ TC-PRI-1 `p16_nh1_nm0_nv0` ได้ `ALERT` แทน `INVALID` → **V6**) |
| **BUG-03** | **G6** เพดาน 429 · เส้น `P_q + n` = 200 | `QUEUE_CAP = 200` | รับเมื่อ `P_q + n ≤ 200` · 201 → 429 + `Retry-After: 60` | ใช้เพดาน `QUEUE_CAP + 1`: รับเมื่อ `P_q + n ≤ 201` (สูตร `Retry-After` ยังคิดจาก 200) | **`P_q + n` = 201 ควรได้ HTTP 429 + `Retry-After: 60` แต่ถูกรับ (201) และ `telemetry-pending` เป็น 201** | 199 → รับ ✓ · 200 → รับ ✓ · 202 → 429 `Retry-After: 60` | TC G6 ใน `TEST-DATA.md` หัวข้อ 3 · **V11** |

---

## รูปแบบในโค้ด (จุดเดียว)

```ts
// web/lib/rules.ts
const BUG = process.env.BUG_MODE?.trim() === '1';

export const VEST_WARN_MAX_PCT = 50;   // R3
export const MAX_PERSONS = 15;          // R4 (P >= 16 -> INVALID)
export const QUEUE_CAP = 200;           // G6

// BUG-01 · R3: <= กลายเป็น < ที่ 50% พอดี
const vestIsWarn = (nv: number, p: number) =>
  BUG ? nv * 100 < VEST_WARN_MAX_PCT * p : nv * 100 <= VEST_WARN_MAX_PCT * p;

// BUG-02 · R4: เส้นบนเลื่อนจาก 16 เป็น 17
const tooManyPersons = (p: number) => p > MAX_PERSONS + (BUG ? 1 : 0);

// BUG-03 · G6: เพดานรับเลื่อนจาก 200 เป็น 201 · Retry-After ยังคิดจาก QUEUE_CAP
export const acceptsNormalBatch = (pQ: number, n: number) => pQ + n <= QUEUE_CAP + (BUG ? 1 : 0);
export const retryAfterSec = (pQ: number, n: number) => Math.max(60, Math.ceil((pQ + n - QUEUE_CAP) / 8) * 60);
```

## ตรวจความสอดคล้องกับ V17

1. ทั้ง 3 ข้ออยู่ในกลุ่มที่อนุญาต: R3 · R4 (กลุ่ม R1–R4) และ G6 (กลุ่ม G3–G6)
2. ทุกข้อผิดเฉพาะที่ค่าขอบตามตารางในไฟล์โจทย์ (L188 · L190) และ README (L369) — รายการปกติทั่วไปยังได้ `OK` จึงไม่ทำให้ V1 พัง
3. ชุดทดสอบของผู้สอนกับ `BUG_MODE=1` ควรไม่ผ่าน V4 · V5 · V11 (≥ 3 กติกา) · V6 อาจไม่ผ่านเพิ่มจาก BUG-02
4. ตัวเลขเพดานฝั่ง client ไม่ hardcode — หน้า `/submit` ส่งให้ API ตัดสินเสมอ เพื่อให้บั๊กเห็นผ่าน UI จริงตอนรัน Playwright
