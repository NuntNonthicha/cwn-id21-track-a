# SiteGate e2e (D4) — Playwright

Implements `hw/test/TEST-PLAN.md` (57 test cases). One shared database → `workers: 1`, serial; every test starts with `S-RESET`.

| File | What |
|---|---|
| `playwright.config.ts` | serial, video on (1280 × 800), trace on failure, reporters list + JSON + HTML into `$E2E_OUT` (default `out/`) |
| `helpers.ts` | shared steps §3: `RESET` `PAUSE` `RESUME` `LOGIN` `SUBMIT` `API` `API_SUBMIT` `WAIT` `API_WAIT` `ROW` `rows` `FILL` · NGINX log reader · `telemetry` · `reportRow` · `override` |
| `files.ts` | test files at runtime into `.files/` (needs `ffmpeg`): real 640 × 640 JPEG/PNG/GIF, exact-byte JPEG `_sz79/_sz80/_sz81` = 5,242,879/880/881 bytes (COM padding), `_fake.jpg` |
| `specs/*.spec.ts` | the test cases; every title starts with its `TC-…` id |
| `gif.mjs` | videos → `hw/evidence/gif/TC-<id>.gif` (10 fps · 960 px · ≤ 3,000,000 bytes · ≤ 20 s, longer videos sped up) · skipped tests record their HTML-report page · prints stats, exit 1 if a limit is exceeded |

## Run

App up first: `cd hw/app && cp .env.example .env && docker compose up -d --build` → `GET http://127.0.0.1:3430/api/health` = 200. Needs Node 22, `ffmpeg`, Docker CLI (TC-FO-1 stops/starts `mock-ai-1`).

```bash
cd hw/test/e2e
npm install && npx playwright install chromium
APP_DIR=$PWD/../../app REPO_DIR=$PWD/../../.. E2E_OUT=run1 npx playwright test
APP_DIR=$PWD/../../app REPO_DIR=$PWD/../../.. E2E_OUT=run2 npx playwright test   # stability: 2nd run in a row
node gif.mjs run2 ../../evidence/gif
```

Env: `BASE_URL` (default `http://127.0.0.1:3430`) · `NGINX_URL` (default `http://127.0.0.1:8080`) · `APP_DIR` (hw/app of the checkout: compose project + `logs/nginx_access.log`) · `REPO_DIR` (repo root, for `hw/results/`) · `TEST_KEY` · `E2E_OUT`.

- `TC-BUG-1` is skipped unless `RUN_BUGHUNT=1` (phase D5): flips `BUG_MODE=1` in `$APP_DIR/.env`, `docker compose up -d web`, searches the 5 pages for "BUG", reruns `--grep "TC-(R[1-4]|PRI|MOCK|G[3-6])-"` into `hw/test/evidence/bughunt/`, then **always** restores `BUG_MODE=0` and reruns the subset (must be 0 failures).
- `TC-TRAIN-1` / `TC-SERVE-1` are skipped while `hw/results/train/*` / `hw/results/serving/*` · `hw/results/quality/*predictions.jsonl` do not exist (phases M/C).
