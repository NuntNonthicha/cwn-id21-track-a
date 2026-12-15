# board.md · run sitegate-20261215-180803
กระดานความรู้กลาง: อ่านก่อนเริ่มงาน เพิ่มข้อค้นพบแบบต่อท้ายเท่านั้น (ระบุผู้เขียนและเวลา)

- [2026-12-15 18:09:35 · B05@cyolo1] NGINX ส่งต่อ `X-API-Key` จากคำขอ และบันทึก upstream หลายที่อยู่ผ่าน `$upstream_addr`.

- [2026-12-15 18:11:33 · B10@cyolo1] c1/c2 ใช้ GPU 0 พอร์ต 8101; c3 ใช้พอร์ต 8101–8104 และ 8201–8204 แยกกลุ่ม GPU 0/1.

- [2026-12-15 18:12:13 · B04#w1@yolo2] `web/lib/rules.ts` main exports: `evaluateStatus({P,NH,NM,NV})`, `parseMockFilename(name)`, `validateBatch(files[{name,size,head}], urgent)` (G1→G3→G2; returns `{ok, httpStatus, rule, error}`), `checkQueueCap(pQ, n, urgent)` (returns `retryAfterSec` with a 429), `nextPickKind({consecutiveUrgent, hasUrgent, hasNormal})` (G4), `afterFailure(attempts)` and `isAttemptSuccess(status, ms)` (G5), `checkOverride(user, cur, new, reason)` (G8), `buildReportRow` / `buildCsv` / `CSV_HEADER` (G9–G11), `canSubmit` / `canViewResults` / `canOverride` / `canViewReport` / `canViewTelemetry` / `canSeeItem` / `resultsUnitFilter` / `apiGuard` (G12), `bangkokDate()`.

- [2026-12-15 18:12:13 · B04#w1@yolo2] rules.ts expects users shaped as `SessionUser = {username, role: 'staff'|'reviewer'|'admin', unit_code: 'U1'|'U2'|null}`. BUG_MODE is re-read from `process.env` on every call, not cached at startup.

- [2026-12-15 18:12:13 · B04#w1@yolo2] run the rules.ts unit tests with: `cd /workspace/plans/sitegate/app && node --experimental-strip-types -e "import('./web/lib/rules.ts').then(m=>process.exit(m.runSelfTest().failed?1:0))"`. They need no dependencies; result is 288/288 passing.

- [2026-12-15 18:12:13 · B04#w1@yolo2] BUG-01 (R3 `<=` becoming `<`) changes every case at exactly 50%, not only `p4_nh0_nm0_nv2`. `p2_nh0_nm0_nv1` and `p6_nh0_nm1_nv3_a` also become ALERT when BUG_MODE=1.

- [2026-12-15 18:13:00 · B04#r1@cyolo1] ตรวจยืนยัน self-test ผ่านทั้งสองโหมดแล้ว.

- [2026-12-15 18:18:15 · B07@yolo1] `POST /api/submit` อ่านสิทธิ์จาก cookie ที่ลงลายเซ็นชื่อ `sg_session` รูปแบบ `base64url(JSON{"u":username,"exp":unix-sec}).base64url(HMAC-SHA256(SESSION_SECRET, ส่วน payload))` (ถ้าไม่ตั้ง SESSION_SECRET จะใช้ `sitegate-mock-session-secret`) บทบาทและหน่วยงานอ่านใหม่จากตาราง `accounts` ทุกครั้ง · ตอนนี้ยังไม่มี `/api/auth/login` ที่ออก cookie นี้ คนที่เขียนต้องใช้รูปแบบเดียวกัน

- [2026-12-15 18:18:15 · B07@yolo1] route ที่เหลือของ B07 (`/api/health`, `/api/auth/*`, results, `/api/items/[id]/override`, `/api/report.csv`, telemetry, `/api/test/reset`, `/api/test/dispatcher`) ยังไม่มีใครเขียน เพราะ B07 ได้รับอนุญาตให้เขียนเฉพาะ `web/app/api/submit/route.ts` · ยังไม่มี `web/package.json` และ Dockerfile ซึ่งต้องมี `next`, `pg` และ TypeScript 5 (Next 15 ใช้กับ TypeScript 7 ไม่ได้)

- [2026-12-15 18:18:15 · B07@yolo1] submit เก็บรูปที่ `UPLOAD_DIR/<batch_id>/<item_id>.jpg|.png` (ถ้าไม่ตั้ง UPLOAD_DIR จะใช้ `<cwd>/uploads`) · `items.storage_path` เป็น absolute path ให้ Dispatcher อ่านได้ตรง ๆ · ไฟล์ถูกย้ายเข้าที่ก่อน COMMIT จึงมีไฟล์ครบก่อนที่ Dispatcher จะเห็นแถว · `docker-compose.yml` ยังไม่มี volume สำหรับรูปอัปโหลด · ฟิลด์ฟอร์มคือ `files` (รับหลายไฟล์) และ `urgent=true`

- [2026-12-15 18:18:27 · B06#w1@yolo2] `web/dispatcher/index.ts` exports `startDispatcher()` and `stopDispatcher()`. Call it once from `instrumentation.ts`: `if (process.env.NEXT_RUNTIME==='nodejs'){ const {startDispatcher}=await import('./dispatcher/index.ts'); startDispatcher(); }`. It is safe to call more than once in the same process. The `pg` package is loaded only when first needed, so `web/package.json` must list `pg` as a dependency.

- [2026-12-15 18:18:27 · B06#w1@yolo2] the dispatcher uses the column and table names from schema.sql, not DESIGN: `items.request_id` (not `x_request_id`) and the `telemetry` table (not `upstream_stats`). `/results`, `/telemetry` and `/api/test/reset` must use the same names.

- [2026-12-15 18:18:27 · B06#w1@yolo2] the dispatcher reads files from `items.storage_path`. An absolute path is used as is; a relative path is joined to `UPLOAD_DIR` (default `/data/uploads`). The original filename is sent in the multipart `file` field, because mock-ai answers based on the filename. `DISPATCHER_ENABLED=0` turns the dispatcher off.

- [2026-12-15 18:18:27 · B06#w1@yolo2] the dispatcher imports `../lib/rules.ts` with the `.ts` extension, so Node type stripping can run it. Next.js `tsconfig.json` needs `"allowImportingTsExtensions": true`, which works alongside `noEmit`.

- [2026-12-15 18:18:27 · B06#w1@yolo2] dispatcher self-test: `cd /workspace/plans/sitegate/app && node --experimental-strip-types -e "import('./web/dispatcher/index.ts').then(m=>m.runSelfTest()).then(r=>process.exit(r.failed?1:0))"` gives 55/55 passing with no dependencies.

- [2026-12-15 18:23:35 · B08@yolo2] `/results` (B08) reads the DB directly and saves edits with its own server action using `checkOverride`, so it does not depend on `/api/items/[id]/override`. `override-open` is a GET form to `/results?override=<id>`, so there is only ever one edit box with unique testids on the page.

- [2026-12-15 18:23:35 · B08@yolo2] `build-stamp` must go in the footer of `web/app/layout.tsx` only. Don't put it in individual pages, or the testid will appear twice. `app/layout.tsx` doesn't exist yet.

- [2026-12-15 18:23:51 · B09@yolo1] `ai/train/train.py` (B09) มีคำสั่ง `prepare` → `train` → `eval-val` เขียนผลลง `~/hw/results/train/` และเก็บ `best.pt` กับ `baseline.pt` ไว้ใน `weights/` ค่า `conf_threshold` กับ `image_size` ที่ serving ต้องใช้ให้อ่านจาก `train-config.json` ส่วนตัวชี้วัดบน validation อยู่ใน `val-metrics.json`

- [2026-12-15 18:23:51 · B09@yolo1] train.py ตรึง Ultralytics ไว้ที่ `8.3.253` (เปลี่ยนได้ด้วย env `ULTRALYTICS_PIN`) ถ้ารุ่นที่ติดตั้งไม่ตรงจะหยุดทำงาน ฝั่ง serving (B10) ต้องใช้รุ่นเดียวกัน

- [2026-12-15 18:23:51 · B09@yolo1] `train.py eval-val --url http://127.0.0.1:8080 --model baseline|trained` ส่ง `POST /v1/detect` พร้อม `Authorization: Bearer $AI_API_KEY` และอ่าน header `X-Request-Id` / `X-Upstream` จากคำตอบ ถ้าไม่ใส่ `--url` จะรันในโปรเซสเดียวและบันทึก `x_upstream` เป็น `"inproc"`

- [2026-12-15 18:35:32 · B11@yolo1] `ai/loadgen/loadgen.py` (B11) has subcommands `eval --model baseline|trained` · `load --config c1|c2|c3 [--cluster] [--resume]` · `failover` · `summary [--check]` · `dashboard-agent` (rented machine, 127.0.0.1:8765) · `dashboard --capture` (our machine, page on 8766) · `video` · `finalize` · `stop-recorder` · `selftest`. It sends `POST /v1/detect` (multipart field `file`) with both `Authorization: Bearer $AI_API_KEY` and `X-API-Key`. It only accepts `--url http://127.0.0.1:8080` unless `--allow-any-url` is given.

- [2026-12-15 18:35:32 · B11@yolo1] eval reads `conf_threshold`/`image_size` from `train/train-config.json` and recomputes `answer` from `raw.boxes`. If the server's `raw.conf_threshold` doesn't match, it writes `answer=null` plus `error` for that row. Rows that fail get `raw={}`. Serving must switch models with `MODEL_PATH=... cluster.sh start c3` between the 2 rounds, because cluster.sh passes env through to the workers.

- [2026-12-15 18:35:32 · B11@yolo1] cluster.sh writes logs to `app/results/serving` by default, so on the rented machine set `SERVE_LOG_DIR=~/hw/results/serving`. `load --cluster` sets this automatically and copies `nginx_c1.conf`/`nginx_c2.conf`/`nginx.conf` into results with the API key replaced by `__AI_API_KEY__`, because cluster.sh writes the real key into the conf files.

- [2026-12-15 18:35:32 · B11@yolo1] failover gets N_f from `summary.json` c3.capacity and finds the 82xx processes from `.run/worker-82xx.pid` or `ss`. Right after second 30 it waits (at most until second 31.5) for every request still in flight to have started at or after second 30, so their errors land in [30,40). Then it sends a plain `kill <pid>` to every worker at once, and SIGKILL only if one is still alive after 8 s. After second 90 it restarts the workers with their original command and env. It also checks `nginx_error.log` (±1 s) and GPU 1 memory.

- [2026-12-15 18:35:32 · B11@yolo1] `cluster.sh kill-gpu` stops ports one at a time, each with a 5 s wait followed by `kill -9`, which could take up to 20 s. That's why failover stops the workers itself instead of calling cluster.sh. `finalize` gzips files over 50 MB and refuses to touch nginx_* files while NGINX is still running.

- [2026-12-15 18:38:28 · B12@cyolo1] rules 288/288, dispatcher 55/55, loadgen 56/56 ผ่าน; NGINX ส่งคำขอถึง mock-ai ทั้งสองตัวได้ แต่ Compose เต็มระบบติดที่ `web/Dockerfile` отсутств.
