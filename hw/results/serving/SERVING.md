# SERVING · SiteGate · hw-21a-49ym0p

เครื่อง: Vast.ai instance `66805848` · 2× RTX 3090 · โมเดล `best.pt` (yolo11s fine-tune) · วัดเมื่อ 2026-12-19 17:38–18:13 UTC
ตัวเลขทุกตัวในตารางมาจาก `summary.json` (run 1 · SLO p95 < 500 ms และ error < 1%) · GPU util มาจาก heartbeat (เฉลี่ยค่าที่เก็บได้ในช่วง `level_start+10s` ถึง `+70s` ของแต่ละระดับ จับคู่ตามเวลาจาก `loadgen_raw.jsonl.gz`)

## ค่าที่ตั้งจริง

| | c1 | c2 | c3 |
|---|---|---|---|
| process (uvicorn + FastAPI) | 1 (GPU 0 · พอร์ต 8101) | 1 (GPU 0 · พอร์ต 8101) | 8 = 4 ต่อ GPU (8101–8104 · 8201–8204) |
| `MAX_BATCH` | 1 (ไม่รวม batch) | 32 | 32 |
| รอรวม batch (`MAX_WAIT_MS`) | 5 ms (ไม่มีผลเมื่อ batch = 1) | 5 ms | 5 ms |
| NGINX | `least_conn` · `max_fails=1 fail_timeout=10s` · `proxy_next_upstream error timeout non_idempotent` · `proxy_next_upstream_tries 8` | เหมือน c1 | เหมือน c1 |

ที่มา: `app/ai/serve/cluster.sh` (`PORTS_PER_GPU=4` · `MAX_BATCH=32` · `MAX_WAIT_MS=5` · c1 บังคับ batch=1) · `nginx_c1.conf` · `nginx_c2.conf` · `nginx.conf` (c3) ในโฟลเดอร์นี้ · `max-num-seqs` เป็นค่าของ vLLM (แทร็ก B) ไม่ใช้ในแทร็กนี้

## ความจุ

| แบบ | ความจุ (N สูงสุดที่ผ่าน SLO) | p95 ที่ N นั้น | throughput ที่ N นั้น | ระดับแรกที่ไม่ผ่าน |
|---|---|---|---|---|
| c1 | **16** | 351 ms | 50.7 rps | N=32 · p95 679 ms |
| c2 | **64** | 454 ms | 210.1 rps | N=96 · p95 635 ms |
| c3 | **256** (ทุกระดับผ่าน · 256 เป็นระดับสูงสุดที่วัด) | 467 ms | 588.2 rps | — |

- c2 ÷ c1 = 64 ÷ 16 = **4.0**
- c3 ÷ c2 = 256 ÷ 64 = **4.0** (c3 วัดถึง N=256 เท่านั้น จึงเป็นค่าขั้นต่ำ แต่ p95 467 ms ใกล้เพดาน 500 ms แล้ว)
- error 0.0% ทุกระดับทั้ง 3 แบบ

## คอขวด

| แบบ | ตัวเลขที่ใช้ | คอขวด |
|---|---|---|
| c1 | throughput คงที่ 49.2 → 50.0 rps ตั้งแต่ N=4 ถึง N=48 · p95 โตตาม N (89 → 175 → 351 → 679 → 1023 ms) · GPU 0 util ≈ 18% | **process เดียวที่ทำทีละภาพ** ไม่ใช่ GPU · ~20 ms ต่อภาพ (p95 22 ms ที่ N=1) จำกัดไว้ที่ ~50 rps · คำขอที่เกินรอคิว จึงได้ p95 ≈ N ÷ 50 rps (N=32 → 640 ms คาด · วัดได้ 679 ms) |
| c2 | throughput ขึ้นไปหยุดที่ 208–210 rps ที่ N=64–128 · p95 454 → 802 ms · GPU 0 util ≈ 36–47% · GPU 1 ว่าง 0% | micro-batching ทำให้ได้มากขึ้น 4 เท่า แต่ GPU 0 ยังใช้ไม่ถึงครึ่ง: ส่วนที่จำกัดน่าจะเป็นงาน CPU ใน process เดียว (ถอดรหัส JPEG · resize · NMS) **HYPOTHESIS** ยังไม่ได้ profile แยกว่าเวลาหายไปที่ขั้นไหน |
| c3 | throughput 576.2 → 588.2 rps (+2%) จาก N=128 → 256 ขณะที่ p95 242 → 467 ms · GPU util 87–89% / 87–88% ที่ N=96–192 และ 82% / 96% ที่ N=256 · หน่วยความจำ GPU 0 ขึ้นถึง 23,756 MB จาก 24,576 MB | **GPU ทั้ง 2 ใบใกล้อิ่ม** · เพิ่ม N แล้ว throughput แทบไม่ขึ้น มีแต่คิวยาวขึ้น · ถ้าจะขยายต่อต้องเพิ่ม GPU หรือลดงานต่อภาพ (imgsz · half precision) ไม่ใช่เพิ่ม process |

## ข้อสังเกตที่ยังอธิบายไม่ได้

- c2 ที่ N=48 ได้ 157.9 rps (ต่ำกว่า N=32 ที่ 204.3 rps และ N=64 ที่ 210.1 rps) และ p95 467 ms · วัดรอบเดียว (run 1) ไม่ได้วัดซ้ำ จึงบอกไม่ได้ว่าเป็นความแปรปรวนของเครื่องหรือมีสาเหตุเฉพาะ
- ความจุนับจาก run เดียวต่อระดับ ไม่มี spread

## Failover

`summary.json` → `failover`: N=128 · หยุดกลุ่ม GPU 1 (82xx) ที่วินาที 30.268 · error 0 / 0 / 0 ในช่วง 0–30 · 30–40 · 40–90 วินาที · คำขอ 34,914 รายการ · ผ่าน · `nginx_error.log` มีบรรทัดที่อ้าง 82xx 194 บรรทัด (`connect() failed` 97 · `upstream server temporarily disabled` 97) เริ่ม 18:15:26 ตรงกับเวลาหยุด `stop_utc` 18:15:26.157Z ใน `failover_timeline.json` (NGINX ตัด upstream ที่ตายออกเองด้วย `max_fails=1 fail_timeout=10s` แล้ว `proxy_next_upstream` ส่งต่อคำขอที่ค้างไปกลุ่ม GPU 0)
