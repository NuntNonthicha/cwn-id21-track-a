# PROMPTS · SiteGate (โจทย์ 7 · เลขผู้สอบ 21)

พรอมต์ที่ใช้จริงในแต่ละขั้น (คัดลอกคำต่อคำ)

## A1–A4

````text
You are writing the Phase A (Requirement & Design) documents of a course homework for ONE problem. Write in Thai, in the same style as the course's example documents.

PROBLEM: 07_sitegate (Track A — YOLO11s fine-tune)
Problem file: D:/chanwanich/Teaching_CWN2026/05_Final_Homework/problems/07_sitegate.md
Output folder (write ONLY here): D:/chanwanich/cwn-id21/07_sitegate/hw/

READ FIRST
1. The problem file above, fully (interview §1.1, roles, R1–R4, mock format, quality criteria §7, serving SLO §8, minimum test cases §9).
2. D:/chanwanich/Teaching_CWN2026/05_Final_Homework/README.md — only these line ranges: 242–336 (system, 2 tracks, components, ports), 337–380 (terms, statuses, global rules G1–G12 with edge values), 398–405 (Phase A deliverables), 466–504 (serving protocol), 725–850 (web requirements for grading: 5 parts incl. data-testid, test accounts, mock processor/test API), 909–920 (Phase A grading rubric A1–A4).
3. FORMAT TEMPLATE ONLY (do not copy its problem-specific content): D:/chanwanich/Teaching_CWN2026/05_Final_Homework/example/A_sitefleet/docs/ (USER-STORIES.md, REQUIREMENTS.md, DESIGN.md, TEST-DATA.md, BUGS-SECRET.md).

WRITE these 5 files in hw/docs/:
- USER-STORIES.md (A1): ≥ 15 stories (aim 18–22). Each: id, role (must be one of the 3 roles named in the problem file), story, priority Must/Should/Could, and a verbatim quote from interview §1.1 as its source.
- REQUIREMENTS.md (A2): FR list · BR with ALL 16 rules G1–G12 and R1–R4, and every rule that has a number gets exactly 3 edge points (below/at/above) matching the README/problem file exactly · NFR ≥ 6 including the problem's serving SLO numbers and quality target/min-gap numbers copied exactly from the problem file · table User Story → Requirement where every Must story maps to ≥ 1 requirement.
- DESIGN.md (A3): 4 Mermaid diagrams (Architecture flowchart, erDiagram, sequenceDiagram, stateDiagram-v2) that render on GitHub — wrap Thai/special-character labels in double quotes, no parentheses/colons unquoted inside node labels, no HTML except <br>. API contract Dispatcher ↔ NGINX for this track (request/response JSON, headers Authorization/X-Upstream/X-Request-Id, error codes). Outbox/Dispatcher design that explains how G3, G4, G5, G6 are implemented (incl. FOR UPDATE SKIP LOCKED, 4:1 counter, attempts ≤ 3, 429 + Retry-After formula). A section covering all 5 parts of "ข้อกำหนดของเว็บเพื่อการตรวจ" (README 725–850) adapted to this problem.
- TEST-DATA.md (A4): concrete test data for every edge point of R1–R4 (and G-rule edges), expressed in this problem's mock input format (problem file "รูปแบบจำลอง") with the expected status.
- BUGS-SECRET.md (A4): exactly 3 bugs for BUG_MODE=1, chosen from R1–R4 and G3–G6, each wrong exactly at an edge value (state correct behaviour, buggy behaviour, the edge value that reveals it).

Also write:
- hw/PROMPTS.md: a section "A1–A4" containing this exact prompt text verbatim (the course requires recording the real prompts used).
- hw/results/answers/A.md: your short final report (what was produced, counts).

RULES
- Every number must match the problem file / README exactly; never invent SLO or thresholds. If something is ambiguous, write it as an explicit assumption in the doc.
- Placeholders where unknown: examinee number is 21, machine label `hw-21a-49ym0p` (nonce not yet issued).
- Do not modify anything outside the output folder. Do not run git.

SELF-CHECK before finishing, and put the results in your final report: story count & every story has priority + role from the 3 roles; BR count = 16; list of numeric rules each with 3 edges; NFR count and the SLO/quality numbers you used next to their source line in the problem file; Mermaid blocks count = 4 (and their types); G3/G4/G5/G6 each covered in DESIGN; 5 web-requirement parts present; 3 bugs. Keep the final report under 200 words.
````

## D2 · Test Plan

````text
Write the D2 Test Plan (in Thai, same style as the course docs) for course homework problem 7 SiteGate (Track A).

FORBIDDEN TO READ (the later bug hunt D5 must stay blind): any file named BUGS-SECRET.md anywhere, and anything under D:/chanwanich/cwn-id21/07_sitegate/. Do not open, grep, or list their contents.

Write ONLY: D:/chanwanich/cwn-id21/repos/cwn-id21-track-a/hw/test/TEST-PLAN.md
Then APPEND (do not rewrite existing content) a section "## D2 · Test Plan" containing this exact prompt text verbatim to D:/chanwanich/cwn-id21/repos/cwn-id21-track-a/hw/PROMPTS.md. Do not touch other files. Do not run git.

READ
- D:/chanwanich/cwn-id21/repos/cwn-id21-track-a/hw/docs/REQUIREMENTS.md (every FR and BR id), USER-STORIES.md, DESIGN.md (pages, data-testid, test accounts, test API), TEST-DATA.md (edge data in mock filename format p<P>_nh<NH>_nm<NM>_nv<NV>)
- D:/chanwanich/Teaching_CWN2026/05_Final_Homework/problems/07_sitegate.md §9 "Test Case ขั้นต่ำเฉพาะข้อ" (every listed minimum TC must appear, keep their ids/intent)
- D:/chanwanich/Teaching_CWN2026/05_Final_Homework/README.md lines 436–445 (Phase D), 725–850 (web requirements; §5 lists what the instructor's V suite checks; also the file-size caps for GIFs), 965–978 (rubric D1–D5)

REQUIREMENTS FOR THE FILE (rubric D2a–D2d)
- 40–60 Test Cases with ids `TC-…`. Each: id, title, linked requirement ids (FR/BR/US), preconditions (account/role, AI_MODE=mock), steps (Playwright-automatable: page, data-testid, input file names in mock format), expected result (exact status / HTTP code / header value / number), priority. One TC may check several edge points of the same rule when they share the same steps, to keep the GIF count and total size within the caps.
- Include every minimum TC from the problem file §9, marked as such.
- Cover the global rules G1–G12 at their edge values (G1 30/31/0, G2 5 MiB exactly and +1 byte, G3 5/6, G4 urgent streak 3/4, G5 fail 2 then success / fail 3 → ERROR via test API, G6 P+n 199/200/201 with Retry-After: 60, G8 9/10/11 chars, G9 rounding & NA, G10 below/at/above threshold, G11 CSV header order, G12 role permissions) and every R1–R4 edge from TEST-DATA.md.
- Traceability table: every FR and every BR id in REQUIREMENTS.md → ≥ 1 TC, with a check line stating counts (FR covered x/x, BR covered 16/16).
- Exit Criteria: ≥ 2 numeric conditions.
- Each TC names the GIF it will produce: evidence/gif/TC-<id>.gif.
- Note at top: plan written before the web exists; data-testid ids follow DESIGN.md; the author did not read BUGS-SECRET.md.

SELF-CHECK by script before finishing and report (≤ 150 words): TC count, minimum-TC ids present, FR x/x and BR 16/16 coverage, number of numeric exit criteria, and confirm you did not open any forbidden file.
````

## B1–B2 · แตกบล็อก · DAG · Gantt

ใช้สกิล `dag-planner` ใน container `multi-account` (บัญชียังไม่ล็อกอิน จึงวางแผนด้วยโควตาสมมติ)

```bash
D=/root/ai-accounts/.Claude/shared/skills/dag-planner/scripts/dagplan.py
python3 $D doctor
python3 $D dag sitegate --blocks sitegate/blocks.json
python3 $D plan sitegate --accounts yolo1:80,yolo2:80,cyolo1:80
python3 $D plan sitegate-whatif --accounts yolo1:5,yolo2:80,cyolo1:80   # What-if: yolo1 โควตาหมด
```

`blocks.json` 12 บล็อกเขียนจาก `docs/REQUIREMENTS.md` และ `docs/DESIGN.md` ตามกติกาแตกบล็อกของ `dag-planner` (บล็อกแรก = โครงโปรเจกต์ · บล็อกสุดท้าย = รวม + ทดสอบ `exclusive`)

## B3 · ให้ทีมรันจริง

ทีมคือ yolo1 · yolo2 (Claude Code) และ cyolo1 (Codex CLI) ใน container `multi-account` คำสั่งทั้งหมดรันใน container:

```bash
D=/root/ai-accounts/.Claude/shared/skills/dag-planner/scripts/dagplan.py
T=/root/ai-accounts/.Claude/shared/skills/agent-team/scripts/team.py
python3 $T check && python3 $T quota --refresh yolo1 yolo2 cyolo1
python3 $D plan sitegate --accounts yolo1,yolo2,cyolo1        # โควตาจริง
python3 $D export sitegate && python3 $D run sitegate --detach  # run sitegate-20261215-180803
# B02 ไม่มี image_gen · B09 หมดเวลา 600 s → resume run เดิม
python3 $T run /workspace/.agent-team/sitegate-20261215-180803/graph.json --resume sitegate-20261215-180803 \
  --workers yolo1,yolo2,cyolo1 --set "B02.prompt=<prompt เดิม> · ถ้าไม่มี image_gen ให้วาดด้วย Python ไลบรารีมาตรฐาน (zlib + struct) …" \
  --set B09.timeout=1800 --set B08.timeout=1800 --set B12.timeout=1800 --set B11.timeout=1200
python3 $D report sitegate
# run ต่อ: output แบบโฟลเดอร์ (plan/sitegate-fix/blocks.json · plan/sitegate-fix2/blocks.json)
python3 $D dag sitegate-fix --blocks /workspace/plans/sitegate-fix-blocks.json && python3 $D plan sitegate-fix --accounts yolo1,yolo2,cyolo1 \
  && python3 $D export sitegate-fix && python3 $D run sitegate-fix --detach && python3 $D report sitegate-fix
python3 $D dag sitegate-fix2 --blocks /workspace/plans/sitegate-fix2-blocks.json && python3 $D plan sitegate-fix2 --accounts yolo1,yolo2,cyolo1 \
  && python3 $D export sitegate-fix2 && python3 $D run sitegate-fix2 --detach && python3 $D report sitegate-fix2
```

Prompt ของแต่ละบล็อกสร้างจาก `blocks.json` โดย `dagplan.py export` และเก็บไว้ใน `graph.json` ของแต่ละ run

## D3 · ตรวจไขว้ Test Plan ด้วย CLI อีกค่าย

Codex CLI (`cyolo1`) ผ่าน agent-team ใน container `multi-account` · run `20261216-131833-pkwy` · โหนด `D3A` (`cwd` `/workspace/d3/a` มีสำเนา TEST-PLAN · โจทย์ · REQUIREMENTS · USER-STORIES · DESIGN · TEST-DATA · ไม่มี BUGS-SECRET) · ผลดิบ `test/PLAN-REVIEW-raw.md` · agent หลัก (Claude Code) แก้ TEST-PLAN ตามข้อที่รุนแรงสูงแล้วสรุปใน `test/PLAN-REVIEW.md`

````text
คุณคือผู้ตรวจไขว้ Test Plan (ขั้น D3) ของโจทย์ 7 SiteGate · Test Plan เขียนโดย Claude Code (ค่าย Anthropic) คุณเป็น Codex CLI (ค่าย OpenAI)
อ่าน /workspace/d3/a/TEST-PLAN.md เทียบกับ /workspace/d3/a/PROBLEM.md (ไฟล์โจทย์ โดยเฉพาะหัวข้อ Test Case ขั้นต่ำ) /workspace/d3/a/REQUIREMENTS.md /workspace/d3/a/USER-STORIES.md /workspace/d3/a/DESIGN.md /workspace/d3/a/TEST-DATA.md
หาข้อบกพร่องของแผน: Test Case ขั้นต่ำของโจทย์ที่ขาดหรือเจตนาไม่ตรง · ค่าขอบที่ผิดหรือขาด (ต่ำกว่า/เท่ากับ/สูงกว่าเส้น) · ผลที่คาดหวังที่ขัดกับ REQUIREMENTS · FR หรือ BR ที่ไม่มี Test Case · Exit Criteria ที่วัดไม่ได้ · ขั้นตอนที่ทำจริงไม่ได้หรือกำกวม
เขียนผลเป็นภาษาไทยลงไฟล์ /workspace/d3/a/REVIEW.md เท่านั้น รูปแบบ: ตาราง | # | รุนแรง (สูง/กลาง/ต่ำ) | Test Case หรือหัวข้อ | ปัญหา | หลักฐาน (ไฟล์:บรรทัด) | ข้อเสนอแก้ | แล้วสรุปจำนวนแต่ละระดับ
"สูง" = ทำให้ Test Case ผ่านทั้งที่เว็บผิด หรือขาด Test Case ขั้นต่ำ/FR/BR · ห้ามแก้ไฟล์อื่น
````

## D4 · Playwright ทุก Test Case + GIF

ส่งให้ subagent (Claude Code) เขียนและรันในคอนเทนเนอร์ทดสอบ · หลังได้ผล agent หลักแก้เว็บตามข้อที่เป็นเว็บผิด แก้สคริปต์ที่ผิด แล้วรันครบ 2 รอบใหม่ (รายละเอียดใน `test/TEST-REPORT.md`)

````text
Implement and run phase D4 (Playwright end-to-end tests with GIF evidence) for the homework web app SiteGate (track A). Report honestly; never fake a pass.

## Where things are
- App runs inside Docker container `multi-account` (`docker exec multi-account bash -lc '...'`; from Git Bash prefix `export MSYS_NO_PATHCONV=1` so `/workspace` paths aren't rewritten). Not reachable from the Windows host. It was started from a fresh clone: `/workspace/clone-a` (repo root, commit `c2d6dde`), compose dir `/workspace/clone-a/hw/app` (project `app`: web, db, nginx, mock-ai-0, mock-ai-1), `.env` copied from `.env.example` (BUG_MODE=0). Web `http://127.0.0.1:3430`, NGINX `http://127.0.0.1:8080`, NGINX log under `/workspace/clone-a/hw/app/logs/`. Healthy now; build-stamp = `hw-21a-49ym0p · mock · c2d6dde · <UTC>`.
- Test plan to implement: `D:\chanwanich\cwn-id21\repos\cwn-id21-track-a\hw\test\TEST-PLAN.md` (57 test cases; P1 = 40; shared steps S-RESET, S-LOGIN, S-SUBMIT, S-WAIT…; exit criteria EX-1… in §6). Supporting: `hw/docs/DESIGN.md` (data-testids, Test API), `hw/docs/TEST-DATA.md` (mock filenames like `p5_nh1_nm0_nv0.jpg`), `hw/docs/REQUIREMENTS.md`, app source `hw/app/`.
- A finished, working suite for the sibling app (track B, same course rules, similar structure) exists at `D:\chanwanich\cwn-id21\repos\cwn-id21-track-b\hw\test\e2e\` (playwright.config.ts, helpers.ts, files.ts, gif.mjs, bug-gif.mjs, specs/, README). REUSE its infrastructure (config, video, GIF conversion with a 3,000,000-byte cap, helpers pattern, one video per test, login via API for request contexts, bug-hunt runner TC-BUG-1 pattern) and adapt selectors/flows to SiteGate. Inside the container, Playwright 1.66 + Chromium are installed (`/workspace/e2e/node_modules`, browsers in `/opt/ms-playwright`; you can copy `/workspace/plans/invoiceflow/test-e2e/node_modules` or symlink), ffmpeg is installed. Work in `/workspace/plans/sitegate/test-e2e/`.
- Lessons from track B: write test helpers so `APP_DIR` and `REPO_DIR` env vars point at the clone (`/workspace/clone-a/hw/app`, `/workspace/clone-a`); a unit-level timeout test must simulate any AI timer ≥ the limit (the app now aborts at limit + 1 ms because only "over 60 s" fails); key-pattern searches must use real key bodies (e.g. `\bsk-[A-Za-z0-9_-]{20,}`), not bare prefixes; G6-style fills must not overflow the queue cap unintentionally.

## Hard rules
- Stay blind for the later bug hunt: DO NOT open `hw/docs/BUGS-SECRET.md`, any `*bug*` test file, `hw/app/web/lib/__tests__/run.sh` or similar test runner scripts with comments, nor the header comment block of `hw/app/web/lib/rules.ts`; do not grep for BUG_MODE handling. Never set BUG_MODE=1 yourself — implement TC-BUG-1 (if the plan has a BUG_MODE case) so it is skipped unless `RUN_BUGHUNT=1`, following track B's pattern (flip BUG_MODE in `APP_DIR/.env`, `docker compose up -d web`, run the rule subset into `hw/test/evidence/bughunt/`, always restore BUG_MODE=0). If you accidentally read anything revealing, say so in the report.
- Test cases needing GPU/training results (e.g. TC-TRAIN-1, TC-SERVE-1): implement, skip until the result files exist, report "ยังไม่รัน — รอระยะ M/C".
- Do not modify application code. If the web disagrees with the plan, the test fails and you classify it (เว็บผิด / แผนผิด / สคริปต์ผิด) with evidence; for เว็บผิด give file:line of the likely cause. Fix สคริปต์ผิด in your own code. No git commit/push. No secrets printed; don't read `.env` beyond BUG_MODE handling.
- Failover tests may stop `mock-ai-1` and must always restart it.
- workers: 1, serial, every test starts with reset.

## Outputs (final versions copied to host with docker cp)
1. `D:\chanwanich\cwn-id21\repos\cwn-id21-track-a\hw\test\e2e\` — config, helpers, file generator, specs (titles start with the TC id), gif.mjs, README with run commands. No node_modules/results/videos (add a .gitignore).
2. `D:\chanwanich\cwn-id21\repos\cwn-id21-track-a\hw\evidence\gif\TC-<id>.gif` — one per test case: 10 fps, 960 px wide, ≤ 3,000,000 bytes, ≤ 20 s, total ≤ 90 MB (speed up long videos; unit/skipped cases record their HTML-report page).
3. `D:\chanwanich\cwn-id21\repos\cwn-id21-track-a\hw\test\TEST-REPORT.md` (Thai, same structure as track B's `hw/test/TEST-REPORT.md` — read it): run info and exact commands, per-TC table, totals, each failure classified with expected vs actual and cause, plan-correction proposals, exit criteria EX-… measured, transparency notes. Run the full suite TWICE in a row for the stability criterion and compare per-test results.

## Report back (≤ 500 words)
Pass/fail/skip counts, failing TCs with classification + one-line evidence (and file:line for web bugs), exit criteria status, GIF stats (count, max bytes, max seconds, total), flaky comparison, files written, anything uncertain or any blindness slip.
````

## D5 · ล่าบั๊ก `BUG_MODE=1`

ไม่มีพรอมต์แยก · agent หลักรัน TC-BUG-1 ของชุด D4 เอง แล้วเปิด `BUGS-SECRET.md` หลังรันเสร็จเพื่อเทียบ

```bash
cd hw/test/e2e
RUN_BUGHUNT=1 APP_DIR=<clone>/hw/app REPO_DIR=<clone> E2E_OUT=bughunt npx playwright test --grep TC-BUG-1
node bug-gif.mjs <bughunt dir> <video dir>   # ตารางผลรายข้อ → evidence/gif/TC-BUG-1.gif
```

## D1 · Test Charter + EXPLORATION ด้วย playwright-cli

Test Charter 5 ใบเขียนโดย agent หลัก (`test/CHARTERS.md`) · การสำรวจส่งให้ subagent (Claude Code) · agent หลักทำซ้ำข้อที่ไม่ตรงด้วย curl ก่อน commit

````text
You are doing phase D1 (exploratory testing) for track A of a homework project: SiteGate, a web app that checks safety gear at a site gate. Work only inside what is described here.

## Where things are
- Repo (Windows host): `D:\chanwanich\cwn-id21\repos\cwn-id21-track-a`. Read `hw/test/CHARTERS.md` (5 charters CH-1..CH-5, already committed), `hw/docs/REQUIREMENTS.md`, `hw/docs/DESIGN.md`, `hw/test/TEST-PLAN.md`.
- Format template to follow closely: track B's finished D1 at `D:\chanwanich\cwn-id21\repos\cwn-id21-track-b\hw\test\EXPLORATION.md` and its evidence layout `...\track-b\hw\test\evidence\exploration\CH-1..CH-5`. Copy the structure (per-charter session header, a table where the EXPECTED result is written BEFORE the observed result, a mismatch column, then an observations list with severity), not the content.
- The app runs inside Docker container `multi-account` (Docker Desktop). The host cannot reach it: run everything with `docker exec multi-account sh -c '...'`. In Git Bash, `export MSYS_NO_PATHCONV=1` first. Use Windows paths like `D:/...` (not `/d/...`) for any host-side git or docker cp argument.
  - Stack: `/workspace/clone-a/hw/app` (compose project `app`, commit `0f1e931`). Web `http://127.0.0.1:3430`, NGINX `http://127.0.0.1:8080`. `.env` is a copy of `.env.example` (`AI_MODE=mock`, `BUG_MODE=0`, `ENABLE_TEST_API=1`, `TEST_KEY=hw-test-key`). Seed accounts and passwords are in DESIGN/.env.example.
  - Tools already installed in the container: `playwright-cli` (`@playwright/cli` 0.1.26, global), Chromium headless shell, ffmpeg, curl. There may be leftover helper scripts in `/usr/local/bin` (`p`, `api`, `sub`, `ovr`, `login`) written for track B: check what they do before using them, they may point at track B values. Work in a new dir such as `/workspace/plans/sitegate/explore`.
  - Test input images: filenames like `p5_nh1_nm0_nv0.jpg` drive the mock AI answer (P persons, NH no-helmet, NM, NV). `hw/test/e2e/files.ts` shows how real JPEGs are generated with ffmpeg.

## What to produce (files on the Windows repo, do not commit or push)
1. `hw/test/EXPLORATION.md`: for each charter CH-1..CH-5, run a real session with playwright-cli (and curl where the charter is about API/NGINX). Write the expected result from REQUIREMENTS/DESIGN/TEST-PLAN first, then what you observed. Aim for roughly 12-18 probes per charter. Record start/end time (UTC) per session. End with an observations list (severity low/medium/high, with the file:line or page and evidence pointer) and a summary count (rows, mismatches, observations).
2. Evidence under `hw/test/evidence/exploration/CH-1` .. `CH-5`: screenshots (png) and short text logs (curl output, snapshots). Keep the total under about 5 MB. Copy out with `docker cp`.

## Rules (must follow)
- Blindness for the bug hunt: do NOT open `hw/docs/BUGS-SECRET.md`, any test file with `bug` in its name, `web/lib/__tests__/`, or `web/lib/rules.ts`, and do not search for `BUG_MODE` handling in code. Do not change `BUG_MODE`; it must stay `0`. If you open other web source files to understand behaviour, list them in the report.
- Do not edit app code, `.env`, compose files, or anything under `hw/app`. Do not stop the stack. If a charter needs a container stopped (failover), restart it afterwards and confirm with `docker compose ps`.
- Never print, commit or copy secrets: no Playwright storage state files, no cookies files, no `.env`. The mock key `hw-mock-api-key` and test key `hw-test-key` are public defaults and may appear.
- Call a mismatch a mismatch only when observed differs from the documented expectation; say which document line. A guess about cause must be labelled as a hypothesis.
- No commit, no push.

## Report back
Rows per charter, mismatches (with doc reference), observations by severity, evidence size, the list of web source files you opened, and anything you could not test and why.
````
