#!/usr/bin/env python3
"""SiteGate · B11 · วัดชุดลับ (eval) · Loadgen c1/c2/c3 · Failover · Live Training Dashboard

ไฟล์เดียว ใช้ Python stdlib ล้วน (ยกเว้น `dashboard --capture` ที่ใช้ Playwright for Python)
ทุกคำสั่งยิงผ่าน NGINX ที่ http://127.0.0.1:8080 เท่านั้น (ห้ามเรียก upstream 81xx/82xx ตรง)

ลำดับใช้งานบนเครื่องที่เช่า (ค่า env: NONCE · AI_API_KEY · TAG=hw-21a-49ym0p)

  # ช่วง eval (กติกา T0: ล็อก NGINX เริ่มตอน eval ได้) · เปิดแบบที่ 3 ก่อน แล้วสลับโมเดลระหว่าง 2 รอบ
  MODEL_PATH=~/hw/results/train/weights/baseline.pt SERVE_LOG_DIR=~/hw/results/serving ai/serve/cluster.sh start c3
  python3 loadgen.py eval --model baseline --hidden-dir ~/hidden_eval --set-phase
  MODEL_PATH=~/hw/results/train/weights/best.pt     SERVE_LOG_DIR=~/hw/results/serving ai/serve/cluster.sh start c3
  python3 loadgen.py eval --model trained  --hidden-dir ~/hidden_eval

  # ช่วง load · c1 → c2 → c3 (--cluster = เรียก cluster.sh start <cfg> ให้ + คัดลอก nginx conf แบบลบ key)
  python3 loadgen.py load --config c1 --hidden-dir ~/hidden_eval --cluster --set-phase
  python3 loadgen.py load --config c2 --hidden-dir ~/hidden_eval --cluster
  python3 loadgen.py load --config c3 --hidden-dir ~/hidden_eval --cluster

  # ช่วง failover · 90 วินาที · หยุดกลุ่ม GPU 1 (82xx) ที่วินาทีที่ 30 · N_f จาก summary.json
  python3 loadgen.py failover --hidden-dir ~/hidden_eval --set-phase
  python3 loadgen.py summary --check            # คำนวณซ้ำตามนิยาม hw_checker (K10) เทียบ summary.json

  # Live Training Dashboard (ขั้นที่ 4)
  python3 loadgen.py dashboard-agent                       # บนเครื่องที่เช่า (127.0.0.1:8765)
  ssh -N -L 18765:127.0.0.1:8765 -p <port> root@<host> &   # บนเครื่องเรา
  python3 loadgen.py dashboard --capture --storage-state ~/vast-state.json \
        --ssh-target root@<host> --ssh-port <port>         # เปิด http://127.0.0.1:8766 + จับภาพทุก 20 วินาที

  # ปิดงาน
  python3 loadgen.py video                       # train.mp4 / eval.mp4 จาก frames (1 fps)
  python3 loadgen.py finalize                    # gzip ล็อก/ไฟล์ผลที่ใหญ่เกิน 50 MB (หลังหยุด NGINX)
  python3 loadgen.py stop-recorder               # kill <pid> (SIGTERM ไม่ใช้ -9) แล้วรอ "exit on signal ... final_push=ok"

  python3 loadgen.py selftest                    # ทดสอบตัวเองกับ server จำลอง (ไม่ต้องมี GPU/NGINX)
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import gzip
import hashlib
import http.client
import http.server
import json
import math
import os
import random
import re
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse
import urllib.request
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

# ---------------------------------------------------------------- ค่าตายตัวของโจทย์ (แทร็ก A · ข้อ 7)
DEFAULT_TAG = "hw-21a-49ym0p"
DEFAULT_URL = "http://127.0.0.1:8080"
DETECT_PATH = "/v1/detect"
SLO_P95_MS = 500                       # p95 latency_ms ≤ 500
SLO_ERR_PCT = 1.0                      # error rate < 1%
LEVELS_A = [1, 2, 4, 8, 16, 32, 48, 64, 96, 128, 192, 256]
WARMUP_S = 10
MEASURE_S = 60
TIMEOUT_S = 60
EVAL_CONCURRENCY = 4
FAILOVER_S = 90
FAILOVER_STOP_S = 30
FAILOVER_STOP_TOL_S = 2.0              # หยุดได้ในช่วง 30 ± 2 วินาที
FAILOVER_BUCKETS = (0, 30, 40, 90)
GPU0_PORTS = range(8101, 8105)
GPU1_PORTS = range(8201, 8205)
ANSWER_CLASSES = {"P": "Person", "NH": "NO-Hardhat", "NM": "NO-Mask", "NV": "NO-Safety Vest"}
GZIP_LIMIT = 50 * 1024 * 1024          # ล็อกใหญ่เกิน 50 MB → gzip
FRAME_INTERVAL_S = 20
FRAME_MAX_BYTES = 150 * 1024
VIDEO_MAX_BYTES = 10 * 1024 * 1024
HOME = Path.home()
SCRIPT_DIR = Path(__file__).resolve().parent
APP_DIR = SCRIPT_DIR.parent.parent
CLUSTER_SH = APP_DIR / "ai" / "serve" / "cluster.sh"
RAW_FIELDS = ["tag", "config", "n", "run", "user", "item_id", "level_start", "request_id", "x_upstream",
              "t_start", "t_first", "t_end", "status", "error"]


# ---------------------------------------------------------------- ตัวช่วยทั่วไป
def iso(ts: float) -> str:
    """epoch วินาที → 2026-12-20T08:15:30.123Z (ตัดเหลือมิลลิวินาที)"""
    return dt.datetime.fromtimestamp(ts, dt.timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def iso_ms(s: str) -> int:
    """ISO UTC → epoch มิลลิวินาที (จำนวนเต็ม · ใช้คำนวณทุกค่าให้ตรงกับไฟล์)"""
    d = dt.datetime.fromisoformat(s.replace("Z", "+00:00"))
    if d.tzinfo is None:
        d = d.replace(tzinfo=dt.timezone.utc)
    return int(round(d.timestamp() * 1000))


def log(msg: str) -> None:
    print(f"[loadgen {iso(time.time())}] {msg}", flush=True)


def die(msg: str, code: int = 2) -> None:
    print(f"[loadgen] ERROR: {msg}", file=sys.stderr, flush=True)
    sys.exit(code)


def sha256_bytes(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def write_json(p: Path, obj) -> None:
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_name(p.name + ".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(p)


def open_text(p: Path):
    """อ่านไฟล์ทั้งแบบธรรมดาและ .gz (หลัง finalize)"""
    if p.exists():
        return open(p, encoding="utf-8")
    gz = p.with_name(p.name + ".gz")
    if gz.exists():
        return gzip.open(gz, "rt", encoding="utf-8")
    return None


def read_jsonl(p: Path) -> list[dict]:
    f = open_text(p)
    if f is None:
        return []
    with f:
        return [json.loads(l) for l in f if l.strip()]


def percentile(xs: list, q: float):
    """nearest-rank: เรียงน้อยไปมาก แล้ว xs[ceil(q × len) − 1]"""
    if not xs:
        return None
    s = sorted(xs)
    return s[max(0, math.ceil(q * len(s)) - 1)]


def make_order(ids: list[str], nonce: str) -> list[str]:
    return sorted(ids, key=lambda i: hashlib.sha256(f"{nonce}:{i}".encode()).hexdigest())


def resolve_identity(args) -> tuple[str, str]:
    tag = getattr(args, "tag", None) or os.environ.get("TAG") or os.environ.get("STUDENT_TAG") or DEFAULT_TAG
    nonce = getattr(args, "nonce", None) or os.environ.get("NONCE", "")
    if not re.fullmatch(r"[a-z0-9]{12}", nonce or ""):
        die("ต้องตั้ง NONCE (env หรือ --nonce) 12 ตัว a–z/0–9 · ORDER คิดจาก nonce ของข้อนี้")
    if not tag.endswith("-" + nonce[:6]):
        die(f"tag {tag!r} ไม่ลงท้ายด้วย nonce[:6] ({nonce[:6]}) · ตรวจ TAG/NONCE")
    return tag, nonce


def check_phase(phase_file: str | None, expected: str, set_phase: bool) -> None:
    if not phase_file:
        return
    p = Path(phase_file).expanduser()
    if set_phase:
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(expected + "\n")
        log(f"PHASE → {expected}")
        return
    cur = p.read_text().strip() if p.exists() else None
    if cur != expected:
        log(f"WARN ~/hw/PHASE = {cur!r} แต่คำสั่งนี้ต้องรันในช่วง {expected!r} (echo {expected} > {p} หรือ --set-phase)")


def upstream_port(x_upstream: str | None) -> int | None:
    """X-Upstream อาจเป็น '127.0.0.1:8101, 127.0.0.1:8201' → ตัวสุดท้ายคือผู้ตอบ"""
    if not x_upstream:
        return None
    last = x_upstream.replace(" : ", ",").split(",")[-1].strip()
    m = re.search(r":(\d+)$", last)
    return int(m.group(1)) if m else None


def gpu_group(x_upstream: str | None) -> str | None:
    p = upstream_port(x_upstream)
    if p is None:
        return None
    if p in GPU0_PORTS or p == 8001:
        return "gpu0"
    if p in GPU1_PORTS or p == 8002:
        return "gpu1"
    return "other"


def check_target_url(url: str, allow_any: bool = False) -> None:
    u = urllib.parse.urlsplit(url)
    if allow_any:
        return
    if u.hostname not in ("127.0.0.1", "localhost") or (u.port or 80) != 8080:
        die(f"--url ต้องเป็น NGINX บนเครื่องที่เช่า http://127.0.0.1:8080 (ได้ {url}) · ห้ามส่งชุดลับออกนอกเครื่อง "
            f"และห้ามเรียก upstream 81xx/82xx ตรง (ใช้ --allow-any-url เฉพาะทดสอบโหมดจำลอง)")


# ---------------------------------------------------------------- ชุดวัดผลลับ
class HiddenSet:
    """manifest.csv (id, sha256) + ไฟล์ภาพใน hidden_eval/ (ชื่อไฟล์ = id) → body multipart ที่เตรียมไว้ใน RAM"""

    def __init__(self, hidden_dir: Path, manifest: Path | None, nonce: str, verify_sha: bool = True):
        hidden_dir = hidden_dir.expanduser().resolve()
        manifest = (manifest or hidden_dir / "manifest.csv").expanduser().resolve()
        if not manifest.exists():
            die(f"ไม่พบ {manifest}")
        with open(manifest, newline="", encoding="utf-8") as f:
            rows = list(csv.DictReader(f))
        if not rows or "id" not in rows[0]:
            die(f"{manifest} ต้องมีคอลัมน์ id,sha256")
        self.ids = [r["id"].strip() for r in rows]
        if len(set(self.ids)) != len(self.ids):
            die("manifest.csv มี id ซ้ำ")
        sha = {r["id"].strip(): (r.get("sha256") or "").strip().lower() for r in rows}
        files = {p.stem: p for p in hidden_dir.iterdir() if p.is_file() and p.suffix.lower() in (".jpg", ".jpeg", ".png")}
        self.order = make_order(self.ids, nonce)
        self.boundary = "----sitegate" + uuid.uuid4().hex
        self.bodies: dict[str, bytes] = {}
        bad = []
        for i in self.ids:
            p = files.get(i)
            if p is None:
                die(f"ไม่พบภาพของ id={i} ใน {hidden_dir}")
            data = p.read_bytes()
            if verify_sha and sha.get(i) and sha256_bytes(data) != sha[i]:
                bad.append(i)
            ctype = "image/png" if p.suffix.lower() == ".png" else "image/jpeg"
            self.bodies[i] = self._multipart(p.name, data, ctype)
        if bad:
            die(f"sha256 ไม่ตรง manifest {len(bad)} ไฟล์ เช่น {bad[:3]}")
        self.content_type = f"multipart/form-data; boundary={self.boundary}"
        log(f"hidden_eval: {len(self.ids)} รายการ · ORDER[0:3]={self.order[:3]}")

    def _multipart(self, filename: str, data: bytes, ctype: str) -> bytes:
        b = self.boundary
        head = (f"--{b}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\n"
                f"Content-Type: {ctype}\r\n\r\n").encode()
        return head + data + f"\r\n--{b}--\r\n".encode()

    def item_for(self, u: int, j: int) -> str:
        """ผู้ใช้ u คำขอ j → ORDER[(u + j) % len(ORDER)]"""
        return self.order[(u + j) % len(self.order)]


# ---------------------------------------------------------------- HTTP client (1 คำขอ = 1 connection ใหม่ · ไม่ลองซ้ำ)
class Target:
    def __init__(self, url: str, api_key: str, timeout: float = TIMEOUT_S):
        u = urllib.parse.urlsplit(url)
        self.host, self.port = u.hostname or "127.0.0.1", u.port or 80
        self.path = (u.path.rstrip("/") or "") + DETECT_PATH
        self.timeout = timeout
        self.headers_base = {"Authorization": f"Bearer {api_key}", "X-API-Key": api_key, "Connection": "close"}

    def post(self, body: bytes, content_type: str, want_body: bool = True, on_start=None) -> dict:
        """คืน dict: t_start t_first t_end (epoch float) · status · request_id · x_upstream · error · body"""
        r = {"status": 0, "request_id": None, "x_upstream": None, "t_first": None, "t_end": None,
             "error": None, "body": None}
        conn = http.client.HTTPConnection(self.host, self.port, timeout=self.timeout)
        hdr = dict(self.headers_base, **{"Content-Type": content_type, "Content-Length": str(len(body))})
        r["t_start"] = time.time()
        if on_start:
            on_start(r["t_start"])
        try:
            conn.request("POST", self.path, body=body, headers=hdr)
            resp = conn.getresponse()
            r["status"] = resp.status
            r["request_id"] = resp.getheader("X-Request-Id")
            r["x_upstream"] = resp.getheader("X-Upstream")
            first = resp.read1(65536)                 # chunk แรกที่มีข้อความคำตอบ
            if first:
                r["t_first"] = time.time()
            rest = resp.read()
            r["t_end"] = time.time()
            if want_body:
                r["body"] = first + rest
            if resp.status != 200:
                r["error"] = f"HTTP {resp.status}"
        except (socket.timeout, TimeoutError):
            r["t_end"] = time.time()
            r["status"], r["error"] = 0, f"timeout {self.timeout:.0f}s"
        except (OSError, http.client.HTTPException) as e:
            r["t_end"] = time.time()
            r["status"], r["error"] = 0, f"connect: {type(e).__name__}: {e}"[:300]
        finally:
            conn.close()
        if r["error"] is None and r["t_end"] - r["t_start"] > self.timeout:
            r["status"], r["error"] = 0, f"timeout >{self.timeout:.0f}s"
        return r


class JsonlWriter:
    """เขียนต่อท้ายทีละบรรทัด + flush (recorder เห็นไฟล์ขณะรัน)"""

    def __init__(self, p: Path, mode: str = "a"):
        p.parent.mkdir(parents=True, exist_ok=True)
        if p.with_name(p.name + ".gz").exists():
            die(f"{p}.gz มีอยู่แล้ว (finalize แล้ว) · ห้ามเขียนต่อ")
        self.f = open(p, mode, encoding="utf-8")
        self.lock = threading.Lock()

    def write(self, obj: dict) -> None:
        line = json.dumps(obj, ensure_ascii=False) + "\n"
        with self.lock:
            self.f.write(line)
            self.f.flush()

    def close(self) -> None:
        self.f.close()


# ---------------------------------------------------------------- C2 · eval ชุดวัดผลลับ
def load_train_config(p: Path) -> tuple[float, int]:
    if not p.exists():
        die(f"ไม่พบ {p} (ผลของ train.py · ต้องมี conf_threshold และ image_size)")
    cfg = json.loads(p.read_text())
    thr, imgsz = cfg.get("conf_threshold"), cfg.get("image_size")
    if thr is None or imgsz is None:
        die(f"{p} ยังไม่มี conf_threshold/image_size")
    return float(thr), int(imgsz)


def answer_from_raw(boxes: list[dict], thr: float) -> dict:
    return {k: sum(1 for b in boxes if b.get("cls") == v and float(b.get("conf", 0)) >= thr)
            for k, v in ANSWER_CLASSES.items()}


def parse_raw(body: bytes, thr: float, imgsz: int) -> tuple[dict | None, dict | None, str | None]:
    """คืน (raw, answer, error) · answer นับใหม่จาก raw ด้วย conf_threshold ของ train-config.json"""
    try:
        obj = json.loads(body)
        raw = obj["raw"]
        boxes = raw["boxes"]
        if not isinstance(boxes, list):
            raise ValueError("raw.boxes ไม่ใช่ list")
        for b in boxes:
            if not (isinstance(b.get("cls"), str) and isinstance(b.get("conf"), (int, float))
                    and isinstance(b.get("xyxy"), list) and len(b["xyxy"]) == 4):
                raise ValueError("box ผิด schema")
    except Exception as e:  # noqa: BLE001
        return None, None, f"parse: {type(e).__name__}: {e}"[:300]
    if raw.get("conf_threshold") is None or abs(float(raw["conf_threshold"]) - thr) > 1e-9:
        return raw, None, f"server conf_threshold {raw.get('conf_threshold')} ≠ train-config {thr}"
    if raw.get("imgsz") is not None and int(raw["imgsz"]) != imgsz:
        return raw, None, f"server imgsz {raw.get('imgsz')} ≠ train-config {imgsz}"
    ans = answer_from_raw(boxes, thr)
    srv = obj.get("answer")
    if isinstance(srv, dict) and {k: srv.get(k) for k in ANSWER_CLASSES} != ans:
        log(f"WARN answer ของ server {srv} ≠ ที่นับจาก raw {ans} (ใช้ค่าที่นับจาก raw)")
    return raw, ans, None


def run_eval(hs: HiddenSet, target: Target, out: Path, tag: str, model: str, thr: float, imgsz: int,
             concurrency: int = EVAL_CONCURRENCY) -> list[dict]:
    """ส่งทุกรายการตาม ORDER · พร้อมกัน 4 คำขอ · 1 คำขอต่อ 1 รายการ · ไม่ส่งซ้ำ · เขียนทีละบรรทัด"""
    w = JsonlWriter(out, "w")
    rows: list[dict] = []
    lock = threading.Lock()
    models_seen: dict[str, int] = {}

    def one(iid: str) -> None:
        r = target.post(hs.bodies[iid], hs.content_type)
        row = {"tag": tag, "id": iid, "model": model, "request_id": r["request_id"], "x_upstream": r["x_upstream"],
               "t_send": iso(r["t_start"]), "t_recv": iso(r["t_end"]), "status": r["status"],
               "raw": {}, "answer": None, "error": r["error"]}
        if r["error"] is None:
            raw, ans, err = parse_raw(r["body"], thr, imgsz)
            row["raw"] = raw if raw is not None else {}
            row["answer"], row["error"] = ans, err
            try:
                m = json.loads(r["body"]).get("model")
                if m is not None:
                    with lock:
                        models_seen[str(m)] = models_seen.get(str(m), 0) + 1
            except Exception:  # noqa: BLE001
                pass
        w.write(row)
        with lock:
            rows.append(row)
            if len(rows) % 20 == 0 or len(rows) == len(hs.order):
                errs = sum(1 for x in rows if x["error"])
                log(f"{model}: {len(rows)}/{len(hs.order)} · error {errs}")

    t0 = time.time()
    try:
        with ThreadPoolExecutor(concurrency) as ex:      # ThreadPoolExecutor หยิบงานตามลำดับที่ส่งเข้า = ORDER
            list(ex.map(one, hs.order))
    finally:
        w.close()
    errs = [x for x in rows if x["error"]]
    groups: dict[str, int] = {}
    ups: dict[str, int] = {}
    for x in rows:
        g = gpu_group(x["x_upstream"]) or "none"
        groups[g] = groups.get(g, 0) + 1
        ups[str(x["x_upstream"])] = ups.get(str(x["x_upstream"]), 0) + 1
    log(f"{model}: เขียน {out} {len(rows)} บรรทัด ใน {time.time() - t0:.1f}s · error {len(errs)} · upstream {ups}")
    if models_seen:
        log(f"{model}: ช่อง model ที่ server ตอบ {models_seen} · ตรวจว่าโหลด weights ถูกตัว")
    for g in ("gpu0", "gpu1"):
        share = groups.get(g, 0) / max(1, len(rows)) * 100
        if share < 20:
            log(f"WARN K8: กลุ่ม {g} ได้ {share:.1f}% ของคำขอ (< 20%) · ใช้แบบที่ 3 (c3) หลัง NGINX least_conn")
    if errs:
        log(f"WARN มี error {len(errs)} รายการ (บันทึกไว้ ไม่ตัดทิ้ง ไม่ส่งซ้ำ) เช่น {errs[0]['id']}: {errs[0]['error']}")
    return rows


def cmd_eval(args) -> None:
    tag, nonce = resolve_identity(args)
    check_target_url(args.url, args.allow_any_url)
    key = os.environ.get("AI_API_KEY", "")
    if not key:
        die("ตั้ง AI_API_KEY ก่อน")
    res = Path(args.results).expanduser()
    check_phase(args.phase_file, "eval", args.set_phase)
    thr, imgsz = load_train_config(Path(args.train_config).expanduser() if args.train_config
                                   else res / "train" / "train-config.json")
    out = res / "quality" / ("baseline_predictions.jsonl" if args.model == "baseline" else "predictions.jsonl")
    if (out.exists() and out.stat().st_size) and not args.force:
        die(f"{out} มีอยู่แล้ว · การวัดต้องไม่ส่งซ้ำ ใช้ --force เมื่อต้องการวัดใหม่ทั้งรอบจริง ๆ")
    hs = HiddenSet(Path(args.hidden_dir), Path(args.manifest) if args.manifest else None, nonce)
    log(f"eval model={args.model} conf_threshold={thr} imgsz={imgsz} → {out}")
    run_eval(hs, Target(args.url, key), out, tag, args.model, thr, imgsz)


# ---------------------------------------------------------------- C3 · loadgen closed-loop
def raw_row(tag, cfg, n, run, u, iid, level_start, r) -> dict:
    return {"tag": tag, "config": cfg, "n": n, "run": run, "user": u, "item_id": iid,
            "level_start": iso(level_start), "request_id": r["request_id"], "x_upstream": r["x_upstream"],
            "t_start": iso(r["t_start"]), "t_first": iso(r["t_first"]) if r["t_first"] else None,
            "t_end": iso(r["t_end"]) if r["t_end"] else None, "status": r["status"], "error": r["error"]}


class InFlight:
    """ติดตามคำขอที่ค้างอยู่ระหว่างทาง (ใช้เลือกจังหวะหยุด GPU 1 ใน failover)"""

    def __init__(self):
        self.lock = threading.Lock()
        self.cur: dict[int, float] = {}

    def start(self, u: int, t: float) -> None:
        with self.lock:
            self.cur[u] = t

    def end(self, u: int) -> None:
        with self.lock:
            self.cur.pop(u, None)

    def snapshot(self) -> list[float]:
        with self.lock:
            return list(self.cur.values())


def run_closed_loop(hs: HiddenSet, target: Target, w: JsonlWriter, tag: str, cfg: str, n: int, run: int,
                    duration_s: float, inflight: InFlight | None = None, level_start: float | None = None) -> list[dict]:
    """ผู้ใช้ n คน · ส่ง → รอคำตอบ → ส่งรายการถัดไปทันที (think time 0) · หยุดเริ่มคำขอใหม่เมื่อครบ duration"""
    level_start = level_start or time.time()
    stop_at = level_start + duration_s
    rows: list[dict] = []
    lock = threading.Lock()

    def user(u: int) -> None:
        j = 0
        while time.time() < stop_at:
            iid = hs.item_for(u, j)
            r = target.post(hs.bodies[iid], hs.content_type, want_body=False,
                            on_start=(lambda t: inflight.start(u, t)) if inflight else None)
            if inflight:
                inflight.end(u)
            row = raw_row(tag, cfg, n, run, u, iid, level_start, r)
            w.write(row)
            with lock:
                rows.append(row)
            j += 1

    th = [threading.Thread(target=user, args=(u,), daemon=True, name=f"user{u}") for u in range(n)]
    for t in th:
        t.start()
    for t in th:
        t.join()
    return rows


def is_error(r: dict) -> bool:
    return r.get("status") != 200 or r.get("error") is not None


def level_stats(rows: list[dict], warmup_s: float = WARMUP_S, measure_s: float = MEASURE_S,
                slo_ms: float = SLO_P95_MS) -> dict:
    """นิยาม hw_checker: นับคำขอที่ t_start ∈ [เริ่มขั้น+10, เริ่มขั้น+70) · p95 nearest-rank บนคำขอสำเร็จ"""
    if not rows:
        return {"requests": 0, "errors": 0, "error_rate_pct": 100.0, "throughput_rps": 0.0, "p95_ms": None, "pass": False}
    ls = iso_ms(rows[0]["level_start"])
    lo, hi = ls + int(warmup_s * 1000), ls + int((warmup_s + measure_s) * 1000)
    counted = [r for r in rows if lo <= iso_ms(r["t_start"]) < hi]
    ok = [r for r in counted if not is_error(r)]
    errs = len(counted) - len(ok)
    lat = [iso_ms(r["t_end"]) - iso_ms(r["t_start"]) for r in ok]
    p95 = percentile(lat, 0.95)
    rate = errs / len(counted) * 100 if counted else 100.0
    return {"requests": len(counted), "errors": errs, "error_rate_pct": round(rate, 4),
            "throughput_rps": round(len(ok) / measure_s, 4), "p95_ms": p95,
            "pass": bool(counted) and p95 is not None and p95 <= slo_ms and rate < SLO_ERR_PCT}


def group_levels(rows: list[dict], cfg: str) -> dict[tuple[int, int], list[dict]]:
    g: dict[tuple[int, int], list[dict]] = {}
    for r in rows:
        if r.get("config") == cfg:
            g.setdefault((int(r["n"]), int(r["run"])), []).append(r)
    return g


def config_summary(rows: list[dict], cfg: str, **kw) -> dict:
    g = group_levels(rows, cfg)
    levels = []
    cap = 0
    for (n, run) in sorted(g):
        s = level_stats(g[(n, run)], **kw)
        levels.append({"n": n, "run": run, "requests": s["requests"], "error_rate_pct": s["error_rate_pct"],
                       "throughput_rps": s["throughput_rps"], "pass": s["pass"], "p95_ms": s["p95_ms"]})
        if run == 1 and s["pass"]:                  # hw_checker ใช้รอบแรก
            cap = max(cap, n)
    return {"capacity": cap, "levels": levels}


def failover_summary(rows: list[dict], timeline: dict | None, buckets=FAILOVER_BUCKETS) -> dict | None:
    fo = [r for r in rows if r.get("config") == "failover"]
    if not fo:
        return None
    if timeline and timeline.get("t0_utc"):
        t0 = iso_ms(timeline["t0_utc"])
        fo = [r for r in fo if iso_ms(r["level_start"]) == t0] or fo
    else:
        t0 = min(iso_ms(r["level_start"]) for r in fo)
        fo = [r for r in fo if iso_ms(r["level_start"]) == t0]
    # README การวัด Serving: เริ่มก่อนวินาทีที่ 30 แต่ยังไม่จบตอนหยุด upstream → นับเป็นช่วง [30, 40)
    stop = iso_ms(timeline["stop_utc"]) if timeline and timeline.get("stop_utc") else None
    b = [0, 0, 0]
    for r in fo:
        if not is_error(r):
            continue
        sec = (iso_ms(r["t_start"]) - t0) / 1000
        if stop is not None and sec < buckets[1] and (not r.get("t_end") or iso_ms(r["t_end"]) > stop):
            sec = buckets[1]
        for i in range(3):
            if buckets[i] <= sec < buckets[i + 1]:
                b[i] += 1
    return {"n_users": int(fo[0]["n"]), "errors_0_30": b[0], "errors_30_40": b[1], "errors_40_90": b[2],
            "pass": b[2] == 0, "requests": len(fo)}


def build_summary(serving: Path, tag: str, **kw) -> dict:
    buckets = kw.pop("buckets", FAILOVER_BUCKETS)
    rows = read_jsonl(serving / "loadgen_raw.jsonl")
    tl_path = serving / "failover_timeline.json"
    timeline = json.loads(tl_path.read_text()) if tl_path.exists() else None
    out = {"tag": tag, "track": "A", "slo": {"p95_ms": kw.get("slo_ms", SLO_P95_MS), "error_rate_pct_lt": SLO_ERR_PCT},
           "definitions": "t_start ∈ [level_start+10s, level_start+70s) · p95 nearest-rank of latency_ms=t_end−t_start "
                          "on successful requests · throughput = successes/60 · capacity = max N passing (run 1)"}
    for cfg in ("c1", "c2", "c3"):
        if any(r.get("config") == cfg for r in rows):
            out[cfg] = config_summary(rows, cfg, **kw)
    fo = failover_summary(rows, timeline, buckets)
    if fo:
        out["failover"] = fo
    return out


def print_summary(s: dict) -> None:
    for cfg in ("c1", "c2", "c3"):
        if cfg not in s:
            continue
        log(f"{cfg}: capacity = {s[cfg]['capacity']}")
        for lv in s[cfg]["levels"]:
            log(f"   N={lv['n']:>3} run={lv['run']} req={lv['requests']:>6} p95={lv['p95_ms']} ms "
                f"err={lv['error_rate_pct']:.3f}% thr={lv['throughput_rps']:.2f} rps {'PASS' if lv['pass'] else 'fail'}")
    if "failover" in s:
        log(f"failover: {s['failover']}")


def redact_conf(src: Path, dst: Path) -> None:
    txt = src.read_text()
    txt = re.sub(r'(Bearer\s+)[^"\s;]+', r"\1__AI_API_KEY__", txt)
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(txt)


def wait_ports(ports: list[int], timeout: float = 600) -> None:
    """รอให้ upstream ทุกพอร์ตเปิดรับ connection (โหลดโมเดลเสร็จ) · ไม่ส่งรายการของชุดลับ"""
    deadline = time.time() + timeout
    pending = set(ports)
    while pending and time.time() < deadline:
        for p in sorted(pending):
            try:
                with socket.create_connection(("127.0.0.1", p), timeout=1):
                    pass
                try:
                    with urllib.request.urlopen(f"http://127.0.0.1:{p}/health", timeout=3) as r:
                        if r.status < 500:
                            pending.discard(p)
                except urllib.error.HTTPError as e:
                    if e.code < 500:
                        pending.discard(p)
            except OSError:
                pass
        if pending:
            time.sleep(1)
    if pending:
        die(f"upstream ยังไม่พร้อม: {sorted(pending)}")
    log(f"upstream พร้อม: {ports}")


def start_cluster(cfg: str, serving: Path) -> None:
    if not CLUSTER_SH.exists():
        die(f"ไม่พบ {CLUSTER_SH}")
    env = dict(os.environ)
    env.setdefault("SERVE_LOG_DIR", str(serving))
    log(f"cluster.sh start {cfg} (SERVE_LOG_DIR={env['SERVE_LOG_DIR']})")
    subprocess.run(["bash", str(CLUSTER_SH), "start", cfg], check=True, env=env)
    ppg = int(env.get("PORTS_PER_GPU", "4"))
    ports = [8101] if cfg in ("c1", "c2") else [8101 + i for i in range(ppg)] + [8201 + i for i in range(ppg)]
    wait_ports(ports)
    conf_dir = Path(env.get("NGINX_CONFIG_DIR", str(Path(env.get("SERVE_RUN_DIR", str(CLUSTER_SH.parent / ".run"))) / "nginx")))
    src = conf_dir / f"nginx_{cfg}.conf"
    if src.exists():
        dst = serving / ("nginx.conf" if cfg == "c3" else f"nginx_{cfg}.conf")
        redact_conf(src, dst)
        log(f"คัดลอก {src.name} → {dst} (แทน API key ด้วย __AI_API_KEY__)")


def run_load(hs: HiddenSet, target: Target, raw_path: Path, tag: str, cfg: str, levels: list[int], resume: bool,
             warmup_s: float = WARMUP_S, measure_s: float = MEASURE_S, slo_ms: float = SLO_P95_MS,
             on_level=None) -> dict:
    existing = read_jsonl(raw_path)
    g = group_levels(existing, cfg)
    done_first = {n for (n, run) in g if run == 1}
    consec_fail = 0
    todo = list(levels)
    if resume and done_first:
        # สถานะกติกาหยุดจากรอบแรกของขั้นที่รันแล้ว (ตามลำดับขั้น)
        todo = []
        for n in levels:
            if n in done_first:
                s = level_stats(g[(n, 1)], warmup_s, measure_s, slo_ms)
                consec_fail = 0 if s["pass"] else consec_fail + 1
                if consec_fail >= 2:
                    log(f"{cfg}: ขั้นที่รันแล้วไม่ผ่าน SLO 2 ขั้นติดกัน (ถึง N={n}) · ไม่ต้องรันต่อ")
                    return {}
            else:
                todo.append(n)
        log(f"{cfg}: resume · รันแล้ว {sorted(done_first)} · เหลือ {todo}")
    elif done_first:
        log(f"WARN {cfg}: มีข้อมูลเดิมแล้ว ขั้นที่รันซ้ำจะได้ run ≥ 2 และ hw_checker ใช้รอบแรก")
    w = JsonlWriter(raw_path, "a")
    results = {}
    try:
        for n in todo:
            run = 1 + max([r for (nn, r) in g if nn == n], default=0)
            level_start = time.time()
            log(f"{cfg}: ขั้น N={n} run={run} · warm-up {warmup_s:.0f}s + วัด {measure_s:.0f}s")
            rows = run_closed_loop(hs, target, w, tag, cfg, n, run, warmup_s + measure_s, level_start=level_start)
            s = level_stats(rows, warmup_s, measure_s, slo_ms)
            results[n] = s
            log(f"{cfg}: N={n} req={s['requests']} p95={s['p95_ms']} ms err={s['error_rate_pct']:.3f}% "
                f"thr={s['throughput_rps']:.2f} rps → {'PASS' if s['pass'] else 'ไม่ผ่าน SLO'}")
            if on_level:
                on_level()
            if run == 1:
                consec_fail = 0 if s["pass"] else consec_fail + 1
            if consec_fail >= 2:
                log(f"{cfg}: ไม่ผ่าน SLO 2 ขั้นติดกัน → หยุดตามกติกา")
                break
    finally:
        w.close()
    return results


def cmd_load(args) -> None:
    tag, nonce = resolve_identity(args)
    check_target_url(args.url, args.allow_any_url)
    key = os.environ.get("AI_API_KEY", "")
    if not key:
        die("ตั้ง AI_API_KEY ก่อน")
    serving = Path(args.results).expanduser() / "serving"
    check_phase(args.phase_file, "load", args.set_phase)
    levels = [int(x) for x in args.levels.split(",")] if args.levels else LEVELS_A
    if levels != LEVELS_A[:len(levels)]:
        log(f"WARN ขั้น {levels} ไม่ตรงลำดับของแทร็ก A {LEVELS_A} (C3a ต้องรันจากขั้นแรกตามลำดับ)")
    if args.cluster:
        start_cluster(args.config, serving)
    hs = HiddenSet(Path(args.hidden_dir), Path(args.manifest) if args.manifest else None, nonce)
    raw = serving / "loadgen_raw.jsonl"

    def refresh():
        s = build_summary(serving, tag)
        old = json.loads((serving / "summary.json").read_text()) if (serving / "summary.json").exists() else {}
        old.update(s)
        write_json(serving / "summary.json", old)

    run_load(hs, Target(args.url, key), raw, tag, args.config, levels, args.resume, on_level=refresh)
    refresh()
    print_summary(build_summary(serving, tag))


def cmd_summary(args) -> None:
    tag = args.tag or os.environ.get("TAG") or os.environ.get("STUDENT_TAG") or DEFAULT_TAG
    serving = Path(args.results).expanduser() / "serving"
    s = build_summary(serving, tag)
    print_summary(s)
    p = serving / "summary.json"
    if args.check:
        if not p.exists():
            die(f"ไม่พบ {p}")
        old = json.loads(p.read_text())
        bad = compare_summary(old, s)
        for b in bad:
            log(f"ต่าง: {b}")
        log("summary.json ตรงกับที่คำนวณซ้ำ (≤ 1% · ความจุ/จำนวน error เท่ากันพอดี)" if not bad
            else f"ไม่ตรง {len(bad)} จุด · รัน summary (ไม่ใส่ --check) เพื่อเขียนใหม่")
        sys.exit(1 if bad else 0)
    write_json(p, s)
    log(f"เขียน {p}")


def compare_summary(rep: dict, calc: dict) -> list[str]:
    bad = []

    def close(a, b):
        if a is None or b is None:
            return a == b
        return abs(a - b) <= 0.01 * abs(b) + 1e-9

    for cfg in ("c1", "c2", "c3"):
        if cfg not in calc:
            continue
        if cfg not in rep:
            bad.append(f"{cfg} ไม่มีใน summary.json")
            continue
        if rep[cfg].get("capacity") != calc[cfg]["capacity"]:
            bad.append(f"{cfg}.capacity {rep[cfg].get('capacity')} ≠ {calc[cfg]['capacity']}")
        rl = {(l["n"], l["run"]): l for l in rep[cfg].get("levels", [])}
        for l in calc[cfg]["levels"]:
            r = rl.get((l["n"], l["run"]))
            if r is None:
                bad.append(f"{cfg} N={l['n']} run={l['run']} ไม่มี")
                continue
            for k in ("requests", "error_rate_pct", "throughput_rps", "p95_ms"):
                if not close(r.get(k), l[k]):
                    bad.append(f"{cfg} N={l['n']} {k} {r.get(k)} ≠ {l[k]}")
            if r.get("pass") != l["pass"]:
                bad.append(f"{cfg} N={l['n']} pass {r.get('pass')} ≠ {l['pass']}")
    if "failover" in calc:
        for k in ("n_users", "errors_0_30", "errors_30_40", "errors_40_90", "pass"):
            if rep.get("failover", {}).get(k) != calc["failover"][k]:
                bad.append(f"failover.{k} {rep.get('failover', {}).get(k)} ≠ {calc['failover'][k]}")
    return bad


# ---------------------------------------------------------------- C4 · Failover
def run_dir() -> Path:
    return Path(os.environ.get("SERVE_RUN_DIR", str(CLUSTER_SH.parent / ".run")))


def pid_alive(pid: int) -> bool:
    try:
        os.kill(pid, 0)
        return True
    except ProcessLookupError:
        return False
    except PermissionError:
        return True


def listening_pids(ports) -> dict[int, int]:
    """พอร์ต → pid ของ process ที่ listen (ss -ltnpH) ใช้เมื่อไม่มี pid file ของ cluster.sh"""
    out: dict[int, int] = {}
    try:
        txt = subprocess.run(["ss", "-ltnpH"], capture_output=True, text=True, timeout=5).stdout
    except Exception:  # noqa: BLE001
        return out
    for line in txt.splitlines():
        m = re.search(r"[:\]](\d+)\s+\S+\s+users:\(\(\"[^\"]*\",pid=(\d+)", line)
        if m and int(m.group(1)) in ports:
            out[int(m.group(1))] = int(m.group(2))
    return out


def gpu1_workers() -> dict[int, dict]:
    """พอร์ต 82xx → {pid, argv, cwd, env} (เก็บไว้เปิดกลับด้วยคำสั่งเดิมหลังครบ 90 วินาที)"""
    found: dict[int, int] = {}
    for port in GPU1_PORTS:
        pf = run_dir() / f"worker-{port}.pid"
        if pf.exists():
            try:
                pid = int(pf.read_text().strip())
                if pid_alive(pid):
                    found[port] = pid
            except ValueError:
                pass
    for port, pid in listening_pids(set(GPU1_PORTS)).items():
        found.setdefault(port, pid)
    info = {}
    for port, pid in sorted(found.items()):
        d = {"pid": pid, "argv": None, "cwd": None, "env": None}
        try:
            d["argv"] = [a.decode() for a in Path(f"/proc/{pid}/cmdline").read_bytes().split(b"\0") if a]
            d["cwd"] = os.readlink(f"/proc/{pid}/cwd")
            d["env"] = dict(kv.decode().split("=", 1) for kv in Path(f"/proc/{pid}/environ").read_bytes().split(b"\0")
                            if b"=" in kv)
        except OSError:
            pass
        info[port] = d
    return info


def stop_workers(workers: dict[int, dict], grace_s: float = 8.0) -> None:
    """kill <pid> (SIGTERM) ทุกตัวพร้อมกัน · ไม่ตายใน grace_s → SIGKILL (ให้หน่วยความจำ GPU 1 ลดลงภายใน 15 วินาที)"""
    for d in workers.values():
        try:
            os.kill(d["pid"], signal.SIGTERM)
        except ProcessLookupError:
            pass
    deadline = time.time() + grace_s
    while time.time() < deadline and any(pid_alive(d["pid"]) for d in workers.values()):
        time.sleep(0.1)
    for port, d in workers.items():
        if pid_alive(d["pid"]):
            log(f"WARN worker {port} (PID {d['pid']}) ไม่หยุดใน {grace_s}s → SIGKILL")
            try:
                os.kill(d["pid"], signal.SIGKILL)
            except ProcessLookupError:
                pass
        pf = run_dir() / f"worker-{port}.pid"
        if pf.exists():
            pf.unlink()


def restart_workers(workers: dict[int, dict]) -> None:
    for port, d in sorted(workers.items()):
        if not d["argv"]:
            log(f"WARN ไม่รู้คำสั่งเดิมของพอร์ต {port} · เปิดกลับเอง")
            continue
        rd = run_dir()
        rd.mkdir(parents=True, exist_ok=True)
        with open(rd / f"worker-{port}.log", "ab") as lf:
            p = subprocess.Popen(d["argv"], cwd=d["cwd"] or None, env=d["env"] or None, stdout=lf, stderr=lf,
                                 stdin=subprocess.DEVNULL, start_new_session=True)
        (rd / f"worker-{port}.pid").write_text(f"{p.pid}\n")
        log(f"เปิดกลับพอร์ต {port} PID {p.pid}")


def gpu_mem_monitor(index: str, stop_evt: threading.Event, samples: list) -> None:
    smi = "/usr/bin/nvidia-smi" if Path("/usr/bin/nvidia-smi").exists() else "nvidia-smi"
    while not stop_evt.is_set():
        try:
            out = subprocess.run([smi, f"--id={index}", "--query-gpu=memory.used", "--format=csv,noheader,nounits"],
                                 capture_output=True, text=True, timeout=3).stdout.strip()
            samples.append((time.time(), float(out.splitlines()[0])))
        except Exception:  # noqa: BLE001
            return
        stop_evt.wait(1.0)


def nginx_error_events(err_log: Path, since: float, until: float, port_re: str = r"127\.0\.0\.1:82\d\d") -> list[str]:
    """บรรทัดของ nginx_error.log (เวลาท้องถิ่นของเครื่อง ความละเอียด 1 วินาที) ที่พูดถึง upstream กลุ่ม GPU 1"""
    out = []
    f = open_text(err_log)
    if f is None:
        return out
    with f:
        for line in f:
            m = re.match(r"(\d{4})/(\d\d)/(\d\d) (\d\d):(\d\d):(\d\d) ", line)
            if not m or not re.search(port_re, line):
                continue
            ts = time.mktime(tuple(int(x) for x in m.groups()) + (0, 0, -1))
            if since <= ts <= until:
                out.append(line.rstrip())
    return out


def run_failover(hs: HiddenSet, target: Target, serving: Path, tag: str, n_users: int, *,
                 duration_s: float = FAILOVER_S, stop_s: float = FAILOVER_STOP_S, tol_s: float = FAILOVER_STOP_TOL_S,
                 buckets=FAILOVER_BUCKETS, stop_fn=None, restart_fn=None, workers: dict | None = None,
                 gpu_index: str | None = None) -> dict:
    raw_path = serving / "loadgen_raw.jsonl"
    prev = [r for r in read_jsonl(raw_path) if r.get("config") == "failover" and int(r["n"]) == n_users]
    run = 1 + max([int(r["run"]) for r in prev], default=0)
    inflight = InFlight()
    w = JsonlWriter(raw_path, "a")
    t0 = time.time()
    tl = {"tag": tag, "t0_utc": iso(t0), "stop_utc": None, "restart_utc": None,
          "stopped_upstreams": [f"127.0.0.1:{p}" for p in sorted(workers or {})], "n_users": n_users}
    write_json(serving / "failover_timeline.json", tl)
    stop_info: dict = {}
    mem: list = []
    mem_evt = threading.Event()

    def stopper():
        # รอถึงวินาทีที่ 30 แล้วรอให้คำขอที่ค้างอยู่ระหว่างทางทุกตัวเริ่มใน [30, 40) (คำขอเก่าที่เริ่มก่อน 30 จบก่อน)
        # เพื่อให้ error ของคำขอที่ค้างตกช่วง [30, 40) · ไม่เกิน 30 + tol − 0.5 วินาที
        target_t = t0 + stop_s
        limit = t0 + stop_s + tol_s - 0.5
        if gpu_index is not None:
            threading.Thread(target=gpu_mem_monitor, args=(gpu_index, mem_evt, mem), daemon=True).start()
        while time.time() < target_t:
            time.sleep(0.005)
        while time.time() < limit and any(s < target_t for s in inflight.snapshot()):
            time.sleep(0.002)
        ts = time.time()
        stop_info["inflight"] = sorted(round(s - t0, 3) for s in inflight.snapshot())
        tl["stop_utc"] = iso(ts)
        stop_info["t"] = ts
        log(f"failover: วินาทีที่ {ts - t0:.3f} หยุด {tl['stopped_upstreams']} · คำขอค้าง {len(stop_info['inflight'])} "
            f"เริ่มที่วินาที {stop_info['inflight'][:8]}")
        stop_fn()
        stop_info["done"] = time.time()
        write_json(serving / "failover_timeline.json", tl)

    st = threading.Thread(target=stopper, daemon=True)
    st.start()
    try:
        rows = run_closed_loop(hs, target, w, tag, "failover", n_users, run, duration_s, inflight, level_start=t0)
    finally:
        w.close()
    st.join()
    mem_evt.set()
    while time.time() < t0 + duration_s:
        time.sleep(0.05)
    if restart_fn:
        tl["restart_utc"] = iso(time.time())
        restart_fn()
    write_json(serving / "failover_timeline.json", tl)

    fo = failover_summary(rows, tl, buckets)
    early = [s for s in stop_info.get("inflight", []) if s < buckets[1]]
    log(f"failover: {fo} · คำขอที่ค้างตอนหยุดและเริ่มก่อนวินาที {buckets[1]}: {len(early)}")
    if not (stop_s - tol_s <= stop_info["t"] - t0 <= stop_s + tol_s):
        log(f"WARN เวลาหยุดที่วินาที {stop_info['t'] - t0:.2f} อยู่นอก {stop_s} ± {tol_s}")
    if stop_info.get("done", 0) - stop_info["t"] > 10:
        log(f"WARN หยุด process ใช้เวลา {stop_info['done'] - stop_info['t']:.1f}s")
    if mem:
        before = [m for t, m in mem if t < stop_info["t"]]
        after = [(t - stop_info["t"], m) for t, m in mem if stop_info["t"] <= t <= stop_info["t"] + 15]
        if before and after:
            drop = min(m for _, m in after)
            log(f"GPU {gpu_index} memory.used ก่อนหยุด {before[-1]:.0f} MiB → ต่ำสุดใน 15s {drop:.0f} MiB "
                f"({'ลดลง ✓' if drop < before[-1] - 100 else 'ไม่ลดลง ✗'})")
    return {"timeline": tl, "summary": fo, "stop": stop_info}


def cmd_failover(args) -> None:
    tag, nonce = resolve_identity(args)
    check_target_url(args.url, args.allow_any_url)
    key = os.environ.get("AI_API_KEY", "")
    if not key:
        die("ตั้ง AI_API_KEY ก่อน")
    serving = Path(args.results).expanduser() / "serving"
    check_phase(args.phase_file, "failover", args.set_phase)
    sp = serving / "summary.json"
    cap = None
    if sp.exists():
        cap = json.loads(sp.read_text()).get("c3", {}).get("capacity")
    if cap is None:
        s = build_summary(serving, tag)
        cap = s.get("c3", {}).get("capacity")
    nf = max(1, math.floor((cap or 0) * 0.5)) if cap is not None else None
    if args.users:
        if nf is not None and args.users != nf:
            log(f"WARN --users {args.users} ≠ N_f = max(1, ⌊{cap} × 0.5⌋) = {nf}")
        nf = args.users
    if nf is None:
        die("ยังไม่มีความจุของ c3 ใน summary.json/loadgen_raw.jsonl · รัน load --config c3 ก่อน หรือใส่ --users")
    if any(r.get("config") == "failover" for r in read_jsonl(serving / "loadgen_raw.jsonl")) and not args.force:
        die("มีข้อมูล failover แล้ว · ใช้ --force เมื่อต้องการทดสอบซ้ำ (timeline จะถูกเขียนทับ)")
    workers = gpu1_workers()
    if not workers and not args.stop_cmd:
        die("ไม่พบ process ของกลุ่ม GPU 1 (82xx) · เปิด cluster.sh start c3 ก่อน หรือใส่ --stop-cmd")
    gpu_idx = None
    for d in workers.values():
        if d["env"] and d["env"].get("CUDA_VISIBLE_DEVICES"):
            gpu_idx = d["env"]["CUDA_VISIBLE_DEVICES"].split(",")[0]
    log(f"failover: N_f = {nf} · upstream ที่จะหยุด {[f'127.0.0.1:{p}' for p in workers]} (PID "
        f"{[d['pid'] for d in workers.values()]}) · GPU index {gpu_idx}")
    hs = HiddenSet(Path(args.hidden_dir), Path(args.manifest) if args.manifest else None, nonce)

    def stop_fn():
        if args.stop_cmd:
            subprocess.run(args.stop_cmd, shell=True, check=False)
        else:
            stop_workers(workers)

    def restart_fn():
        if args.no_restart:
            return
        if args.restart_cmd:
            subprocess.run(args.restart_cmd, shell=True, check=False)
        else:
            restart_workers(workers)

    out = run_failover(hs, Target(args.url, key), serving, tag, nf, stop_fn=stop_fn,
                       restart_fn=None if args.no_restart else restart_fn, workers=workers, gpu_index=gpu_idx)
    s = json.loads(sp.read_text()) if sp.exists() else {}
    s.update(build_summary(serving, tag))
    write_json(sp, s)
    # หลักฐาน K11: nginx_error.log ต้องมีบรรทัดของกลุ่ม GPU 1 ภายใน 10 วินาทีหลังหยุด (เวลาล็อก ±1 วินาที)
    time.sleep(1.5)
    st = out["stop"]["t"]
    ev = nginx_error_events(serving / "nginx_error.log", st - 1, st + 10 + 1)
    if ev:
        log(f"K11 ✓ nginx_error.log มี {len(ev)} บรรทัดของ 82xx ภายใน 10s หลังหยุด เช่น: {ev[0][:200]}")
    else:
        log("K11 ✗ ไม่พบบรรทัดของ 82xx ใน nginx_error.log ภายใน 10s หลังหยุด (ตรวจ error_log warn และ path)")
    log(f"เขียน {serving / 'failover_timeline.json'} และ summary.json")


# ---------------------------------------------------------------- Live Training Dashboard · agent (บนเครื่องที่เช่า)
class FileCache:
    def __init__(self):
        self.c: dict[str, tuple] = {}

    def get(self, p: Path, parse):
        try:
            st = p.stat()
        except OSError:
            return None
        key = (st.st_size, st.st_mtime_ns)
        hit = self.c.get(str(p))
        if hit and hit[0] == key:
            return hit[1]
        try:
            val = parse(p)
        except Exception as e:  # noqa: BLE001
            val = {"error": str(e)}
        self.c[str(p)] = (key, val)
        return val


def read_csv_rows(p: Path) -> list[dict]:
    with open(p, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def fnum(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


def parse_train_log(p: Path) -> dict:
    rows = read_csv_rows(p)
    pts = [[fnum(r.get("step")), fnum(r.get("epoch")), fnum(r.get("train_loss")), fnum(r.get("lr"))] for r in rows]
    pts = [x for x in pts if x[0] is not None and x[2] is not None]
    stride = max(1, len(pts) // 1500)
    last = rows[-1] if rows else None
    return {"n": len(pts), "points": pts[::stride] + ([pts[-1]] if pts and (len(pts) - 1) % stride else []),
            "last": last}


def parse_val_log(p: Path) -> list[dict]:
    return [{"epoch": fnum(r.get("epoch")), "step": fnum(r.get("step")), "val_loss": fnum(r.get("val_loss")),
             "val_metric": fnum(r.get("val_metric")), "ts_utc": r.get("ts_utc")} for r in read_csv_rows(p)]


def parse_preds(p: Path) -> dict:
    done = errs = 0
    ups: dict[str, int] = {}
    for line in open(p, encoding="utf-8"):
        if not line.strip():
            continue
        try:
            r = json.loads(line)
        except ValueError:
            continue
        done += 1
        errs += 1 if (r.get("error") or r.get("status") != 200) else 0
        u = r.get("x_upstream") or "none"
        u = u.split(",")[-1].strip()
        ups[u] = ups.get(u, 0) + 1
    return {"done": done, "errors": errs, "upstreams": dict(sorted(ups.items()))}


def count_lines(p: Path) -> int:
    with open(p, "rb") as f:
        return sum(1 for l in f if l.strip())


class DashboardAgent:
    def __init__(self, args):
        self.results = Path(args.results).expanduser()
        self.evidence = Path(args.evidence).expanduser()
        self.phase_file = Path(args.phase_file).expanduser()
        self.manifest = Path(args.manifest).expanduser() if args.manifest else None
        self.tag = args.tag or os.environ.get("TAG") or os.environ.get("STUDENT_TAG") or DEFAULT_TAG
        self.nonce = args.nonce or os.environ.get("NONCE", "")
        self.cache = FileCache()
        self.smi_cache = (0.0, None)
        self.lock = threading.Lock()

    def gpus(self):
        with self.lock:
            if time.time() - self.smi_cache[0] < 1.0:
                return self.smi_cache[1]
            smi = "/usr/bin/nvidia-smi" if Path("/usr/bin/nvidia-smi").exists() else "nvidia-smi"
            try:
                out = subprocess.run([smi, "--query-gpu=index,uuid,name,utilization.gpu,memory.used,memory.total,"
                                           "power.draw,temperature.gpu", "--format=csv,noheader,nounits"],
                                     capture_output=True, text=True, timeout=4).stdout
                g = []
                for line in out.strip().splitlines():
                    c = [x.strip() for x in line.split(",")]
                    g.append({"index": c[0], "uuid": c[1], "name": c[2], "util": fnum(c[3]), "mem_used": fnum(c[4]),
                              "mem_total": fnum(c[5]), "power": fnum(c[6]), "temp": fnum(c[7])})
                val = {"ts": iso(time.time()), "gpus": g}
            except Exception as e:  # noqa: BLE001
                val = {"ts": iso(time.time()), "gpus": [], "error": f"nvidia-smi: {e}"}
            self.smi_cache = (time.time(), val)
            return val

    def frames(self) -> dict:
        d = self.evidence / "evidence" / "live" / "timelapse" / "frames"
        out = {"train": 0, "eval": 0}
        if d.is_dir():
            for p in d.iterdir():
                m = re.fullmatch(r"(train|eval)_(\d{4,})\.jpg", p.name)
                if m:
                    out[m.group(1)] = max(out[m.group(1)], int(m.group(2)))
        return out

    def state(self) -> dict:
        tr = self.results / "train"
        q = self.results / "quality"
        manifest = self.manifest or (q / "manifest.csv")
        total = self.cache.get(manifest, lambda p: max(0, count_lines(p) - 1)) if manifest.exists() else None
        sha = None
        try:
            sha = subprocess.run(["git", "-C", str(self.evidence), "rev-parse", "--short", "HEAD"],
                                 capture_output=True, text=True, timeout=3).stdout.strip() or None
        except Exception:  # noqa: BLE001
            pass
        vm = self.cache.get(tr / "val-metrics.json", lambda p: json.loads(p.read_text()))
        return {
            "utc": iso(time.time()), "tag": self.tag, "nonce": self.nonce,
            "phase": self.phase_file.read_text().strip() if self.phase_file.exists() else None,
            "evidence_sha": sha, "smi": self.gpus(),
            "train": self.cache.get(tr / "train-log.csv", parse_train_log),
            "val": self.cache.get(tr / "val-log.csv", parse_val_log),
            "val_metrics": {k: v.get("f1_no_hardhat") for k, v in (vm or {}).get("models", {}).items()} if isinstance(vm, dict) else None,
            "conf_threshold": (vm or {}).get("conf_threshold") if isinstance(vm, dict) else None,
            "eval": {"total": total,
                     "baseline": self.cache.get(q / "baseline_predictions.jsonl", parse_preds),
                     "trained": self.cache.get(q / "predictions.jsonl", parse_preds),
                     "val_predictions": self.cache.get(tr / "val_predictions.jsonl", count_lines)},
            "frames": self.frames(),
        }


def serve_http(port: int, routes: dict, bind: str = "127.0.0.1") -> http.server.ThreadingHTTPServer:
    class H(http.server.BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            path = urllib.parse.urlsplit(self.path).path
            fn = routes.get(path)
            if fn is None:
                self.send_response(404)
                self.end_headers()
                return
            try:
                ctype, body = fn()
            except Exception as e:  # noqa: BLE001
                ctype, body = "application/json", json.dumps({"error": str(e)}).encode()
            if body is None:
                self.send_response(404)
                self.end_headers()
                return
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *a):
            pass

    srv = http.server.ThreadingHTTPServer((bind, port), H)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def cmd_dashboard_agent(args) -> None:
    ag = DashboardAgent(args)
    serve_http(args.port, {"/state": lambda: ("application/json", json.dumps(ag.state()).encode())})
    log(f"dashboard-agent ฟังที่ 127.0.0.1:{args.port}/state · เปิด tunnel: ssh -N -L 18765:127.0.0.1:{args.port} ...")
    while True:
        time.sleep(3600)


# ---------------------------------------------------------------- Live Training Dashboard · หน้าเว็บ + จับภาพ (บนเครื่องเรา)
DASHBOARD_HTML = r"""<!doctype html><html><head><meta charset="utf-8"><title>SiteGate · Live Training Dashboard</title>
<style>
*{box-sizing:border-box}body{margin:0;width:1280px;height:720px;overflow:hidden;background:#0d1117;color:#e6edf3;
font:13px/1.35 "DejaVu Sans",Arial,sans-serif}
#top{height:40px;display:flex;align-items:center;gap:18px;padding:0 14px;background:#161b22;border-bottom:1px solid #30363d}
#top b{font-size:15px}#top .k{color:#8b949e}#clock{margin-left:auto;font:bold 18px "DejaVu Sans Mono",monospace;color:#79c0ff}
#grid{display:grid;grid-template-columns:640px 640px;grid-template-rows:340px 340px;height:680px}
.p{border:1px solid #30363d;padding:8px 10px;position:relative;overflow:hidden}
.p h3{margin:0 0 6px;font-size:13px;color:#8b949e;font-weight:normal;letter-spacing:.3px}
#vast img{width:618px;height:300px;object-fit:contain;object-position:top left;background:#000}
.gpu{margin:6px 0 12px}.gpu .t{display:flex;justify-content:space-between}.bar{height:16px;background:#21262d;border-radius:3px;
margin:3px 0;overflow:hidden}.bar i{display:block;height:100%;background:#2ea043}.bar.m i{background:#1f6feb}
.mono{font-family:"DejaVu Sans Mono",monospace}.dim{color:#8b949e}.err{color:#f85149}.ok{color:#3fb950}
table{border-collapse:collapse;width:100%}td{padding:2px 4px;border-bottom:1px solid #21262d}
.stale{position:absolute;top:6px;right:10px;color:#f85149;font-weight:bold}
</style></head><body>
<div id="top"><b>SiteGate · Live Training Dashboard</b><span><span class="k">tag</span> <span id="tag" class="mono"></span></span>
<span><span class="k">nonce</span> <span id="nonce" class="mono"></span></span><span><span class="k">phase</span> <b id="phase"></b></span>
<span><span class="k">evidence</span> <span id="sha" class="mono"></span></span><span id="clock"></span></div>
<div id="grid">
<div class="p" id="vast"><h3>1 · Vast.ai Instances <span id="vastts" class="dim"></span></h3><img id="vastimg" style="display:none" alt=""><div id="vastnone" class="dim">waiting for Vast.ai screenshot…</div></div>
<div class="p"><h3>2 · nvidia-smi <span id="smits" class="dim"></span></h3><div id="gpus"></div></div>
<div class="p"><h3>3 · train loss · val loss · val metric (mAP50) · f1_no_hardhat</h3><canvas id="ch" width="618" height="262"></canvas>
<div id="trlast" class="mono" style="font-size:12px"></div></div>
<div class="p"><h3>4 · eval progress (hidden eval)</h3><div id="ev"></div></div>
</div>
<script>
let S=null,lastOk=0;
const $=id=>document.getElementById(id);
function pad(n){return String(n).padStart(2,'0')}
function clock(){const d=new Date();$('clock').textContent=d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate())+' '+
pad(d.getUTCHours())+':'+pad(d.getUTCMinutes())+':'+pad(d.getUTCSeconds())+' UTC'}
setInterval(clock,200);clock();
function fmt(x,d){return x==null||isNaN(x)?'–':Number(x).toFixed(d)}
function hm(s){return s?s.slice(11,19):''}
function gpus(s){const g=(s.smi||{}).gpus||[];$('smits').textContent='updated '+hm((s.smi||{}).ts)+' UTC'+((s.smi||{}).error?' · '+s.smi.error:'');
$('gpus').innerHTML=g.map(x=>`<div class="gpu"><div class="t"><b>GPU ${x.index} · ${x.name}</b><span class="dim mono">${(x.uuid||'').slice(0,16)}</span></div>
<div class="t"><span>util <b class="mono">${fmt(x.util,0)}%</b></span><span class="mono">${fmt(x.power,0)} W · ${fmt(x.temp,0)}°C</span></div>
<div class="bar"><i style="width:${Math.min(100,x.util||0)}%"></i></div>
<div class="t"><span>memory <b class="mono">${fmt(x.mem_used,0)} / ${fmt(x.mem_total,0)} MiB</b></span></div>
<div class="bar m"><i style="width:${Math.min(100,100*(x.mem_used||0)/(x.mem_total||1))}%"></i></div></div>`).join('')||'<span class="err">no GPU data</span>'}
function chart(s){const c=$('ch'),x=c.getContext('2d'),W=c.width,H=c.height,L=44,R=40,T=18,B=24;x.clearRect(0,0,W,H);
const tr=(s.train&&s.train.points)||[],va=s.val||[];const steps=tr.map(p=>p[0]).concat(va.map(v=>v.step||0));
const xmax=Math.max(1,...steps);const ls=tr.map(p=>p[2]).concat(va.map(v=>v.val_loss)).filter(v=>v!=null);
const ymax=ls.length?Math.max(...ls)*1.05:1;const X=v=>L+(W-L-R)*v/xmax,Y=v=>H-B-(H-T-B)*v/ymax,Y2=v=>H-B-(H-T-B)*v;
x.strokeStyle='#30363d';x.fillStyle='#8b949e';x.font='11px DejaVu Sans';x.lineWidth=1;
for(let i=0;i<=4;i++){const yy=T+(H-T-B)*i/4;x.beginPath();x.moveTo(L,yy);x.lineTo(W-R,yy);x.stroke();
x.fillText(fmt(ymax*(1-i/4),2),2,yy+4);x.fillText(fmt(1-i/4,2),W-R+4,yy+4)}
x.fillText('step',L+(W-L-R)/2-12,H-6);x.fillText('0',L,H-6);x.fillText(String(Math.round(xmax)),W-R-40,H-B+14);
function line(pts,col,yf,w){if(!pts.length)return;x.strokeStyle=col;x.lineWidth=w||1.5;x.beginPath();
pts.forEach((p,i)=>{i?x.lineTo(X(p[0]),yf(p[1])):x.moveTo(X(p[0]),yf(p[1]))});x.stroke();
if(pts.length<40)pts.forEach(p=>{x.fillStyle=col;x.fillRect(X(p[0])-2,yf(p[1])-2,4,4)})}
line(tr.map(p=>[p[0],p[2]]),'#58a6ff',Y,1.2);
line(va.filter(v=>v.val_loss!=null).map(v=>[v.step,v.val_loss]),'#f0883e',Y,2);
line(va.filter(v=>v.val_metric!=null).map(v=>[v.step,v.val_metric]),'#3fb950',Y2,2);
const f=s.val_metrics||{};const lg=[['train loss','#58a6ff'],['val loss','#f0883e'],['val mAP50 (right)','#3fb950']];
Object.entries(f).forEach(([k,v],i)=>{if(v==null)return;const col=k=='trained'?'#d2a8ff':'#8b949e';x.setLineDash([5,4]);x.strokeStyle=col;
x.beginPath();x.moveTo(L,Y2(v));x.lineTo(W-R,Y2(v));x.stroke();x.setLineDash([]);lg.push(['f1 '+k+' '+fmt(v,3),col])});
let lx=L+6;lg.forEach(([t,col])=>{x.fillStyle=col;x.fillRect(lx,4,10,10);x.fillStyle='#e6edf3';x.fillText(t,lx+13,13);lx+=x.measureText(t).width+28});
const l=(s.train||{}).last;const v=va.length?va[va.length-1]:null;
$('trlast').innerHTML=l?`step <b>${l.step}</b> · epoch ${l.epoch} · train_loss <b>${fmt(+l.train_loss,4)}</b> · lr ${l.lr} · ${hm(l.ts_utc)} UTC`
+(v?` · val ep ${v.epoch}: val_loss ${fmt(v.val_loss,4)} mAP50 <b>${fmt(v.val_metric,4)}</b>`:''):'<span class="dim">no train-log.csv yet</span>'}
function ev(s){const e=s.eval||{},T=e.total;let h='';
for(const k of ['baseline','trained']){const r=e[k];const d=r?r.done:0;const p=T?100*d/T:0;
h+=`<div style="margin:6px 0 10px"><div class="t" style="display:flex;justify-content:space-between"><b>${k=='baseline'?'baseline_predictions.jsonl':'predictions.jsonl'}</b>
<span class="mono" style="font-size:16px"><b>${d}</b> / ${T??'?'}</span></div><div class="bar"><i style="width:${p}%"></i></div>
<div>errors <b class="${r&&r.errors?'err':'ok'}">${r?r.errors:0}</b></div>`;
if(r&&r.upstreams){h+='<table class="mono">'+Object.entries(r.upstreams).map(([u,n])=>`<tr><td>${u}</td><td style="text-align:right">${n}</td></tr>`).join('')+'</table>'}
h+='</div>'}
h+=`<div class="dim">val_predictions.jsonl: ${e.val_predictions??0} lines · conf_threshold ${s.conf_threshold??'–'} · frames train ${(s.frames||{}).train??0} · eval ${(s.frames||{}).eval??0}</div>`;
$('ev').innerHTML=h}
function render(s){$('tag').textContent=s.tag||'';$('nonce').textContent=s.nonce||'';$('phase').textContent=s.phase||'–';
$('sha').textContent=s.evidence_sha||'–';gpus(s);chart(s);ev(s);
document.querySelectorAll('.stale').forEach(n=>n.remove());if(s.stale){const d=document.createElement('div');d.className='stale';
d.textContent='STALE '+(s.error||'');$('top').appendChild(d)}}
async function refresh(){try{const r=await fetch('/api/state',{cache:'no-store'});S=await r.json();render(S)}catch(e){}
try{const v=await fetch('/vast-meta',{cache:'no-store'});const m=await v.json();if(m.ts&&m.ts!==window.__vts){window.__vts=m.ts;
$('vastimg').src='/vast.png?t='+encodeURIComponent(m.ts);$('vastimg').style.display='block';$('vastnone').style.display='none';$('vastts').textContent='captured '+hm(m.ts)+' UTC'}}catch(e){}
return S?{phase:S.phase,frames:S.frames,stale:!!S.stale}:null}
window.__refresh=refresh;refresh();setInterval(refresh,2000);
</script></body></html>"""

VAST_BLUR_JS = r"""(extra) => {
  let st = document.getElementById('hw-blur-style');
  if (!st) { st = document.createElement('style'); st.id = 'hw-blur-style'; document.head.appendChild(st); }
  st.textContent = '.hw-blur{filter:blur(8px)!important}' + (extra ? extra + '{filter:blur(8px)!important}' : '');
  const email = /[\w.+-]+@[\w-]+\.[\w.-]+/, money = /\$\s?\d[\d,]*(\.\d+)?/, key = /\b[a-f0-9]{32,}\b|\b[A-Za-z0-9_\-]{40,}\b/i;
  const perHour = /\/\s*h(r|our)?\b/i, balance = /balance|credit|ยอด/i;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n, c = 0;
  while ((n = w.nextNode())) {
    const t = n.textContent; const el = n.parentElement; if (!el || !t.trim()) continue;
    const ctx = (el.parentElement ? el.parentElement.textContent : '') || '';
    if (email.test(t) || key.test(t) || (money.test(t) && (!perHour.test(t) && !perHour.test(ctx) || balance.test(ctx)))) {
      el.classList.add('hw-blur'); c++; }
  }
  document.querySelectorAll('input,textarea').forEach(i => { if (email.test(i.value) || key.test(i.value)) { i.classList.add('hw-blur'); c++; } });
  return c;
}"""


class LocalDashboard:
    def __init__(self, args):
        self.agent = args.agent.rstrip("/")
        self.vast_png = Path(args.frames_dir).expanduser() / "vast.png"
        self.vast_ts: str | None = None
        self.last: dict | None = None
        self.lock = threading.Lock()

    def state(self):
        try:
            with urllib.request.urlopen(self.agent + "/state", timeout=4) as r:
                s = json.loads(r.read())
            with self.lock:
                self.last = s
            return s
        except Exception as e:  # noqa: BLE001
            with self.lock:
                s = dict(self.last or {})
            s.update(stale=True, error=f"agent: {type(e).__name__}")
            return s

    def routes(self):
        return {
            "/": lambda: ("text/html; charset=utf-8", DASHBOARD_HTML.encode()),
            "/favicon.ico": lambda: ("image/x-icon", b""),
            "/api/state": lambda: ("application/json", json.dumps(self.state()).encode()),
            "/vast-meta": lambda: ("application/json", json.dumps({"ts": self.vast_ts}).encode()),
            "/vast.png": lambda: ("image/png", self.vast_png.read_bytes() if self.vast_png.exists() else None),
        }


def ssh_base(args) -> list[str]:
    b = ["-o", "BatchMode=yes", "-o", "ConnectTimeout=10"]
    if args.ssh_key:
        b += ["-i", str(Path(args.ssh_key).expanduser())]
    return b


def remote_rel(p: str) -> str:
    return p[2:] if p.startswith("~/") else p


def vast_loop(args, dash: LocalDashboard, stop: threading.Event) -> None:
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        ctx = br.new_context(storage_state=str(Path(args.storage_state).expanduser()),
                             viewport={"width": 1280, "height": 720})
        page = ctx.new_page()
        first = True
        while not stop.is_set():
            t = time.time()
            try:
                if first:
                    page.goto("https://cloud.vast.ai/instances/", wait_until="domcontentloaded", timeout=45000)
                    first = False
                else:
                    page.reload(wait_until="domcontentloaded", timeout=45000)
                try:
                    page.get_by_text(args.label or DEFAULT_TAG).first.wait_for(timeout=20000)
                except Exception:  # noqa: BLE001
                    log("WARN ไม่เห็นป้ายเครื่องในหน้า Instances (storage state หมดอายุ?)")
                page.wait_for_timeout(1500)
                n = page.evaluate(VAST_BLUR_JS, args.blur_selector or "")
                page.wait_for_timeout(300)
                tmp = dash.vast_png.with_name("vast.tmp.png")
                page.screenshot(path=str(tmp), type="png")
                tmp.replace(dash.vast_png)
                dash.vast_ts = iso(time.time())
                log(f"Vast.ai screenshot (เบลอ {n} จุด)")
            except Exception as e:  # noqa: BLE001
                log(f"WARN Vast.ai screenshot: {e}")
                first = True
            stop.wait(max(5.0, args.vast_every - (time.time() - t)))
        br.close()


def cmd_dashboard(args) -> None:
    dash = LocalDashboard(args)
    fdir = Path(args.frames_dir).expanduser()
    fdir.mkdir(parents=True, exist_ok=True)
    serve_http(args.port, dash.routes())
    url = f"http://127.0.0.1:{args.port}/"
    log(f"dashboard: {url} (agent {args.agent})")
    if not args.capture:
        while True:
            time.sleep(3600)
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        die("ต้องติดตั้ง Playwright: pip install playwright && python -m playwright install chromium")
    if not args.storage_state:
        die("--capture ต้องใช้ --storage-state (storage state ที่ล็อกอิน Vast.ai · เก็บนอก repository)")
    if not args.ssh_target:
        die("--capture ต้องใช้ --ssh-target root@<host> เพื่อคัดลอกภาพขึ้นเครื่องที่เช่าทันที")
    stop = threading.Event()
    threading.Thread(target=vast_loop, args=(args, dash, stop), daemon=True).start()
    rdir = remote_rel(args.remote_frames)
    sshopt = ssh_base(args)
    ssh_cmd = ["ssh", *sshopt] + (["-p", str(args.ssh_port)] if args.ssh_port else [])
    scp_cmd = ["scp", "-q", *sshopt] + (["-P", str(args.ssh_port)] if args.ssh_port else [])
    subprocess.run(ssh_cmd + [args.ssh_target, f"mkdir -p {rdir}"], check=False, timeout=30)
    procs: list[subprocess.Popen] = []
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        page = br.new_context(viewport={"width": 1280, "height": 720}).new_page()
        page.goto(url, wait_until="load")
        nxt = time.time()
        idx = {"train": 0, "eval": 0}
        for p in fdir.glob("*_*.jpg"):
            m = re.fullmatch(r"(train|eval)_(\d+)\.jpg", p.name)
            if m:
                idx[m.group(1)] = max(idx[m.group(1)], int(m.group(2)))
        log(f"จับภาพทุก {args.interval}s → {fdir} → {args.ssh_target}:{rdir}")
        while True:
            now = time.time()
            if now < nxt:
                time.sleep(min(0.2, nxt - now))
                continue
            if now - nxt > args.interval / 2:
                log(f"WARN พลาดรอบจับภาพ {now - nxt:.1f}s")
                nxt = now
            nxt += args.interval
            try:
                st = page.evaluate("async () => await window.__refresh()") or {}
            except Exception as e:  # noqa: BLE001
                log(f"WARN refresh: {e}")
                page.reload()
                continue
            phase = st.get("phase")
            if phase not in ("train", "eval"):
                continue
            if st.get("stale"):
                log("WARN agent ไม่ตอบ (tunnel?) · ยังจับภาพตามรอบ")
            idx[phase] = max(idx[phase], int((st.get("frames") or {}).get(phase) or 0)) + 1
            name = f"{phase}_{idx[phase]:04d}.jpg"
            tmp = fdir / (name + ".part")
            page.screenshot(path=str(tmp), type="jpeg", quality=70)
            out = fdir / name
            tmp.replace(out)
            size = out.stat().st_size
            if size > FRAME_MAX_BYTES:
                log(f"WARN {name} {size // 1024} KB > 150 KB")
            procs = [p for p in procs if p.poll() is None]
            procs.append(subprocess.Popen(scp_cmd + [str(out), f"{args.ssh_target}:{rdir}/{name}"]))
            log(f"{name} {size // 1024} KB → scp")


# ---------------------------------------------------------------- ปิดงาน: video · finalize (gzip > 50 MB) · stop-recorder
def cmd_video(args) -> None:
    tl = Path(args.timelapse).expanduser()
    frames = tl / "frames"
    if not shutil.which("ffmpeg"):
        die("ไม่พบ ffmpeg")
    for prefix in ("train", "eval"):
        if not list(frames.glob(f"{prefix}_*.jpg")):
            log(f"ไม่มี {prefix}_*.jpg · ข้าม")
            continue
        out = tl / f"{prefix}.mp4"
        for crf, width in ((28, 1280), (32, 1280), (32, 960)):
            cmd = ["ffmpeg", "-y", "-loglevel", "error", "-framerate", "1", "-i", str(frames / f"{prefix}_%04d.jpg"),
                   "-vf", f"scale={width}:-2", "-c:v", "libx264", "-crf", str(crf), "-preset", "slow",
                   "-pix_fmt", "yuv420p", str(out)]
            subprocess.run(cmd, check=True)
            size = out.stat().st_size
            log(f"{out.name}: crf {crf} กว้าง {width} → {size / 1048576:.2f} MB")
            if size <= VIDEO_MAX_BYTES:
                break


def nginx_running() -> bool:
    for d in Path("/proc").iterdir():
        if d.name.isdigit():
            try:
                if (d / "comm").read_text().strip() == "nginx":
                    return True
            except OSError:
                pass
    return False


def cmd_finalize(args) -> None:
    res = Path(args.results).expanduser()
    targets = [p for p in res.rglob("*") if p.is_file() and p.suffix in (".log", ".jsonl", ".csv")
               and p.stat().st_size > GZIP_LIMIT]
    if not targets:
        log(f"ไม่มีไฟล์ใน {res} ที่ใหญ่เกิน 50 MB")
        return
    for p in targets:
        if p.name.startswith("nginx_") and nginx_running() and not args.force:
            die(f"{p.name} ใหญ่ {p.stat().st_size / 1048576:.1f} MB แต่ NGINX ยังรันอยู่ · cluster.sh stop ก่อน (หรือ --force)")
        gz = p.with_name(p.name + ".gz")
        part = p.with_name(p.name + ".gz.part")
        h_src = hashlib.sha256()
        with open(p, "rb") as fi, open(part, "wb") as raw_out:
            with gzip.GzipFile(filename=p.name, mode="wb", fileobj=raw_out, compresslevel=9, mtime=0) as fo:
                for chunk in iter(lambda: fi.read(1 << 20), b""):
                    h_src.update(chunk)
                    fo.write(chunk)
        h_chk = hashlib.sha256()
        with gzip.open(part, "rb") as fi:
            for chunk in iter(lambda: fi.read(1 << 20), b""):
                h_chk.update(chunk)
        if h_chk.hexdigest() != h_src.hexdigest():
            part.unlink()
            die(f"ตรวจ gzip ของ {p} ไม่ผ่าน")
        part.replace(gz)
        log(f"{p.name} {p.stat().st_size / 1048576:.1f} MB → {gz.name} {gz.stat().st_size / 1048576:.1f} MB "
            f"(sha256 เดิม {h_src.hexdigest()[:12]}…)")
        p.unlink()


def find_recorder_pid() -> int:
    pids = []
    for d in Path("/proc").iterdir():
        if not d.name.isdigit() or int(d.name) == os.getpid():
            continue
        try:
            argv = (d / "cmdline").read_bytes().split(b"\0")
        except OSError:
            continue
        if any(a.endswith(b"recorder.py") for a in argv) and b"python" in argv[0]:
            pids.append(int(d.name))
    if len(pids) != 1:
        die(f"พบ recorder {len(pids)} process {pids} · ระบุ --pid")
    return pids[0]


def cmd_stop_recorder(args) -> None:
    pid = args.pid or find_recorder_pid()
    logp = Path(args.log).expanduser()
    off = logp.stat().st_size if logp.exists() else 0
    log(f"kill {pid} (SIGTERM · ห้าม -9) แล้วรอบรรทัด 'exit on signal ... final_push=ok' ใน {logp}")
    os.kill(pid, signal.SIGTERM)
    deadline = time.time() + args.timeout
    buf = ""
    pat = re.compile(r"exit on signal.*final_push=(\S+)")
    while time.time() < deadline:
        if logp.exists():
            with open(logp, encoding="utf-8", errors="replace") as f:
                f.seek(off)
                buf += f.read()
                off = f.tell()
            m = pat.search(buf)
            if m:
                line = buf[buf.rfind("\n", 0, m.start()) + 1:].splitlines()[0]
                log(f"recorder: {line}")
                if m.group(1).rstrip(",;") == "ok":
                    log("final_push=ok ✓ · ตรวจบน GitHub ว่า commit ล่าสุดของ evidence-live มี heartbeat ช่วง teardown")
                    return
                die(f"final_push ไม่ ok ({m.group(1)}) · ห้าม kill -9 · ตรวจเครือข่าย/token แล้ว push ตามคำแนะนำของ recorder", 1)
        if not pid_alive(pid) and not pat.search(buf):
            time.sleep(1)
            if logp.exists():
                with open(logp, encoding="utf-8", errors="replace") as f:
                    f.seek(off)
                    buf += f.read()
            if not pat.search(buf):
                tail = "\n".join(buf.splitlines()[-15:])
                die(f"recorder จบโดยไม่มีบรรทัด exit on signal ... final_push · ท้ายล็อก:\n{tail}", 1)
            continue
        time.sleep(1)
    die(f"รอเกิน {args.timeout}s · recorder ยังไม่เขียน final_push (ห้าม kill -9 · รอต่อด้วยคำสั่งเดิม --pid {pid})", 1)


# ---------------------------------------------------------------- selftest (server จำลอง · ไม่ต้องมี GPU/NGINX)
class FakeNginx:
    """จำลอง NGINX + upstream: ตอบ /v1/detect พร้อม X-Request-Id/X-Upstream · latency ตามจำนวนคำขอที่ค้าง"""

    def __init__(self, base_ms=4.0, per_inflight_ms=0.0, thr=0.3, imgsz=640):
        self.lock = threading.Lock()
        self.inflight = 0
        self.max_inflight = 0
        self.arrivals: list[str] = []
        self.request_ids: list[str] = []
        self.base_ms, self.per_ms = base_ms, per_inflight_ms
        self.thr, self.imgsz = thr, imgsz
        self.g1_down = False
        self.g1_down_at = 0.0
        self.rr = 0
        fake = self

        class H(http.server.BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def do_POST(self):  # noqa: N802
                body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
                m = re.search(rb'filename="([^"]+)"', body)
                name = m.group(1).decode() if m else "?"
                with fake.lock:
                    fake.inflight += 1
                    fake.max_inflight = max(fake.max_inflight, fake.inflight)
                    fake.arrivals.append(name)
                    k = fake.inflight
                    fake.rr += 1
                    use_g1 = fake.rr % 2 == 0
                    g1_down = fake.g1_down
                    down_age = time.time() - fake.g1_down_at
                try:
                    time.sleep((fake.base_ms + fake.per_ms * k) / 1000)
                    rid = uuid.uuid4().hex
                    with fake.lock:
                        fake.request_ids.append(rid)
                    if not self.headers.get("Authorization", "").startswith("Bearer "):
                        self._send(401, b"{}", rid, "")
                        return
                    if g1_down and use_g1 and down_age < 0.4:     # คำขอที่ค้างตอน GPU 1 หยุด → 502
                        self._send(502, b"bad gateway", rid, "127.0.0.1:8201")
                        return
                    ups = "127.0.0.1:8201" if use_g1 and not g1_down else (
                        "127.0.0.1:8201, 127.0.0.1:8101" if use_g1 else "127.0.0.1:8101")
                    h = int(hashlib.md5(name.encode()).hexdigest(), 16)
                    boxes = [{"cls": "Person", "conf": 0.9, "xyxy": [1, 2, 3, 4]}] * (1 + h % 3)
                    boxes += [{"cls": "NO-Hardhat", "conf": 0.2 + (h % 7) / 10, "xyxy": [5, 6, 7, 8]}]
                    raw = {"boxes": boxes, "conf_threshold": fake.thr, "imgsz": fake.imgsz}
                    out = json.dumps({"raw": raw, "answer": answer_from_raw(boxes, fake.thr)}).encode()
                    self._send(200, out, rid, ups)
                finally:
                    with fake.lock:
                        fake.inflight -= 1

            def _send(self, code, body, rid, ups):
                self.send_response(code)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.send_header("X-Request-Id", rid)
                if ups:
                    self.send_header("X-Upstream", ups)
                self.send_header("Connection", "close")
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, *a):
                pass

        self.srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
        self.srv.daemon_threads = True
        self.srv.request_queue_size = 512
        self.port = self.srv.server_address[1]
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def close(self):
        self.srv.shutdown()


def cmd_selftest(args) -> None:
    ok = fail = 0

    def check(name, cond, info=""):
        nonlocal ok, fail
        if cond:
            ok += 1
        else:
            fail += 1
        print(f"  {'PASS' if cond else 'FAIL'} {name}{(' · ' + str(info)) if info and not cond else ''}", flush=True)

    tmp = Path(tempfile.mkdtemp(prefix="b11-selftest-"))
    nonce, tag = "49ym0pabcdef", "hw-21a-49ym0p"
    try:
        # ---- ข้อมูลจำลอง
        hd = tmp / "hidden_eval"
        hd.mkdir()
        ids = [uuid.uuid4().hex[:8] for _ in range(12)]
        with open(hd / "manifest.csv", "w", newline="") as f:
            wr = csv.writer(f)
            wr.writerow(["id", "sha256"])
            for i in ids:
                data = b"\xff\xd8\xff" + os.urandom(2000)
                (hd / f"{i}.jpg").write_bytes(data)
                wr.writerow([i, sha256_bytes(data)])
        res = tmp / "results"
        print("percentile / ORDER / assignment")
        xs = list(range(1, 21))
        random.shuffle(xs)
        check("p95 ของ 20 ค่า = ค่าลำดับที่ 19", percentile(xs, 0.95) == 19)
        check("p5 ของ 20 ค่า = ค่าลำดับที่ 1", percentile(xs, 0.05) == 1)
        check("p95 ของ 1 ค่า", percentile([7], 0.95) == 7)
        check("p95 ของ 100 ค่า = 95", percentile(list(range(1, 101)), 0.95) == 95)
        hs = HiddenSet(hd, None, nonce)
        exp = sorted(ids, key=lambda i: hashlib.sha256(f"{nonce}:{i}".encode()).hexdigest())
        check("ORDER ตามสูตร sha256(nonce:id)", hs.order == exp)
        check("ผู้ใช้ u คำขอ j → ORDER[(u+j)%len]", hs.item_for(3, 11) == exp[(3 + 11) % 12] and hs.item_for(0, 0) == exp[0])
        check("iso มิลลิวินาที + Z", re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z", iso(time.time())) is not None)

        print("eval (พร้อมกัน 4 · ตาม ORDER · schema)")
        fake = FakeNginx(base_ms=15)
        tgt = Target(f"http://127.0.0.1:{fake.port}", "k")
        for model, fn in (("baseline", "baseline_predictions.jsonl"), ("trained", "predictions.jsonl")):
            fake.arrivals.clear()
            fake.max_inflight = 0
            out = res / "quality" / fn
            run_eval(hs, tgt, out, tag, model, 0.3, 640)
            rows = read_jsonl(out)
            check(f"{fn}: 1 บรรทัดต่อ id ครบ ไม่ซ้ำ", sorted(r["id"] for r in rows) == sorted(ids))
            check(f"{fn}: พร้อมกันสูงสุด 4", fake.max_inflight == 4, fake.max_inflight)
            first4 = {Path(a).stem for a in fake.arrivals[:4]}
            check(f"{fn}: 4 คำขอแรกเป็น ORDER[0:4]", first4 == set(exp[:4]), (first4, exp[:4]))
            keys = ["tag", "id", "model", "request_id", "x_upstream", "t_send", "t_recv", "status", "raw", "answer", "error"]
            check(f"{fn}: ช่องตาม schema", all(list(r) == keys for r in rows))
            check(f"{fn}: answer นับจาก raw ด้วย conf_threshold",
                  all(r["answer"] == answer_from_raw(r["raw"]["boxes"], 0.3) for r in rows))
            check(f"{fn}: request_id 32 hex", all(re.fullmatch(r"[0-9a-f]{32}", r["request_id"]) for r in rows))
            check(f"{fn}: model={model}", all(r["model"] == model for r in rows))
        bad = parse_raw(json.dumps({"raw": {"boxes": [], "conf_threshold": 0.5, "imgsz": 640}}).encode(), 0.3, 640)
        check("server conf_threshold ต่าง → answer null + error", bad[1] is None and "conf_threshold" in bad[2])
        bad2 = parse_raw(b"not json", 0.3, 640)
        check("คำตอบแปลงไม่ได้ → error", bad2[1] is None and bad2[2].startswith("parse"))
        fake.close()

        print("load closed-loop + กติกาหยุด (ช่วงเวลาย่อ)")
        fake = FakeNginx(base_ms=2, per_inflight_ms=4)       # latency ≈ 2 + 4 × ค้าง → N ≥ 4 เกิน SLO 15 ms
        tgt = Target(f"http://127.0.0.1:{fake.port}", "k")
        serving = res / "serving"
        raw = serving / "loadgen_raw.jsonl"
        kw = dict(warmup_s=0.5, measure_s=1.5, slo_ms=15)
        r1 = run_load(hs, tgt, raw, tag, "c3", [1, 2, 4, 8, 16], False, **kw)
        check("หยุดเมื่อไม่ผ่าน 2 ขั้นติดกัน (ไม่รัน N=16)", sorted(r1) == [1, 2, 4, 8], sorted(r1))
        rows = read_jsonl(raw)
        check("loadgen_raw ช่องครบตามลำดับ", all(list(r) == RAW_FIELDS for r in rows))
        check("ทุกคำขอมี request_id (ผ่าน 'NGINX')", all(r["request_id"] for r in rows))
        check("request_id ใน raw ⊂ ที่ server ออก 1:1",
              sorted(r["request_id"] for r in rows) == sorted(set(fake.request_ids) & {r["request_id"] for r in rows}))
        ok_assign = all(r["item_id"] == hs.item_for(r["user"], j)
                        for key, grp in group_levels(rows, "c3").items()
                        for u in range(key[0])
                        for j, r in enumerate(sorted([x for x in grp if x["user"] == u], key=lambda x: x["t_start"])))
        check("ทุกคำขอใช้ ORDER[(u+j)%len]", ok_assign)
        s = config_summary(rows, "c3", **kw)
        check("capacity = 2", s["capacity"] == 2, s)
        lv = {l["n"]: l for l in s["levels"]}
        g = group_levels(rows, "c3")[(2, 1)]
        ls = iso_ms(g[0]["level_start"])
        cnt = [r for r in g if ls + 500 <= iso_ms(r["t_start"]) < ls + 2000]
        lat = sorted(iso_ms(r["t_end"]) - iso_ms(r["t_start"]) for r in cnt)
        check("p95 คำนวณซ้ำด้วยมือตรง", lv[2]["p95_ms"] == lat[math.ceil(0.95 * len(lat)) - 1])
        check("throughput = สำเร็จ ÷ ช่วงวัด", abs(lv[2]["throughput_rps"] - len(cnt) / 1.5) < 1e-3)
        check("t_first อยู่ระหว่าง t_start กับ t_end",
              all(iso_ms(r["t_start"]) <= iso_ms(r["t_first"]) <= iso_ms(r["t_end"]) for r in rows if r["t_first"]))
        r2 = run_load(hs, tgt, raw, tag, "c3", [1, 2, 4, 8, 16], True, **kw)
        check("resume: ขั้นที่ไม่ผ่าน 2 ขั้นติดกันแล้ว ไม่รันเพิ่ม", r2 == {})
        run_load(hs, tgt, raw, tag, "c1", [1], False, **kw)
        run_load(hs, tgt, raw, tag, "c1", [1], False, **kw)
        s1 = config_summary(read_jsonl(raw), "c1", **kw)
        check("รันซ้ำได้ run=2 และความจุใช้รอบแรก", [(l["n"], l["run"]) for l in s1["levels"]] == [(1, 1), (1, 2)])
        err_rows = [dict(rows[0], level_start=iso(0), t_start=iso(10.5), t_end=iso(10.6), status=200, error=None)
                    for _ in range(99)] + [dict(rows[0], level_start=iso(0), t_start=iso(11), t_end=iso(11.1), status=0, error="x")]
        st = level_stats(err_rows)
        check("error rate 1% → ไม่ผ่าน (ต้อง < 1%)", st["error_rate_pct"] == 1.0 and st["pass"] is False)
        edge = [dict(rows[0], level_start=iso(0), t_start=iso(t), t_end=iso(t + 0.01), status=200, error=None)
                for t in (9.999, 10.0, 69.999, 70.0)]
        check("ช่วงวัด [10, 70) วินาที", level_stats(edge)["requests"] == 2)
        fake.close()

        print("failover (ย่อเวลา: 6s · หยุดที่ 2s · ช่วง [0,2) [2,3) [3,6))")
        fake = FakeNginx(base_ms=20)
        tgt = Target(f"http://127.0.0.1:{fake.port}", "k")

        def stop_fn():
            with fake.lock:
                fake.g1_down, fake.g1_down_at = True, time.time()

        restarted = []
        out = run_failover(hs, tgt, serving, tag, 4, duration_s=6, stop_s=2, tol_s=1.0, buckets=(0, 2, 3, 6),
                           stop_fn=stop_fn, restart_fn=lambda: restarted.append(time.time()),
                           workers={8201: {"pid": 0}, 8202: {"pid": 0}})
        fo = out["summary"]
        tl = json.loads((serving / "failover_timeline.json").read_text())
        check("timeline ครบช่อง", set(tl) == {"tag", "t0_utc", "stop_utc", "restart_utc", "stopped_upstreams", "n_users"})
        st_s = (iso_ms(tl["stop_utc"]) - iso_ms(tl["t0_utc"])) / 1000
        check("หยุดในช่วง 2 ± 1 วินาที", 2 <= st_s <= 3, st_s)
        check("คำขอที่ค้างตอนหยุดเริ่มใน [2, 3) ทั้งหมด", all(s >= 2 for s in out["stop"]["inflight"]), out["stop"]["inflight"])
        check("error ช่วงแรก = 0", fo["errors_0_30"] == 0, fo)
        check("error ของคำขอที่ค้างตกช่วงกลาง", fo["errors_30_40"] > 0, fo)
        check("error ช่วงท้าย = 0 → pass", fo["errors_40_90"] == 0 and fo["pass"], fo)
        check("เปิดกลับหลังครบเวลา", restarted and restarted[0] - iso_ms(tl["t0_utc"]) / 1000 >= 6)
        check("stopped_upstreams", tl["stopped_upstreams"] == ["127.0.0.1:8201", "127.0.0.1:8202"])
        fake.close()

        print("summary.json + compare (K10)")
        summ = build_summary(serving, tag, buckets=(0, 2, 3, 6), **kw)
        write_json(serving / "summary.json", summ)
        check("summary มี c1 c3 failover", {"c1", "c3", "failover"} <= set(summ))
        check("compare ตัวเอง = ไม่มีจุดต่าง", compare_summary(summ, summ) == [])
        tweak = json.loads(json.dumps(summ))
        tweak["c3"]["levels"][0]["p95_ms"] = (tweak["c3"]["levels"][0]["p95_ms"] or 0) * 1.05 + 1
        tweak["failover"]["errors_30_40"] += 1
        check("compare จับค่าต่าง > 1% และ error ไม่เท่า", len(compare_summary(tweak, summ)) == 2)
        base = {"config": "failover", "n": 2, "level_start": "2026-01-01T00:00:00.000Z", "status": 502, "error": "http 502"}
        inflight = [dict(base, t_start="2026-01-01T00:00:29.000Z", t_end="2026-01-01T00:00:31.000Z"),   # ค้างตอนหยุด
                    dict(base, t_start="2026-01-01T00:00:29.000Z", t_end=None),
                    dict(base, t_start="2026-01-01T00:00:10.000Z", t_end="2026-01-01T00:00:11.000Z")]   # จบก่อนหยุด
        fs = failover_summary(inflight, {"t0_utc": "2026-01-01T00:00:00.000Z", "stop_utc": "2026-01-01T00:00:30.000Z"})
        check("failover: คำขอที่ค้างตอนหยุดนับช่วง [30,40)", (fs["errors_0_30"], fs["errors_30_40"]) == (1, 2))

        print("dashboard agent / หน้าเว็บ")
        tr = res / "train"
        tr.mkdir(parents=True, exist_ok=True)
        with open(tr / "train-log.csv", "w") as f:
            f.write("tag,ts_utc,step,epoch,train_loss,lr,gpu_mem_mb\n")
            for s_ in range(1, 3001):
                f.write(f"{tag},{iso(time.time())},{s_},{1 + s_ // 300},{3 / (1 + s_ / 500):.4f},0.001,9000\n")
        with open(tr / "val-log.csv", "w") as f:
            f.write("tag,ts_utc,epoch,step,val_loss,val_metric\n")
            for e in range(1, 11):
                f.write(f"{tag},{iso(time.time())},{e},{e * 300},{2 / e:.4f},{0.1 * e:.4f}\n")
        write_json(tr / "val-metrics.json", {"conf_threshold": 0.3, "models": {"baseline": {"f1_no_hardhat": 0.61},
                                                                               "trained": {"f1_no_hardhat": 0.84}}})
        shutil.copy(hd / "manifest.csv", res / "quality" / "manifest.csv")
        (tmp / "PHASE").write_text("eval\n")
        fr = tmp / "evidence" / "evidence" / "live" / "timelapse" / "frames"
        fr.mkdir(parents=True)
        (fr / "train_0007.jpg").write_bytes(b"x")
        ag = DashboardAgent(argparse.Namespace(results=str(res), evidence=str(tmp / "evidence"), phase_file=str(tmp / "PHASE"),
                                               manifest=None, tag=tag, nonce=nonce))
        stt = ag.state()
        check("agent: phase/frames/eval", stt["phase"] == "eval" and stt["frames"]["train"] == 7
              and stt["eval"]["total"] == 12 and stt["eval"]["trained"]["done"] == 12, stt.get("eval"))
        check("agent: train-log ย่อจุด ≤ 1501 และมีจุดสุดท้าย", len(stt["train"]["points"]) <= 1501
              and stt["train"]["points"][-1][0] == 3000)
        check("agent: val + f1", len(stt["val"]) == 10 and stt["val_metrics"] == {"baseline": 0.61, "trained": 0.84})
        asrv = serve_http(0, {"/state": lambda: ("application/json", json.dumps(ag.state()).encode())})
        ld = LocalDashboard(argparse.Namespace(agent=f"http://127.0.0.1:{asrv.server_address[1]}", frames_dir=str(tmp / "fr")))
        lsrv = serve_http(0, ld.routes())
        base = f"http://127.0.0.1:{lsrv.server_address[1]}"
        html = urllib.request.urlopen(base + "/", timeout=5).read().decode()
        js = json.loads(urllib.request.urlopen(base + "/api/state", timeout=5).read())
        check("หน้า dashboard 1280×720 มี 4 ช่อง", "width:1280px" in html and html.count('class="p"') == 4)
        check("proxy /api/state", js.get("tag") == tag and js.get("smi") is not None)
        asrv.shutdown()
        js2 = json.loads(urllib.request.urlopen(base + "/api/state", timeout=8).read())
        check("agent หาย → STALE + ค่าล่าสุด", js2.get("stale") is True and js2.get("tag") == tag)
        lsrv.shutdown()

        print("finalize (gzip) + อ่าน .gz")
        big = serving / "big.jsonl"
        with open(big, "w") as f:
            line = json.dumps(rows[0]) + "\n"
            for _ in range(GZIP_LIMIT // len(line) + 10):
                f.write(line)
        cmd_finalize(argparse.Namespace(results=str(res), force=False))
        check("ไฟล์ > 50 MB ถูก gzip และลบต้นฉบับ", (serving / "big.jsonl.gz").exists() and not big.exists())
        check("อ่าน .gz ได้", len(read_jsonl(big)) > 1000)
        check("loadgen_raw (เล็ก) ไม่ถูก gzip", raw.exists())
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    print(f"selftest: {ok} passed, {fail} failed", flush=True)
    sys.exit(1 if fail else 0)


# ---------------------------------------------------------------- CLI
def main() -> None:
    ap = argparse.ArgumentParser(description="SiteGate B11 · eval · loadgen · failover · Live Training Dashboard",
                                 formatter_class=argparse.RawDescriptionHelpFormatter, epilog=__doc__)
    sub = ap.add_subparsers(dest="cmd", required=True)

    def common(p, phase=None, hidden=True):
        p.add_argument("--tag", default=None, help="ป้ายเครื่อง (ค่าตั้งต้น env TAG/STUDENT_TAG หรือ hw-21a-49ym0p)")
        p.add_argument("--nonce", default=None, help="nonce 12 ตัว (ค่าตั้งต้น env NONCE)")
        p.add_argument("--results", default=str(HOME / "hw/results"))
        if phase:
            p.add_argument("--phase-file", default=str(HOME / "hw/PHASE"))
            p.add_argument("--set-phase", action="store_true", help=f"เขียน '{phase}' ลง ~/hw/PHASE ก่อนเริ่ม")
        if hidden:
            p.add_argument("--hidden-dir", default=str(HOME / "hidden_eval"))
            p.add_argument("--manifest", default=None, help="ค่าตั้งต้น <hidden-dir>/manifest.csv")
            p.add_argument("--url", default=DEFAULT_URL)
            p.add_argument("--allow-any-url", action="store_true", help="ทดสอบโหมดจำลองเท่านั้น")

    p = sub.add_parser("eval", help="C2 · ชุดวัดผลลับ → baseline_predictions.jsonl / predictions.jsonl")
    common(p, "eval")
    p.add_argument("--model", required=True, choices=["baseline", "trained"])
    p.add_argument("--train-config", default=None, help="ค่าตั้งต้น <results>/train/train-config.json")
    p.add_argument("--force", action="store_true")
    p.set_defaults(fn=cmd_eval)

    p = sub.add_parser("load", help="C3 · closed-loop ขั้น N ของแทร็ก A → loadgen_raw.jsonl + summary.json")
    common(p, "load")
    p.add_argument("--config", required=True, choices=["c1", "c2", "c3"])
    p.add_argument("--levels", default=None, help="ค่าตั้งต้น 1,2,4,8,16,32,48,64,96,128,192,256")
    p.add_argument("--resume", action="store_true", help="รันต่อจากขั้นแรกที่ยังไม่มี run 1")
    p.add_argument("--cluster", action="store_true", help="เรียก ai/serve/cluster.sh start <config> ก่อน + คัดลอก nginx conf")
    p.set_defaults(fn=cmd_load)

    p = sub.add_parser("failover", help="C4 · 90s · หยุดกลุ่ม GPU 1 (82xx) ที่วินาทีที่ 30")
    common(p, "failover")
    p.add_argument("--users", type=int, default=None, help="ค่าตั้งต้น N_f = max(1, ⌊ความจุ c3 × 0.5⌋)")
    p.add_argument("--stop-cmd", default=None, help="คำสั่ง shell แทนการ kill <pid> ของ worker 82xx")
    p.add_argument("--restart-cmd", default=None, help="คำสั่ง shell แทนการเปิด worker เดิมกลับ")
    p.add_argument("--no-restart", action="store_true")
    p.add_argument("--force", action="store_true")
    p.set_defaults(fn=cmd_failover)

    p = sub.add_parser("summary", help="คำนวณ summary.json ใหม่จาก loadgen_raw.jsonl (--check = เทียบแบบ K10)")
    common(p, None, hidden=False)
    p.add_argument("--check", action="store_true")
    p.set_defaults(fn=cmd_summary)

    p = sub.add_parser("dashboard-agent", help="บนเครื่องที่เช่า: JSON ของ nvidia-smi + ล็อกเทรน + ความคืบหน้า eval")
    common(p, None, hidden=False)
    p.add_argument("--port", type=int, default=8765)
    p.add_argument("--evidence", default=str(HOME / "evidence"))
    p.add_argument("--phase-file", default=str(HOME / "hw/PHASE"))
    p.add_argument("--manifest", default=None, help="ค่าตั้งต้น <results>/quality/manifest.csv")
    p.set_defaults(fn=cmd_dashboard_agent)

    p = sub.add_parser("dashboard", help="บนเครื่องเรา: หน้า 1280×720 + จับภาพทุก 20s + scp ขึ้นเครื่องที่เช่า")
    p.add_argument("--agent", default="http://127.0.0.1:18765", help="dashboard-agent ผ่าน SSH tunnel")
    p.add_argument("--port", type=int, default=8766)
    p.add_argument("--capture", action="store_true")
    p.add_argument("--interval", type=float, default=FRAME_INTERVAL_S)
    p.add_argument("--frames-dir", default="./timelapse-frames")
    p.add_argument("--storage-state", default=None, help="Playwright storage state ของ Vast.ai (นอก repository)")
    p.add_argument("--vast-every", type=float, default=60.0)
    p.add_argument("--label", default=None, help="ป้ายเครื่องที่ต้องเห็นในหน้า Instances")
    p.add_argument("--blur-selector", default=None, help="CSS selector เพิ่มเติมที่ต้องเบลอ")
    p.add_argument("--ssh-target", default=None, help="root@<host>")
    p.add_argument("--ssh-port", type=int, default=None)
    p.add_argument("--ssh-key", default=None)
    p.add_argument("--remote-frames", default="~/evidence/evidence/live/timelapse/frames")
    p.set_defaults(fn=cmd_dashboard)

    p = sub.add_parser("video", help="รวม frames เป็น train.mp4 / eval.mp4 (1 fps · ≤ 10 MB)")
    p.add_argument("--timelapse", default=str(HOME / "evidence/evidence/live/timelapse"))
    p.set_defaults(fn=cmd_video)

    p = sub.add_parser("finalize", help="gzip ไฟล์ผล/ล็อกที่ใหญ่เกิน 50 MB (หลังหยุด NGINX)")
    p.add_argument("--results", default=str(HOME / "hw/results"))
    p.add_argument("--force", action="store_true")
    p.set_defaults(fn=cmd_finalize)

    p = sub.add_parser("stop-recorder", help="kill <pid> (SIGTERM) แล้วรอ 'exit on signal ... final_push=ok'")
    p.add_argument("--pid", type=int, default=None)
    p.add_argument("--log", default=str(HOME / "recorder.log"))
    p.add_argument("--timeout", type=float, default=900)
    p.set_defaults(fn=cmd_stop_recorder)

    p = sub.add_parser("selftest", help="ทดสอบตัวเองกับ server จำลอง")
    p.set_defaults(fn=cmd_selftest)

    args = ap.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
