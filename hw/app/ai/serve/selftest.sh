#!/usr/bin/env bash
# CPU end-to-end check of main.py + cluster.sh (no GPU, no dataset · ~2 min)
#   1) train.py smoke -> tiny best.pt + train-config.json + in-process val_predictions.jsonl (reference)
#   2) cluster.sh start c3 (PORTS_PER_GPU=2) -> main.py workers behind NGINX on 127.0.0.1:8080
#   3) train.py eval-val --url via NGINX -> boxes/answer must equal the in-process reference exactly (conf within 0.01)
#   4) 24 concurrent requests -> all 200 across both GPU groups · wrong key 401 · non-image 400
#   5) kill-gpu 1 -> still 200, only 81xx upstreams
# needs: nginx, pip install ultralytics==8.3.253 fastapi uvicorn python-multipart requests, port 8080 free
#   (port taken? run inside a fresh netns: unshare -n bash -c "ip link set lo up; ./selftest.sh")
set -Eeuo pipefail

T="$(mktemp -d)"
AI="$T/hw/app/ai"
mkdir -p "$T/hw/app" "$T/smoke/work"
cp -r "$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)" "$AI"
[[ -z "${YOLO_BASE:-}" ]] || cp "$YOLO_BASE" "$T/smoke/work/"   # offline: path to a cached yolo11s.pt
trap 'bash "$AI/serve/cluster.sh" stop >/dev/null 2>&1 || true; rm -rf "$T"' EXIT
python3 "$AI/train/train.py" smoke --smoke-dir "$T/smoke" --allow-version-mismatch 2>&1 | tail -3
RES="$T/smoke/results/train"
export AI_API_KEY=test-key-123 MODEL_PATH="$RES/weights/best.pt" TRAIN_CONFIG="$RES/train-config.json"
export PORTS_PER_GPU=2 SERVE_RUN_DIR="$T/run" SERVE_LOG_DIR="$T/serving" MAX_BATCH=8 MAX_WAIT_MS=20
bash "$AI/serve/cluster.sh" start c3

echo "== step 3: eval-val through NGINX vs in-process"
cp -r "$RES" "$T/http-res"
python3 "$AI/train/train.py" eval-val --results "$T/http-res" --work "$T/smoke/work" --url http://127.0.0.1:8080 \
  --model trained --tag hw-21a-smoket --nonce smoketest000 --device cpu --expect-train 16 --expect-val 8 --min-free-gb 1 --phase-file "$T/PHASE" 2>&1 | tail -2
python3 - "$RES/val_predictions.jsonl" "$T/http-res/val_predictions.jsonl" <<'PY'
import json, sys
ref = {r["id"]: r for r in map(json.loads, open(sys.argv[1])) if r["model"] == "trained"}
got = [json.loads(l) for l in open(sys.argv[2])]
got = [r for r in got if r.get("model") == "trained"]
assert len(got) == len(ref) and len(ref) > 0, (len(got), len(ref))
# conf drifts in the 4th decimal between decode paths (seen on the rented GPU box: 0.2508 vs 0.2499) · boxes and answer stay exact
strip = lambda bs: [(b["cls"], b["xyxy"]) for b in bs]
bad = [r["id"] for r in got if strip(r["raw"]["boxes"]) != strip(ref[r["id"]]["raw"]["boxes"]) or r["answer"] != ref[r["id"]]["answer"]
       or any(abs(a["conf"] - b["conf"]) > 0.01 for a, b in zip(r["raw"]["boxes"], ref[r["id"]]["raw"]["boxes"]))]
errs = [r["id"] for r in got if r.get("error")]
ups = sorted({(r.get("x_upstream") or "")[:14] for r in got})
print(f"compared {len(got)} images · box/answer mismatches {len(bad)} {bad[:3]} · errors {errs} · upstreams {ups}")
assert not bad and not errs
PY

echo "== step 4: concurrency + auth"
python3 - "$T/smoke/work/synthetic-dataset/valid/images" <<'PY'
import sys, glob, requests
from concurrent.futures import ThreadPoolExecutor
imgs = sorted(glob.glob(sys.argv[1] + "/*.jpg"))
def post(p, key="test-key-123"):
    with open(p, "rb") as f:
        return requests.post("http://127.0.0.1:8080/v1/detect", headers={"Authorization": f"Bearer {key}"},
                             files={"file": (p.split("/")[-1], f, "image/jpeg")}, timeout=60)
with ThreadPoolExecutor(24) as ex:
    rs = list(ex.map(post, (imgs * 3)[:24]))
codes = sorted({r.status_code for r in rs}); ups = sorted({r.headers.get("X-Upstream", "")[:14] for r in rs})
print("codes", codes, "upstreams", ups, "model", rs[0].json()["model"])
assert codes == [200] and any(u.startswith("127.0.0.1:81") for u in ups) and any(u.startswith("127.0.0.1:82") for u in ups)
r = post(imgs[0], key="wrong"); print("wrong key ->", r.status_code); assert r.status_code == 401
r = requests.post("http://127.0.0.1:8080/v1/detect", headers={"Authorization": "Bearer test-key-123"},
                  files={"file": ("x.jpg", b"not an image", "image/jpeg")}); print("bad image ->", r.status_code); assert r.status_code == 400
PY

echo "== step 5: kill-gpu 1"
bash "$AI/serve/cluster.sh" kill-gpu 1
python3 - "$T/smoke/work/synthetic-dataset/valid/images" <<'PY'
import sys, glob, requests
imgs = sorted(glob.glob(sys.argv[1] + "/*.jpg"))
rs = [requests.post("http://127.0.0.1:8080/v1/detect", headers={"Authorization": "Bearer test-key-123"},
                    files={"file": ("a.jpg", open(p, "rb"), "image/jpeg")}, timeout=60) for p in imgs * 2]
codes = sorted({r.status_code for r in rs}); last = [r.headers.get("X-Upstream", "") for r in rs[-4:]]
print("after kill codes", codes, "last upstreams", last)
assert codes == [200] and all(u.endswith(("8101", "8102")) for u in last)
PY
echo "ALL SERVE TESTS PASS"
