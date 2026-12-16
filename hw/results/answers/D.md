# คำตอบระยะ D · SiteGate · เลขผู้สอบ 21

คำตอบสุดท้ายของ AI แต่ละขั้น คัดลอกคำต่อคำ (พรอมต์อยู่ใน `hw/PROMPTS.md`) · ผลที่ใช้ตัดสินหลังแก้อยู่ในไฟล์ของ `hw/test/` เพราะคำตอบเหล่านี้เป็นรอบแรกก่อนแก้

## D2 · Test Plan (subagent Claude Code)

> I wrote the D2 Test Plan, and my self-check script passes on every point.
>
> - **TC count:** 57 (P1: 40). Every TC has its own `evidence/gif/TC-<id>.gif`, a priority and requirement links. The script caught one wrong number I'd written in the plan (P1 41 → 40) and I fixed it.
> - **Minimum TCs:** 18/18 present and marked "⭐ ขั้นต่ำ §9": TC-R1-1..3, TC-R2-1..4, TC-R3-1..3, TC-R4-1..6, TC-PRI-1, TC-MOCK-1.
> - **Coverage:** FR 15/15, BR 16/16. Every TC also appears in the traceability table.
> - **Numeric exit criteria:** 7 (EX-1 to EX-7).
> - **PROMPTS.md:** the "D2 · Test Plan" section is appended and the A1–A4 section is untouched. No git was run.
>
> **Forbidden files:** I opened none. One `wc -l` glob over `docs/*.md` did print the name and line count of `BUGS-SECRET.md`, but not its contents.
>
> **Blindness risk for D5:** `DESIGN.md` §7 part 5, row V17, names which rules the bugs are in: "R3 · R4 · G6 ตาม BUGS-SECRET.md". Consider removing it.
>
> Files are in `D:/chanwanich/cwn-id21/repos/cwn-id21-track-a/hw/`:
> - `test/TEST-PLAN.md`
> - `PROMPTS.md`

## D3 · ตรวจไขว้ Test Plan (Codex CLI · cyolo1)

คำตอบเต็มอยู่ที่ [`test/PLAN-REVIEW-raw.md`](../../test/PLAN-REVIEW-raw.md) · ข้อที่แก้สรุปใน [`test/PLAN-REVIEW.md`](../../test/PLAN-REVIEW.md)

## D4 · Playwright + GIF (subagent Claude Code · รอบแรก)

> ## D4 SiteGate (track A): 53 pass, 1 fail, 3 not run, the same in two runs back to back
>
> All 57 test cases are implemented and were run against the fresh clone at `c2d6dde` with `BUG_MODE=0`: one trial run (`dev1`), then `run1` (309 s) and `run2` (310 s) in a row.
>
> | | run1 | run2 |
> |---|---|---|
> | Passed | 53 | 53 |
> | Failed | 1 (TC-FO-1) | 1 (TC-FO-1) |
> | Not run | 3 | 3 |
>
> - **Not run:** TC-BUG-1 is skipped unless `RUN_BUGHUNT=1` (phase D5). TC-TRAIN-1 and TC-SERVE-1 are marked "ยังไม่รัน — รอระยะ M/C" because `hw/results/train/*`, `serving/*` and `quality/*predictions.jsonl` don't exist yet.
> - **Flaky:** 0. All 57 per-test results matched across the two runs, and `dev1` matched too. I didn't have to fix any script errors (สคริปต์ผิด).
>
> ## The one failure: TC-FO-1, classified เว็บผิด
>
> - **What still works:** after `mock-ai-1` was stopped, 20/20 items came back `OK`, with 0 `ERROR` and attempts=1. So the core of V16 holds.
> - **Why it fails:** `/telemetry` showed `172.19.0.2:8101 down 5` and `172.19.0.4:8101 up 25`. There is no `:8201` row, and two rows end in `:8101`. DESIGN §5.5 (L356) and §7 part 3 say `mock-ai-1` listens on 8201.
> - **Likely cause** (I pointed at the lines; I did not try a fix):
>   - `hw/app/mock-ai/server.py:36` hard-codes port 8101.
>   - `hw/app/docker-compose.yml:75` has `mock-ai-1` `expose: "8101"`.
>   - `hw/app/nginx/nginx.conf:18` has `server mock-ai-1:8101`.
> - **Restart:** `mock-ai-1` was restarted in `finally` every time and was confirmed running afterwards.
>
> ## Something the plan doesn't catch: TC-SEC-1 passes, but NGINX doesn't check the API key
>
> The 401 responses carry `X-Upstream: 172.19.0.4:8101` (confirmed with curl), so the mock upstream rejects the request, not NGINX. `nginx.conf` has no `$auth_ok` map, which DESIGN §5.5 requires. This is probably เว็บผิด, but the plan's expected results don't test for it, so it is written up as a plan correction (P1).
>
> ## Exit criteria
>
> | Criterion | Result | Status |
> |---|---|---|
> | EX-1 | P1 39/40 | **Not met** (TC-FO-1) |
> | EX-2 | 18/18 minimum cases | Met |
> | EX-3 | 53/57 = 93.0%; the one failure is classified | **Not met** (54/57 = 94.7% even if TC-FO-1 is fixed, until TC-BUG-1 runs in D5) |
> | EX-4 | flaky 0; about 5 min per run | Met |
> | EX-5 | GIFs within all limits (see below) | Met |
> | EX-6 | FR 13/15 (FR-13 waits for D5, FR-14 for M/C); BR 16/16 | Pending |
> | EX-7 | Bug hunt | Pending (D5) |
>
> ## GIFs (made from run2)
>
> - 57 files, 10 fps, 960×600 (checked with ffprobe).
> - Largest is 2,820,468 bytes (TC-LB-1); longest is 19.5 s.
> - Three videos were sped up to fit 20 s: TC-RES-1 ×1.38, TC-G10-1 ×1.03, TC-FO-1 ×1.72.
> - Total is 47,352,997 bytes. The three not-run cases record their HTML-report page.
>
> ## Files written
>
> - `D:\chanwanich\cwn-id21\repos\cwn-id21-track-a\hw\test\e2e\`: config, helpers, file generator, `gif.mjs`, README, `.gitignore` and 10 spec files.
> - `D:\chanwanich\cwn-id21\repos\cwn-id21-track-a\hw\evidence\gif\TC-*.gif`: 57 files.
> - `D:\chanwanich\cwn-id21\repos\cwn-id21-track-a\hw\test\TEST-REPORT.md`: follows track B's structure, with 8 plan-correction proposals (P1–P8).
> - Run outputs (`run1`, `run2`, `gif.log`) are in the container under `/workspace/plans/sitegate/test-e2e/`.
>
> ## Caveats
>
> - **TC-SYS-1 (1):** this does not measure how long the stack takes to come up. It was already running, so health answered on the first poll (P4).
> - **TC-G5-1:** the NGINX log has no file name, so I checked totals (500×5, 200×2, 7 lines in all) rather than the per-file sequence the plan asks for (P2).
> - **TC-G8-1:** the page saves overrides through a Server Action, so the 400 for cases (1) and (2) was measured by calling the API directly (P3).
> - **TC-SEC-1:** it calls NGINX at `127.0.0.1:8080` from the test process instead of `docker compose exec web` (P5).
>
> ## Blindness
>
> - **Not opened:** `BUGS-SECRET.md`, any `*bug*` test file, `lib/__tests__`, or any part of `rules.ts`, and I didn't search for BUG_MODE handling.
> - **Opened, to find selectors:** results, submit, login and report UI files, several API routes, `nginx.conf` and the compose file. I also read the first 60 lines of `hw/app/TEST.md`.
> - **Seen in passing:** a port search showed one comment line in `mock-ai/server.py` about `fail2`, which DESIGN already describes.
> - **`.env`:** I only read the `BUG_MODE` line, which shows `BUG_MODE=0`.
> - Nothing revealing about the planted bugs came up. No commit or push.

## D5 · ล่าบั๊ก

ไม่มีคำตอบจาก AI แยก · agent หลักรัน TC-BUG-1 เอง · ผลอยู่ที่ [`test/BUG-HUNT.md`](../../test/BUG-HUNT.md)

## D1 · EXPLORATION (subagent Claude Code)

> ## D1 track A: the exploration is finished. I found 4 mismatches and 17 observations, and nothing at high severity.
>
> I ran all 5 charters for real with playwright-cli and curl inside `multi-account`, on 2026-12-16 between 09:56 and 10:27 UTC. Nothing was committed or pushed.
>
> **Files written:**
> - `D:\chanwanich\cwn-id21\repos\cwn-id21-track-a\hw\test\EXPLORATION.md` follows track B's layout. Each charter has its UTC start/end, a table where the expected result was written from the docs before the observed one, and a mismatch/observation column. It ends with a summary table, the M and O lists with severity, doc lines and evidence pointers, and a list of what was not tested.
> - `D:\chanwanich\cwn-id21\repos\cwn-id21-track-a\hw\test\evidence\exploration\CH-1..CH-5` holds 2.5 MB in total: 28 PNGs plus `cmdlog.txt` (every command and its output) and text logs per charter. In those logs the one real session cookie (in CH-4/cmdlog.txt) is redacted, and the seed password is replaced with `<seed-password>`. No storage state, cookie jar or `.env` was copied. The only key that appears is the public `hw-mock-api-key`.
>
> **Rows per charter:** 89 in total.
>
> | Charter | Rows | Mismatches |
> |---|---|---|
> | CH-1 | 21 | 0 |
> | CH-2 | 15 | 0 |
> | CH-3 | 19 | 2 |
> | CH-4 | 16 | 1 |
> | CH-5 | 18 | 1 |
>
> **Mismatches, all reproduced on the running stack:**
> - **M-3 (medium, CH-4): logging out does not end the session.**
>   - After `POST /api/auth/logout` (200, `Max-Age=0`), replaying the old cookie still works: `/api/auth/me` 200, `/api/results` 200, `POST /api/submit` 201. I ran it twice.
>   - The database has no `sessions` table, and the cookie payload is a signed `{"u":"staff1","exp":…}`.
>   - This contradicts DESIGN.md L60 and L78–82 (the `SESSIONS` table with `token_hash`). TEST-PLAN.md L74 (TC-AUTH-2) only passes because the browser deletes the cookie itself.
>   - Cause is a hypothesis, not checked in code: the session is a stateless signed token, so the server has nothing to revoke.
> - **M-1 (low, CH-3): the mock returns no detection boxes.** It answers with `raw.boxes: []` and no `conf_threshold`, `server` or `imgsz`, and the `detections` table has 0 rows against 1,117 summed counts. This contradicts DESIGN.md L467, §5.3 L276–298 and §6.4 L421. Statuses are unaffected because they come from `answer`.
> - **M-2 (low, CH-3): NGINX lets keys through that differ only in letter case.** `bearer hw-mock-api-key` and `Bearer HW-MOCK-API-KEY` reach the upstream: the 401 carries `X-Upstream`, so the upstream rejected it, not NGINX. This contradicts DESIGN.md L261. The end result is still 401. Cause is a hypothesis: the `map` at `hw/app/nginx/nginx.conf:16` matches strings without regard to case.
> - **M-4 (low, CH-5): the override dialog never calls `POST /api/items/:id/override`.** It posts to `/results?override=<id>`, which answers 303. TEST-PLAN.md L222 expects that endpoint to return 400/200 from the dialog. FR-07 (REQUIREMENTS L35) names the endpoint; it exists and enforces G8.
>
> **Observations by severity:**
> - **Medium (2):**
>   - O-10: the `/results` page has no header, so no menu and no logout button, for both staff and reviewer. The table is also cut off at 1280 px.
>   - O-13: double-clicking save in the override dialog writes 2 history rows, the second being X→X. It happened 2 out of 2 times; a single click as control wrote 1 row.
> - **Low (15):**
>   - an unknown `urgent=maybe` silently becomes a normal batch
>   - a field named `file` is accepted as well as `files`
>   - a JPEG that is only its header bytes plus junk is accepted
>   - an empty filename gives an error message with no file name in it
>   - slightly misspelled mock filenames silently fall back to the default answer
>   - ERROR rows show 0/0/0/0 for the counts
>   - `poison` anywhere in the name, even inside `poisonless`, gives ERROR
>   - raw HTML from the upstream is stored in `last_error` and shown in the row
>   - one poison item marks both upstreams `down` on /telemetry
>   - a username with a trailing space logs in
>   - a permission redirect to /login gives no reason, and an old tab doesn't know the account changed
>   - an override to the same status is accepted
>   - reasons have no length limit (5,000 code points went in) and lowercase `ok` is accepted
>   - ERROR rows show the override button even though the server rejects it
>   - a rejected reason ends up in the URL query string
>
> **Web source files opened:** none under `hw/app/web/**`. Outside it I read:
> - the route file names only, from a `find` listing
> - `hw/app/docker-compose.yml` (first 80 lines)
> - `grep` of `hw/app/nginx/nginx.conf`, lines 16 and 36
> - the test helpers `hw/test/e2e/files.ts` and `helpers.ts`
>
> I did not open BUGS-SECRET.md, any file with "bug" in its name, `web/lib/__tests__/` or `rules.ts`. I did not search for BUG_MODE handling.
>
> **Stack state:**
> - I restarted `web` once (CH-3, to check recovery of items stuck mid-processing).
> - I stopped `mock-ai-1` once (failover check) and started it again.
> - `docker compose ps` shows all 5 services Up, health is 200, `BUG_MODE=0` is unchanged, and the dispatcher is unpaused.
> - My helpers live in `/workspace/plans/sitegate/explore`. The track B scripts in `/usr/local/bin` were left alone and not used.
>
> **Not tested, and why:**
> - An `ok_rate` of exactly 89.95 needs a denominator of 2,000 items.
> - Items submitted across midnight Bangkok time would need the clock moved.
> - The G5 60-second timeout: the mock has no filename that makes it slow.
> - NGINX 502/503 with both upstreams stopped: not exercised, to avoid a longer outage.
> - G6 concurrency above 20, and only one run at 20.
> - `/results` with 300 or more rows: the most I opened was 212.
> - GPU mode: there is no GPU here.
> - Every session ran 2–10 minutes, shorter than the 20–30 minute timebox, because it was scripted rather than clicked by hand. EXPLORATION.md says so.
