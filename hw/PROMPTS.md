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
