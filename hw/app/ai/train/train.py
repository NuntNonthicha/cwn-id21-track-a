#!/usr/bin/env python3
"""SiteGate · ระยะ M (M1–M3) · เตรียมข้อมูล + เทรน YOLO11s + วัด Validation

โจทย์ 7 (แทร็ก A) · problems/07_sitegate.md หัวข้อ 2, 3, 6 · README โจทย์กลาง ระยะ M

คำสั่งย่อย (รันบนเครื่องที่เช่า ตามลำดับ phase ของ recorder):

  phase setup : python train.py prepare      # ดาวน์โหลด construction-site-safety v28 → split.json, DATA-CARD.md, data.yaml
  phase train : python train.py train        # fine-tune yolo11s.pt · baseline.pt จบ epoch 3 · หยุดเองก่อน 40 นาที
  phase eval  : python train.py eval-val     # baseline + trained บน validation 114 ภาพ → val_predictions.jsonl
  ทดสอบ CPU   : python train.py smoke        # ข้อมูลสังเคราะห์ชุดเล็ก · 1 epoch บน CPU · ทุกไฟล์ผลครบ

ค่าจากสภาพแวดล้อม:
  NONCE              nonce 12 ตัวของข้อนี้ (SEED = int(sha256(NONCE)[:8], 16))
  TAG / STUDENT_TAG  ป้ายเครื่อง ค่าตั้งต้น hw-21a-49ym0p (ต้องลงท้ายด้วย nonce[:6])
  ROBOFLOW_API_KEY   ใช้ดาวน์โหลด Dataset (ไม่พิมพ์ค่าลงล็อก)

ข้อห้ามที่สคริปต์บังคับ:
  * ไม่ใช้ Test Set: data yaml สำหรับเทรนอ้างแค่ train/ และ valid/ · สคริปต์ไม่อ่านไฟล์ใน test/ (นับจำนวนไฟล์อย่างเดียวเพื่อ DATA-CARD)
  * ยึดชื่อคลาส ไม่ยึดเลขคลาส: ทุกการแปลงคลาสผ่าน names ของ data.yaml / model.names
  * checkpoint และ conf_threshold เลือกจาก validation เท่านั้น
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import hashlib
import json
import math
import os
import random
import shutil
import sys
import time
import uuid
import zipfile
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

# ---------------------------------------------------------------- ค่าคงที่ของโจทย์
DEFAULT_TAG = "hw-21a-49ym0p"
BASE_MODEL = "yolo11s.pt"
# [กติกา T0] ตรึงรุ่น Ultralytics ให้ตรงกันทั้งเครื่องเช่า (train + serving) · เปลี่ยนได้ด้วย ULTRALYTICS_PIN
ULTRALYTICS_PIN = os.environ.get("ULTRALYTICS_PIN", "8.3.253")
RF_WORKSPACE = "roboflow-universe-projects"
RF_PROJECT = "construction-site-safety"
RF_VERSION = 28
EXPECT_TRAIN = 2605
EXPECT_VAL = 114
EXPECT_TEST = 82
BASELINE_EPOCH = 3            # นับ epoch แรกเป็น 1
MIN_EPOCHS = 10
TIME_BUDGET_MIN = 40.0        # หยุดเองก่อน 40 นาที (เพดานโจทย์ 60)
ANSWER_CLASSES = {"P": "Person", "NH": "NO-Hardhat", "NM": "NO-Mask", "NV": "NO-Safety Vest"}
RAW_MIN_CONF = 0.10           # raw.boxes เก็บทุกกรอบ conf ≥ 0.10
CONF_GRID = [round(0.10 + 0.05 * i, 2) for i in range(17)]   # 0.10 … 0.90
IMG_EXT = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}

TRAIN_LOG_COLS = ["tag", "ts_utc", "step", "epoch", "train_loss", "lr", "gpu_mem_mb"]
VAL_LOG_COLS = ["tag", "ts_utc", "epoch", "step", "val_loss", "val_metric"]


# ---------------------------------------------------------------- ตัวช่วยทั่วไป
def utc_now() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def log(msg: str) -> None:
    print(f"[train.py {utc_now()}] {msg}", flush=True)


def die(msg: str, code: int = 2) -> None:
    print(f"[train.py] ERROR: {msg}", file=sys.stderr, flush=True)
    sys.exit(code)


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def seed_from_nonce(nonce: str) -> int:
    return int(hashlib.sha256(nonce.encode()).hexdigest()[:8], 16)


def round_half_up(x: float, nd: int) -> float:
    q = Decimal(1).scaleb(-nd)
    return float(Decimal(str(x)).quantize(q, rounding=ROUND_HALF_UP))


def write_json(p: Path, obj) -> None:
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(p.suffix + ".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(p)


def resolve_identity(args) -> tuple[str, str, int]:
    """คืน (tag, nonce, seed) และตรวจว่า tag ลงท้ายด้วย nonce[:6]"""
    tag = args.tag or os.environ.get("TAG") or os.environ.get("STUDENT_TAG") or DEFAULT_TAG
    nonce = args.nonce or os.environ.get("NONCE", "")
    if not nonce:
        if getattr(args, "smoke", False):
            nonce = "smoketest000"
        else:
            die("ต้องตั้ง NONCE (env หรือ --nonce) · SEED คิดจาก nonce ของข้อนี้")
    if len(nonce) != 12 or not nonce.isalnum() or nonce.lower() != nonce:
        die("NONCE ต้องเป็น a–z/0–9 จำนวน 12 ตัว")
    if not getattr(args, "smoke", False) and not tag.endswith("-" + nonce[:6]):
        die(f"tag {tag!r} ไม่ลงท้ายด้วย nonce[:6] ของ NONCE ที่ให้มา · ตรวจ TAG/NONCE อีกครั้ง")
    return tag, nonce, seed_from_nonce(nonce)


def check_disk(paths: list[Path], need_gb: float) -> None:
    for p in paths:
        p.mkdir(parents=True, exist_ok=True)
        free = shutil.disk_usage(p).free / 1024**3
        log(f"disk free at {p}: {free:.1f} GB (ต้องการ ≥ {need_gb} GB)")
        if free < need_gb:
            die(f"พื้นที่ดิสก์ไม่พอที่ {p}: เหลือ {free:.1f} GB < {need_gb} GB")


def check_versions(allow_mismatch: bool) -> dict:
    try:
        import ultralytics
        import torch
    except ImportError as e:
        die(f"ยังไม่ได้ติดตั้งไลบรารี ({e}) · pip install ultralytics=={ULTRALYTICS_PIN}")
    info = {"ultralytics": ultralytics.__version__, "torch": torch.__version__,
            "cuda": torch.version.cuda, "python": sys.version.split()[0]}
    if ultralytics.__version__ != ULTRALYTICS_PIN:
        msg = (f"ultralytics {ultralytics.__version__} ≠ รุ่นที่ตรึงไว้ {ULTRALYTICS_PIN} · "
               f"pip install ultralytics=={ULTRALYTICS_PIN} (ต้องตรงกับ serving)")
        if allow_mismatch:
            log("WARN " + msg)
        else:
            die(msg)
    log(f"versions: {info}")
    return info


def check_phase(phase_file: str | None, expected: str, set_phase: bool) -> None:
    if not phase_file:
        return
    p = Path(phase_file).expanduser()
    if set_phase:
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(expected + "\n")
        log(f"PHASE → {expected}")
        return
    if p.exists():
        cur = p.read_text().strip()
        if cur != expected:
            log(f"WARN ~/hw/PHASE = {cur!r} แต่คำสั่งนี้ควรรันในช่วง {expected!r} (echo {expected} > {p})")


# ---------------------------------------------------------------- dataset
def load_names(data_yaml: Path) -> list[str]:
    import yaml
    d = yaml.safe_load(data_yaml.read_text(encoding="utf-8"))
    names = d["names"]
    if isinstance(names, dict):
        names = [names[k] for k in sorted(names, key=int)]
    names = [str(n) for n in names]
    missing = [n for n in ANSWER_CLASSES.values() if n not in names]
    if missing:
        die(f"data.yaml ไม่มีคลาส {missing} · names = {names}")
    return names


def list_images(d: Path) -> list[Path]:
    return sorted(p for p in d.iterdir() if p.suffix.lower() in IMG_EXT) if d.is_dir() else []


def read_label_names(label_file: Path, names: list[str]) -> list[str]:
    out = []
    if label_file.exists():
        for line in label_file.read_text().splitlines():
            parts = line.split()
            if parts:
                out.append(names[int(float(parts[0]))])
    return out


def truth_answer(label_file: Path, names: list[str]) -> dict:
    cls = read_label_names(label_file, names)
    return {k: sum(1 for c in cls if c == v) for k, v in ANSWER_CLASSES.items()}


def safe_extract(zf: zipfile.ZipFile, dest: Path) -> None:
    root = dest.resolve()
    for m in zf.infolist():
        target = (dest / m.filename).resolve()
        if root != target and root not in target.parents:
            die(f"zip มี path ผิดปกติ: {m.filename}")
    zf.extractall(dest)


def roboflow_download(dest: Path, fmt: str) -> Path:
    """ดาวน์โหลด construction-site-safety v28 รูปแบบ YOLO ผ่าน Roboflow REST API"""
    import requests  # มากับ ultralytics
    key = os.environ.get("ROBOFLOW_API_KEY")
    if not key:
        die("ต้องตั้ง ROBOFLOW_API_KEY (หรือใช้ --dataset-dir ชี้ไปยังโฟลเดอร์ที่ดาวน์โหลดไว้แล้ว)")
    link = None
    for f in [fmt, "yolov8"]:
        url = f"https://api.roboflow.com/{RF_WORKSPACE}/{RF_PROJECT}/{RF_VERSION}/{f}"
        for attempt in range(30):          # export อาจยังไม่พร้อม รอเป็นช่วง ๆ
            r = requests.get(url, params={"api_key": key}, timeout=60)
            if r.status_code != 200:
                log(f"roboflow {f}: HTTP {r.status_code}")
                break
            link = (r.json().get("export") or {}).get("link")
            if link:
                break
            log(f"roboflow {f}: export ยังไม่พร้อม รอ 10 วินาที ({attempt + 1}/30)")
            time.sleep(10)
        if link:
            log(f"roboflow export format = {f}")
            break
    if not link:
        die("ขอ link ดาวน์โหลดจาก Roboflow ไม่สำเร็จ (ตรวจ API key / สิทธิ์ / เครือข่าย)")
    dl_dir = dest.parent / (dest.name + ".download")
    shutil.rmtree(dl_dir, ignore_errors=True)
    dl_dir.mkdir(parents=True)
    zpath = dl_dir / "dataset.zip"
    with requests.get(link, stream=True, timeout=600) as r:
        r.raise_for_status()
        with open(zpath, "wb") as f:
            for chunk in r.iter_content(1 << 20):
                f.write(chunk)
    log(f"zip {zpath.stat().st_size / 1e6:.1f} MB sha256={sha256_file(zpath)}")
    tmp = dest.parent / (dest.name + ".extract")
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir(parents=True)
    with zipfile.ZipFile(zpath) as zf:
        safe_extract(zf, tmp)
    # หาโฟลเดอร์ที่มี data.yaml (zip ของ Roboflow ปกติอยู่ที่ราก)
    cands = sorted(tmp.rglob("data.yaml"), key=lambda p: len(p.parts))
    if not cands:
        die("ใน zip ไม่มี data.yaml")
    shutil.rmtree(dest, ignore_errors=True)
    shutil.move(str(cands[0].parent), str(dest))
    shutil.rmtree(tmp, ignore_errors=True)
    shutil.rmtree(dl_dir, ignore_errors=True)
    return dest


def dataset_layout(root: Path) -> dict:
    lay = {"root": root, "data_yaml": root / "data.yaml"}
    for split, folder in [("train", "train"), ("val", "valid"), ("test", "test")]:
        lay[split] = {"images": root / folder / "images", "labels": root / folder / "labels"}
    return lay


def build_train_yaml(lay: dict, names: list[str], out: Path) -> Path:
    """data yaml สำหรับเทรน: อ้างเฉพาะ train/ และ valid/ (ไม่มี key test)"""
    import yaml
    d = {"path": str(lay["root"].resolve()), "train": "train/images", "val": "valid/images",
         "nc": len(names), "names": {i: n for i, n in enumerate(names)}}
    out.write_text(yaml.safe_dump(d, allow_unicode=True, sort_keys=False), encoding="utf-8")
    return out


def class_stats(images: list[Path], label_dir: Path, names: list[str]) -> dict:
    boxes = {n: 0 for n in names}
    imgs = {n: 0 for n in names}
    empty = 0
    for p in images:
        cls = read_label_names(label_dir / (p.stem + ".txt"), names)
        if not cls:
            empty += 1
        for n in cls:
            boxes[n] += 1
        for n in set(cls):
            imgs[n] += 1
    return {"boxes": boxes, "images": imgs, "empty": empty, "n": len(images)}


# ---------------------------------------------------------------- M1 · prepare
def cmd_prepare(args) -> dict:
    tag, nonce, seed = resolve_identity(args)
    res, work = Path(args.results).expanduser().resolve(), Path(args.work).expanduser().resolve()
    check_phase(args.phase_file, "setup", args.set_phase)
    check_disk([work, res], args.min_free_gb)
    if args.dataset_dir:
        root = Path(args.dataset_dir).expanduser()
        log(f"ใช้ Dataset ที่มีอยู่: {root}")
    else:
        root = work / f"{RF_PROJECT}-v{RF_VERSION}"
        if (root / "data.yaml").exists() and not args.redownload:
            log(f"พบ Dataset เดิมที่ {root} (ใช้ --redownload เพื่อโหลดใหม่)")
        else:
            roboflow_download(root, args.rf_format)
    lay = dataset_layout(root)
    if not lay["data_yaml"].exists():
        die(f"ไม่พบ {lay['data_yaml']}")
    names = load_names(lay["data_yaml"])
    tr = list_images(lay["train"]["images"])
    va = list_images(lay["val"]["images"])
    n_test = len(list_images(lay["test"]["images"]))   # นับไฟล์อย่างเดียว ไม่อ่านเนื้อหา
    log(f"train={len(tr)} val={len(va)} test(ไม่ใช้)={n_test}")
    if len(tr) != args.expect_train or len(va) != args.expect_val:
        die(f"จำนวนไม่ตรงโจทย์: train {len(tr)}/{args.expect_train} · val {len(va)}/{args.expect_val}")
    ids_tr, ids_va = [p.stem for p in tr], [p.stem for p in va]
    if len(set(ids_tr)) != len(ids_tr) or len(set(ids_va)) != len(ids_va) or set(ids_tr) & set(ids_va):
        die("id (ชื่อไฟล์) ซ้ำภายในหรือข้ามชุด train/val")

    res.mkdir(parents=True, exist_ok=True)
    split = {"train": [{"id": p.stem, "sha256": sha256_file(p)} for p in tr],
             "val": [{"id": p.stem, "sha256": sha256_file(p)} for p in va]}
    write_json(res / "split.json", split)
    shutil.copyfile(lay["data_yaml"], res / "data.yaml")
    ty = build_train_yaml(lay, names, work / "sitegate-data.yaml")
    write_json(work / "dataset.json", {"root": str(root.resolve()), "train_yaml": str(ty)})

    st_tr = class_stats(tr, lay["train"]["labels"], names)
    st_va = class_stats(va, lay["val"]["labels"], names)
    nh_pos = st_va["images"]["NO-Hardhat"]
    used = {v: k for k, v in ANSWER_CLASSES.items()}
    rows = "\n".join(
        f"| {i} | `{n}` | {used.get(n, '—')} | {st_tr['boxes'][n]:,} | {st_tr['images'][n]:,} | "
        f"{st_va['boxes'][n]:,} | {st_va['images'][n]:,} |" for i, n in enumerate(names))
    card = f"""# DATA-CARD · SiteGate (โจทย์ 7 · แทร็ก A)

| เรื่อง | ค่า |
|---|---|
| tag | `{tag}` |
| Dataset | [`{RF_PROJECT}`](https://universe.roboflow.com/{RF_WORKSPACE}/{RF_PROJECT}) รุ่น {RF_VERSION} · Roboflow Universe · CC BY 4.0 |
| รูปแบบ | YOLO (txt ต่อภาพ: `cls cx cy w h` normalized) · ภาพ JPG 640 × 640 |
| sha256 ของ `data.yaml` | `{sha256_file(lay['data_yaml'])}` |
| สร้างเมื่อ (UTC) | {utc_now()} |
| SEED | {seed} (`int(sha256(NONCE)[:8], 16)`) · ใช้ทั้งการเทรน · การแบ่งใช้ split ของ Dataset ตามโจทย์ |

## จำนวนรายการ

| ชุด | ภาพ | กรอบรวม | ภาพที่ไม่มีกรอบ | ใช้ทำอะไร |
|---|---:|---:|---:|---|
| train (`train/`) | **{st_tr['n']:,}** | {sum(st_tr['boxes'].values()):,} | {st_tr['empty']:,} | เทรนทั้งหมด (ภาพตัดต่อแบบ Mosaic มาจาก Roboflow) |
| validation (`valid/`) | **{st_va['n']:,}** | {sum(st_va['boxes'].values()):,} | {st_va['empty']:,} | เลือก checkpoint และ `conf_threshold` · วัด M3 |
| test (`test/`) | {n_test} | — | — | **ไม่ใช้** (ไม่อยู่ใน data yaml ของการเทรน · สคริปต์ไม่อ่านภาพหรือเฉลย) |

รายการ `id` (ชื่อไฟล์ไม่รวมนามสกุล) และ sha256 ของภาพทุกภาพอยู่ใน `split.json`

## การกระจายตามคลาส (ยึดชื่อคลาส)

| เลขคลาส | ชื่อคลาส | ค่าในโจทย์ | train กรอบ | train ภาพ | val กรอบ | val ภาพ |
|---:|---|---|---:|---:|---:|---:|
{rows}

## ข้อสังเกตสำหรับการวัดผล

- ภาพบวกจริงของ `f1_no_hardhat` บน validation (ภาพที่มี `NO-Hardhat` ≥ 1 กรอบ) = **{nh_pos} จาก {st_va['n']} ภาพ**
  ช่วงความไม่แน่นอนของ recall บนภาพบวก {nh_pos} ภาพจึงกว้าง (1 ภาพ ≈ {100 / max(nh_pos, 1):.1f} จุดเปอร์เซ็นต์)
- การแปลงคลาส → `P` `NH` `NM` `NV` ใช้ **ชื่อคลาส** จาก `data.yaml` ไม่ใช้เลขคลาส
- เทรนครบ 10 คลาสตาม `data.yaml`
"""
    (res / "DATA-CARD.md").write_text(card, encoding="utf-8")
    log(f"เขียน split.json · data.yaml · DATA-CARD.md ที่ {res} · NH-positive val = {nh_pos}")
    return {"root": root, "train_yaml": ty, "names": names}


# ---------------------------------------------------------------- inference + metrics (ใช้ทั้ง train และ eval-val)

def pick_device(arg):
    """GPU 0 by default. Never fall back to CPU silently: on the rented box that burns the budget and fails K4."""
    import torch
    if arg is not None:
        return arg
    if torch.cuda.is_available():
        return "0"
    if os.environ.get("ALLOW_CPU") == "1":
        return "cpu"
    raise SystemExit("no CUDA GPU visible (torch.cuda.is_available() is False) - fix torch/driver, "
                     "or pass --device cpu / ALLOW_CPU=1 for a CPU smoke run")

def predict_raw(model, img: Path, imgsz: int, device) -> list[dict]:
    r = model.predict(source=str(img), imgsz=imgsz, conf=RAW_MIN_CONF, device=device, verbose=False)[0]
    return boxes_of(r)


def boxes_of(r) -> list[dict]:
    """ultralytics Results → raw.boxes (ใช้ร่วมกับ ai/serve/main.py ให้รูปแบบตรงกันทุกที่)"""
    names = r.names
    out = []
    if r.boxes is not None and len(r.boxes):
        for c, cf, xy in zip(r.boxes.cls.tolist(), r.boxes.conf.tolist(), r.boxes.xyxy.tolist()):
            conf = round(float(cf), 4)
            if conf < RAW_MIN_CONF:
                continue
            out.append({"cls": names[int(c)], "conf": conf, "xyxy": [int(round(v)) for v in xy]})
    out.sort(key=lambda b: -b["conf"])
    return out


def answer_from_raw(boxes: list[dict], thr: float) -> dict:
    return {k: sum(1 for b in boxes if b["cls"] == v and b["conf"] >= thr) for k, v in ANSWER_CLASSES.items()}


def status_of(a: dict | None) -> str | None:
    """R1–R4 + G7 (INVALID > ALERT > WARN > OK)"""
    if a is None:
        return None
    P, NH, NM, NV = a["P"], a["NH"], a["NM"], a["NV"]
    if P == 0 or P >= 16:
        return "INVALID"
    if NH >= 1 or NM >= 2 or (NV >= 1 and NV * 100 > 50 * P):
        return "ALERT"
    if NM == 1 or (NV >= 1 and NV * 100 <= 50 * P):
        return "WARN"
    return "OK"


def metrics(pairs: list[tuple[dict | None, dict]]) -> dict:
    """pairs = [(answer หรือ None, truth)] · สูตรหัวข้อ 6 ของโจทย์"""
    tp = fp = fn = agree = 0
    for ans, tru in pairs:
        pos = tru["NH"] >= 1
        pred = ans is not None and ans["NH"] >= 1
        tp += pos and pred
        fp += (not pos) and pred
        fn += pos and not pred
        agree += status_of(ans) == status_of(tru)
    n = len(pairs)
    return {
        "n": n, "positives": tp + fn, "tp": tp, "fp": fp, "fn": fn,
        "recall_no_hardhat": round_half_up(tp / (tp + fn), 3) if tp + fn else 0.0,
        "precision_no_hardhat": round_half_up(tp / (tp + fp), 3) if tp + fp else 0.0,
        "f1_no_hardhat": round_half_up(2 * tp / (2 * tp + fp + fn), 3) if 2 * tp + fp + fn else 0.0,
        "status_agreement": round_half_up(agree / n * 100, 1) if n else 0.0,
    }


def val_items(dataset_root: Path, split_json: Path) -> list[tuple[str, Path, Path]]:
    lay = dataset_layout(dataset_root)
    by_stem = {p.stem: p for p in list_images(lay["val"]["images"])}
    items = []
    for it in json.loads(split_json.read_text())["val"]:
        p = by_stem.get(it["id"])
        if p is None:
            die(f"ไม่พบภาพ val id={it['id']}")
        items.append((it["id"], p, lay["val"]["labels"] / (p.stem + ".txt")))
    return items


def sweep(raws: dict, truths: dict) -> list[dict]:
    table = []
    for thr in CONF_GRID:
        m = metrics([(answer_from_raw(raws[i], thr), truths[i]) for i in raws])
        table.append({"conf_threshold": thr, **m})
    return table


def pick_threshold(table: list[dict]) -> dict:
    # f1_no_hardhat สูงสุด → status_agreement สูงสุด → ใกล้ 0.30 (กลาง ๆ ไม่สุดโต่ง)
    return max(table, key=lambda r: (r["f1_no_hardhat"], r["status_agreement"], -abs(r["conf_threshold"] - 0.30)))


# ---------------------------------------------------------------- M2 · train
class StepLogger:
    """เขียน train-log.csv (1 แถว/optimizer step) และ val-log.csv (1 แถว/epoch) ขณะเทรน"""

    def __init__(self, res: Path, tag: str, baseline_epoch: int, weights_dir: Path, min_epochs: int = MIN_EPOCHS):
        self.tag = tag
        self.min_epochs = min_epochs
        self.baseline_epoch = baseline_epoch
        self.weights_dir = weights_dir
        self.step = 0
        self.pending: list[float] = []
        self.stepped = False
        self.logged_epochs: set[int] = set()
        self.epoch_hist: list[dict] = []
        self.baseline_saved = False
        self.tf = open(res / "train-log.csv", "w", newline="", encoding="utf-8")
        self.vf = open(res / "val-log.csv", "w", newline="", encoding="utf-8")
        self.tw, self.vw = csv.writer(self.tf), csv.writer(self.vf)
        self.tw.writerow(TRAIN_LOG_COLS)
        self.vw.writerow(VAL_LOG_COLS)
        self.tf.flush()
        self.vf.flush()

    @staticmethod
    def _loss(tr) -> float:
        li = tr.loss_items
        return float(li.sum().item()) if hasattr(li, "sum") else float(li)

    @staticmethod
    def _lr(tr) -> float:
        groups = tr.optimizer.param_groups
        for g in groups:                      # กลุ่ม weight ที่มี decay = lr หลัก
            if g.get("weight_decay", 0) > 0:
                return float(g["lr"])
        return float(groups[0]["lr"])

    @staticmethod
    def _mem() -> float:
        import torch
        return round(torch.cuda.memory_reserved() / 2**20, 1) if torch.cuda.is_available() else 0.0

    # --- callbacks
    def on_train_start(self, tr):
        orig = tr.optimizer_step

        def wrapped(*a, **k):
            out = orig(*a, **k)
            self.pending.append(self._loss(tr))
            self.step += 1
            self.stepped = True
            loss = sum(self.pending) / len(self.pending)
            self.pending = []
            self.tw.writerow([self.tag, utc_now(), self.step, tr.epoch + 1, f"{loss:.6f}",
                              f"{self._lr(tr):.8f}", self._mem()])
            self.tf.flush()
            return out

        tr.optimizer_step = wrapped

    def on_train_batch_start(self, tr):
        self.stepped = False

    def on_train_batch_end(self, tr):
        if not self.stepped:                  # gradient accumulation: เก็บ loss ไว้รวมกับ step ถัดไป
            self.pending.append(self._loss(tr))

    def on_model_save(self, tr):
        ep = tr.epoch + 1
        if ep == self.baseline_epoch and not self.baseline_saved:
            from ultralytics.utils.torch_utils import strip_optimizer
            dst = self.weights_dir / "baseline.pt"
            self.weights_dir.mkdir(parents=True, exist_ok=True)
            tmp = self.weights_dir / "baseline.tmp.pt"
            shutil.copyfile(tr.last, tmp)
            strip_optimizer(tmp, str(dst))
            tmp.unlink(missing_ok=True)
            self.baseline_saved = True
            log(f"baseline.pt บันทึกเมื่อจบ epoch {ep} → {dst}")

    def on_fit_epoch_end(self, tr):
        ep = tr.epoch + 1
        if ep in self.logged_epochs or not tr.metrics:     # final_eval เรียกซ้ำ → ข้าม
            return
        m = tr.metrics
        vl = sum(float(m.get(k, 0.0)) for k in m if k.startswith("val/") and k.endswith("_loss"))
        map50 = float(m.get("metrics/mAP50(B)", 0.0))
        tl = None
        if tr.tloss is not None:
            tl = float(tr.tloss.sum().item()) if hasattr(tr.tloss, "sum") else float(tr.tloss)
        self.vw.writerow([self.tag, utc_now(), ep, self.step, f"{vl:.6f}", f"{map50:.6f}"])
        self.vf.flush()
        self.logged_epochs.add(ep)
        self.epoch_hist.append({"epoch": ep, "step": self.step, "train_loss": tl, "val_loss": vl,
                                "mAP50": map50, "fitness": float(tr.fitness or 0.0),
                                "planned_epochs": int(tr.epochs)})
        log(f"epoch {ep}/{tr.epochs} train_loss={tl} val_loss={vl:.4f} mAP50={map50:.4f}")
        # โหมด time ของ ultralytics คำนวณจำนวน epoch ใหม่จากเวลาเฉลี่ยต่อ epoch (ก่อน callback นี้)
        if ep == 1 and int(tr.epochs) < self.min_epochs:
            log(f"WARN งบเวลาพอแค่ประมาณ {tr.epochs} epoch < {self.min_epochs} ที่โจทย์กำหนด · "
                f"หยุดแล้วรันใหม่ด้วย --imgsz เล็กลง / --cache ram / --batch ที่เหมาะกับ GPU")

    def close(self):
        self.tf.close()
        self.vf.close()


def plot_curves(res: Path, hist: list[dict], baseline_epoch: int, best_epoch: int | None, tag: str) -> None:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    steps, losses = [], []
    with open(res / "train-log.csv", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            steps.append(int(r["step"]))
            losses.append(float(r["train_loss"]))
    BLUE, BLUE_LIGHT, ORANGE = "#257de0", "#9dc8f7", "#f47230"
    INK, INK2, GRID = "#1f1f1f", "#6b6b6b", "#e6e6e6"
    fig, (a1, a2) = plt.subplots(1, 2, figsize=(12.8, 4.8), dpi=100)
    for ax in (a1, a2):
        ax.set_facecolor("white")
        ax.grid(True, color=GRID, linewidth=0.8)
        for s in ("top", "right"):
            ax.spines[s].set_visible(False)
        for s in ("left", "bottom"):
            ax.spines[s].set_color("#bdbdbd")
        ax.tick_params(colors=INK2)
    # ซ้าย: loss (แกน x = optimizer step)
    if steps:
        a1.plot(steps, losses, color=BLUE_LIGHT, linewidth=1, label="train loss (per step)")
        k = max(1, len(losses) // 50)
        sm = [sum(losses[max(0, i - k + 1):i + 1]) / len(losses[max(0, i - k + 1):i + 1]) for i in range(len(losses))]
        a1.plot(steps, sm, color=BLUE, linewidth=2, label=f"train loss (moving avg {k})")
    if hist:
        a1.plot([h["step"] for h in hist], [h["val_loss"] for h in hist], color=ORANGE, linewidth=2,
                marker="o", markersize=5, markeredgecolor="white", markeredgewidth=1.5, label="val loss (per epoch)")
    a1.set_title("Loss (box + cls + dfl)", color=INK, loc="left")
    a1.set_xlabel("optimizer step", color=INK2)
    a1.legend(frameon=False, labelcolor=INK)
    # ขวา: mAP50 บน validation
    if hist:
        ep = [h["epoch"] for h in hist]
        mp = [h["mAP50"] for h in hist]
        a2.plot(ep, mp, color=BLUE, linewidth=2, marker="o", markersize=5,
                markeredgecolor="white", markeredgewidth=1.5)
        ymax = max(mp) if mp else 1
        for e, lab in [(baseline_epoch, "baseline.pt"), (best_epoch, "selected")]:
            if e:
                a2.axvline(e, color=INK2, linestyle="--", linewidth=1)
                a2.text(e, ymax * 1.02, f" {lab} (ep {e})", color=INK2, fontsize=9, va="bottom")
        a2.set_ylim(0, max(ymax * 1.15, 0.05))
    a2.set_title("Validation mAP50 (per epoch)", color=INK, loc="left")
    a2.set_xlabel("epoch", color=INK2)
    fig.suptitle(f"SiteGate · YOLO11s fine-tune · {tag}", color=INK, x=0.01, ha="left")
    fig.tight_layout()
    fig.savefig(res / "curves.png", facecolor="white")
    plt.close(fig)


def cmd_train(args) -> None:
    t_script = time.time()
    tag, nonce, seed = resolve_identity(args)
    res, work = Path(args.results).expanduser().resolve(), Path(args.work).expanduser().resolve()
    check_phase(args.phase_file, "train", args.set_phase)
    vers = check_versions(args.allow_version_mismatch)
    check_disk([work, res], args.min_free_gb)
    ds_info = work / "dataset.json"
    if not ds_info.exists() or not (res / "split.json").exists():
        die("ยังไม่ได้รัน `train.py prepare` (ไม่พบ dataset.json / split.json)")
    ds = json.loads(ds_info.read_text())
    if args.epochs < MIN_EPOCHS and not args.smoke:
        die(f"โจทย์กำหนด ≥ {MIN_EPOCHS} epoch")

    # seed ทุกไลบรารี
    os.environ["PYTHONHASHSEED"] = str(seed)
    import numpy as np
    import torch
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)
    from ultralytics import YOLO

    device = pick_device(args.device)
    weights_dir = res / "weights"
    weights_dir.mkdir(parents=True, exist_ok=True)
    for stale in ("best.pt", "baseline.pt"):
        (weights_dir / stale).unlink(missing_ok=True)
    os.chdir(work)                            # ไฟล์ที่ ultralytics โหลดเพิ่ม (เช่น AMP check) อยู่ใน work/
    base_path = work / BASE_MODEL
    model = YOLO(str(base_path))              # ดาวน์โหลด yolo11s.pt (COCO) จาก Ultralytics ถ้ายังไม่มี
    base_sha = sha256_file(base_path) if base_path.exists() else None

    deadline = t_script + args.time_budget_min * 60
    train_hours = (deadline - time.time() - args.reserve_min * 60) / 3600
    if train_hours <= 0:
        die("งบเวลาไม่พอ")
    log(f"device={device} seed={seed} epochs(เริ่ม)={args.epochs} imgsz={args.imgsz} batch={args.batch} "
        f"งบเทรน={train_hours * 60:.1f} นาที (หยุดทั้งสคริปต์ภายใน {args.time_budget_min} นาที)")

    cfg_common = {
        "tag": tag, "base_model": BASE_MODEL, "method": "finetune", "seed": seed,
        "batch_size": args.batch, "learning_rate": args.lr0, "image_size": args.imgsz, "gpus": 1,
        "optimizer": args.optimizer, "time_budget_min": args.time_budget_min, "baseline_epoch": BASELINE_EPOCH if not args.smoke else args.baseline_epoch,
        "dataset": {"name": RF_PROJECT, "version": RF_VERSION, "train": args.expect_train, "val": args.expect_val,
                    "test_used": False},
        "versions": vers, "base_model_sha256": base_sha, "device": str(device),
    }
    write_json(res / "train-config.json", {**cfg_common, "epochs": None, "conf_threshold": None,
                                           "selected_checkpoint": None, "status": "running", "started_utc": utc_now()})

    lg = StepLogger(res, tag, args.baseline_epoch, weights_dir, 1 if args.smoke else MIN_EPOCHS)
    for ev in ("on_train_start", "on_train_batch_start", "on_train_batch_end", "on_model_save", "on_fit_epoch_end"):
        model.add_callback(ev, getattr(lg, ev))
    run_dir = work / "runs"
    t_train = time.time()
    try:
        model.train(
            data=ds["train_yaml"], epochs=args.epochs, time=train_hours, imgsz=args.imgsz, batch=args.batch,
            device=device, workers=args.workers, seed=seed, deterministic=True, optimizer=args.optimizer,
            lr0=args.lr0, patience=args.epochs * 10, project=str(run_dir), name="sitegate", exist_ok=True,
            pretrained=True, plots=not args.smoke, val=True, save=True, cache=args.cache, amp=not args.smoke,
            verbose=False,
        )
    finally:
        lg.close()
    train_seconds = round(time.time() - t_train, 1)
    epochs_done = max([h["epoch"] for h in lg.epoch_hist], default=0)
    log(f"เทรนจบ {epochs_done} epoch ใน {train_seconds / 60:.1f} นาที")

    wdir = run_dir / "sitegate" / "weights"
    if not lg.baseline_saved:
        log(f"WARN ไม่ได้บันทึก baseline.pt (เทรนไม่ถึง epoch {args.baseline_epoch})")

    # เลือก checkpoint + conf_threshold จาก validation เท่านั้น (best.pt ตาม fitness ของ ultralytics vs last.pt)
    names = load_names(Path(ds["root"]) / "data.yaml")
    items = val_items(Path(ds["root"]), res / "split.json")
    truths = {i: truth_answer(lbl, names) for i, _, lbl in items}
    best_fit_epoch = None
    if lg.epoch_hist:
        bf = max(h["fitness"] for h in lg.epoch_hist)
        best_fit_epoch = next(h["epoch"] for h in lg.epoch_hist if h["fitness"] == bf)
    cands = [("best.pt", wdir / "best.pt", best_fit_epoch), ("last.pt", wdir / "last.pt", epochs_done)]
    results = []
    for name, path, ep in cands:
        if not path.exists():
            continue
        if results and time.time() > deadline - 60:
            log(f"ใกล้หมดงบเวลา ข้ามการประเมิน {name}")
            break
        m = YOLO(str(path))
        raws = {i: predict_raw(m, img, args.imgsz, device) for i, img, _ in items}
        tab = sweep(raws, truths)
        pick = pick_threshold(tab)
        results.append({"checkpoint": name, "path": path, "epoch": ep, "pick": pick, "table": tab})
        log(f"{name} (epoch {ep}): f1_no_hardhat={pick['f1_no_hardhat']} @conf={pick['conf_threshold']}")
    if not results:
        die("ไม่พบ checkpoint ที่เทรนได้")
    chosen = max(results, key=lambda r: (r["pick"]["f1_no_hardhat"], r["pick"]["status_agreement"],
                                         r["checkpoint"] == "best.pt"))
    shutil.copyfile(chosen["path"], weights_dir / "best.pt")
    thr = chosen["pick"]["conf_threshold"]

    files = []
    for fn in ("best.pt", "baseline.pt"):
        p = weights_dir / fn
        if p.exists():
            files.append({"name": fn, "sha256": sha256_file(p), "bytes": p.stat().st_size})
    total_seconds = round(time.time() - t_script, 1)
    ok_epochs = epochs_done >= (1 if args.smoke else MIN_EPOCHS)
    cfg = {
        **cfg_common,
        "epochs": epochs_done,
        "epochs_requested": args.epochs,
        "conf_threshold": thr,
        "selected_checkpoint": f"{chosen['checkpoint']} (epoch {chosen['epoch']}) · เลือกด้วย f1_no_hardhat บน validation {len(items)} ภาพ",
        "selection": {
            "criterion": "max f1_no_hardhat → max status_agreement → |conf-0.30| น้อยสุด · validation เท่านั้น",
            "candidates": [{"checkpoint": r["checkpoint"], "epoch": r["epoch"], **r["pick"]} for r in results],
            "sweep_selected": chosen["table"],
        },
        "train_seconds": train_seconds,
        "script_seconds": total_seconds,
        "status": "done" if ok_epochs and lg.baseline_saved else "incomplete",
        "finished_utc": utc_now(),
    }
    write_json(res / "train-config.json", cfg)
    write_json(res / "model-card.json", {
        "tag": tag, "base_model": BASE_MODEL, "train_seconds": train_seconds, "best_epoch": chosen["epoch"],
        "files": files,
        "selected_checkpoint": chosen["checkpoint"], "conf_threshold": thr, "image_size": args.imgsz,
        "classes": names, "baseline": {"file": "baseline.pt", "epoch": args.baseline_epoch},
        "val_at_selection": {k: chosen["pick"][k] for k in
                             ("f1_no_hardhat", "precision_no_hardhat", "recall_no_hardhat", "status_agreement")},
        "ultralytics": vers["ultralytics"], "license": "AGPL-3.0 (Ultralytics) · data CC BY 4.0",
    })
    plot_curves(res, lg.epoch_hist, args.baseline_epoch, chosen["epoch"], tag)
    log(f"เสร็จ · epochs={epochs_done} conf_threshold={thr} · ใช้เวลาทั้งสคริปต์ {total_seconds / 60:.1f} นาที")
    if total_seconds > args.time_budget_min * 60:
        log(f"WARN เกินงบ {args.time_budget_min} นาที")
    if not ok_epochs or not lg.baseline_saved:
        die(f"เทรนไม่ครบเกณฑ์ (epochs={epochs_done}, baseline={lg.baseline_saved})", 3)


# ---------------------------------------------------------------- M3 · eval-val
def cmd_eval_val(args) -> None:
    tag, nonce, seed = resolve_identity(args)
    res, work = Path(args.results).expanduser().resolve(), Path(args.work).expanduser().resolve()
    check_phase(args.phase_file, "eval", args.set_phase)
    cfg = json.loads((res / "train-config.json").read_text())
    thr, imgsz = cfg["conf_threshold"], cfg["image_size"]
    if thr is None:
        die("train-config.json ยังไม่มี conf_threshold (การเทรนยังไม่จบ)")
    ds = json.loads((work / "dataset.json").read_text())
    names = load_names(Path(ds["root"]) / "data.yaml")
    items = val_items(Path(ds["root"]), res / "split.json")
    truths = {i: truth_answer(lbl, names) for i, _, lbl in items}
    out_path = res / "val_predictions.jsonl"

    if args.url:   # ผ่านระบบจริง (NGINX → upstream) · server ต้องโหลดโมเดลตาม --model ไว้แล้ว
        if args.model not in ("baseline", "trained"):
            die("--url ต้องระบุ --model baseline|trained (สลับ MODEL_PATH ของ serving ระหว่าง 2 รอบ)")
        rows = eval_http(args, tag, items, truths, thr)
        keep = []
        if out_path.exists():
            keep = [l for l in out_path.read_text().splitlines() if l.strip() and json.loads(l)["model"] != args.model]
        lines = keep + [json.dumps(r, ensure_ascii=False) for r in rows]
    else:          # ในโปรเซสเดียว (ไม่มี NGINX): request_id สร้างเองด้วย uuid4 · x_upstream = "inproc"
        from ultralytics import YOLO
        device = pick_device(args.device)
        lines = []
        for mname, fn in (("baseline", "baseline.pt"), ("trained", "best.pt")):
            p = res / "weights" / fn
            if not p.exists():
                die(f"ไม่พบ {p}")
            m = YOLO(str(p))
            for iid, img, _ in items:
                t0 = utc_now()
                boxes = predict_raw(m, img, imgsz, device)
                t1 = utc_now()
                lines.append(json.dumps({
                    "tag": tag, "id": iid, "model": mname, "request_id": uuid.uuid4().hex, "x_upstream": "inproc",
                    "t_send": t0, "t_recv": t1, "status": 200,
                    "raw": {"boxes": boxes, "conf_threshold": thr, "imgsz": imgsz},
                    "answer": answer_from_raw(boxes, thr), "truth": truths[iid], "error": None,
                }, ensure_ascii=False))
            log(f"{mname}: {len(items)} ภาพ")
    out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")

    # สรุปตัวชี้วัด (คำนวณซ้ำจากไฟล์ที่เขียน · answer นับใหม่จาก raw ให้ตรง M3b)
    summary = {"tag": tag, "conf_threshold": thr, "imgsz": imgsz, "n_val": len(items), "models": {}}
    rows = [json.loads(l) for l in lines]
    for mname in ("baseline", "trained"):
        rs = [r for r in rows if r["model"] == mname]
        if not rs:
            continue
        bad = [r["id"] for r in rs if r["answer"] is not None and r["answer"] != answer_from_raw(r["raw"]["boxes"], thr)]
        if bad:
            log(f"WARN {mname}: answer ไม่ตรงกับ raw {len(bad)} บรรทัด เช่น {bad[:3]}")
        summary["models"][mname] = metrics([(r["answer"], r["truth"]) for r in rs])
    if {"baseline", "trained"} <= summary["models"].keys():
        summary["delta_f1_no_hardhat"] = round_half_up(
            summary["models"]["trained"]["f1_no_hardhat"] - summary["models"]["baseline"]["f1_no_hardhat"], 3)
    write_json(res / "val-metrics.json", summary)
    for k, v in summary["models"].items():
        log(f"{k}: f1_no_hardhat={v['f1_no_hardhat']:.3f} P={v['precision_no_hardhat']:.3f} "
            f"R={v['recall_no_hardhat']:.3f} status_agreement={v['status_agreement']:.1f} "
            f"(TP {v['tp']} FP {v['fp']} FN {v['fn']} · ภาพบวกจริง {v['positives']})")
    log(f"เขียน {out_path} ({len(lines)} บรรทัด) และ val-metrics.json")


def eval_http(args, tag, items, truths, thr) -> list[dict]:
    import requests
    from concurrent.futures import ThreadPoolExecutor
    key = os.environ.get("AI_API_KEY", "")
    url = args.url.rstrip("/") + "/v1/detect"

    def one(it):
        iid, img, _ = it
        t0 = utc_now()
        row = {"tag": tag, "id": iid, "model": args.model, "request_id": None, "x_upstream": None,
               "t_send": t0, "t_recv": None, "status": 0, "raw": None, "answer": None,
               "truth": truths[iid], "error": None}
        try:
            with open(img, "rb") as f:
                r = requests.post(url, headers={"Authorization": f"Bearer {key}"},
                                  files={"file": (img.name, f, "image/jpeg")}, timeout=60)
            row.update(t_recv=utc_now(), status=r.status_code, request_id=r.headers.get("X-Request-Id"),
                       x_upstream=r.headers.get("X-Upstream"))
            if r.status_code != 200:
                row["error"] = f"HTTP {r.status_code}"
                return row
            body = r.json()
            raw = body["raw"]
            row["raw"] = raw
            row["answer"] = answer_from_raw(raw["boxes"], raw.get("conf_threshold", thr))
            if raw.get("conf_threshold") != thr:
                row["error"] = f"server conf_threshold {raw.get('conf_threshold')} ≠ {thr}"
                row["answer"] = None
        except Exception as e:  # noqa: BLE001 · บันทึกเป็น error ไม่ตัดทิ้ง ไม่ส่งซ้ำ
            row.update(t_recv=row["t_recv"] or utc_now(), error=f"{type(e).__name__}: {e}"[:300])
        return row

    with ThreadPoolExecutor(4) as ex:
        return list(ex.map(one, items))


# ---------------------------------------------------------------- smoke test (CPU · ข้อมูลสังเคราะห์)
SMOKE_NAMES = ["Hardhat", "Mask", "NO-Hardhat", "NO-Mask", "NO-Safety Vest", "Person",
               "Safety Cone", "Safety Vest", "machinery", "vehicle"]


def make_synthetic(root: Path, n_train: int, n_val: int, n_test: int, size: int, seed: int) -> None:
    from PIL import Image, ImageDraw
    rng = random.Random(seed)
    shutil.rmtree(root, ignore_errors=True)
    for folder, n in (("train", n_train), ("valid", n_val), ("test", n_test)):
        (root / folder / "images").mkdir(parents=True)
        (root / folder / "labels").mkdir(parents=True)
        for k in range(n):
            im = Image.new("RGB", (size, size), tuple(rng.randint(60, 200) for _ in range(3)))
            d = ImageDraw.Draw(im)
            lines = []
            for _ in range(rng.randint(1, 4)):
                c = rng.randrange(len(SMOKE_NAMES))
                w, h = rng.randint(size // 8, size // 3), rng.randint(size // 8, size // 3)
                x, y = rng.randint(0, size - w), rng.randint(0, size - h)
                d.rectangle([x, y, x + w, y + h], fill=((c * 25) % 255, (c * 70) % 255, (c * 130) % 255))
                lines.append(f"{c} {(x + w / 2) / size:.6f} {(y + h / 2) / size:.6f} {w / size:.6f} {h / size:.6f}")
            stem = f"{folder}_{k:03d}_jpg.rf.{hashlib.md5(f'{folder}{k}'.encode()).hexdigest()[:8]}"
            im.save(root / folder / "images" / f"{stem}.jpg", quality=90)
            (root / folder / "labels" / f"{stem}.txt").write_text("\n".join(lines) + "\n")
    names_yaml = "[" + ", ".join(f"'{n}'" for n in SMOKE_NAMES) + "]"
    (root / "data.yaml").write_text(
        f"train: ../train/images\nval: ../valid/images\ntest: ../test/images\n\nnc: 10\nnames: {names_yaml}\n")


def cmd_smoke(args) -> None:
    base = Path(args.smoke_dir).expanduser()
    work, res = base / "work", base / "results" / "train"
    shutil.rmtree(res, ignore_errors=True)
    data = work / "synthetic-dataset"
    make_synthetic(data, args.n_train, args.n_val, 4, args.imgsz, 1)
    common = dict(tag=args.tag or "hw-21a-smoke0", nonce=args.nonce, smoke=True, results=str(res), work=str(work),
                  phase_file=None, set_phase=False, min_free_gb=1.0, expect_train=args.n_train,
                  expect_val=args.n_val, device="cpu")
    cmd_prepare(argparse.Namespace(**common, dataset_dir=str(data), redownload=False, rf_format="yolov11"))
    cmd_train(argparse.Namespace(**common, allow_version_mismatch=args.allow_version_mismatch, epochs=args.epochs,
                                 baseline_epoch=args.baseline_epoch, imgsz=args.imgsz, batch=args.batch,
                                 workers=0, optimizer="AdamW", lr0=0.001, cache=False,
                                 time_budget_min=args.time_budget_min, reserve_min=1.0))
    cmd_eval_val(argparse.Namespace(**common, url=None, model=None))
    expect = ["split.json", "data.yaml", "DATA-CARD.md", "train-config.json", "train-log.csv", "val-log.csv",
              "curves.png", "model-card.json", "val_predictions.jsonl", "val-metrics.json",
              "weights/best.pt", "weights/baseline.pt"]
    missing = [f for f in expect if not (res / f).exists()]
    if missing:
        die(f"smoke: ไม่พบ {missing}", 4)
    n_lines = len((res / "val_predictions.jsonl").read_text().splitlines())
    if n_lines != 2 * args.n_val:
        die(f"smoke: val_predictions.jsonl มี {n_lines} บรรทัด ≠ {2 * args.n_val}", 4)
    log(f"SMOKE PASS · ไฟล์ผลครบที่ {res}")


# ---------------------------------------------------------------- CLI
def main() -> None:
    home = Path.home()
    ap = argparse.ArgumentParser(description="SiteGate · M1–M3 · YOLO11s fine-tune")
    sub = ap.add_subparsers(dest="cmd", required=True)

    def common(p, phase):
        p.add_argument("--tag", default=None, help="ป้ายเครื่อง (ค่าตั้งต้น env TAG/STUDENT_TAG หรือ hw-21a-49ym0p)")
        p.add_argument("--nonce", default=None, help="nonce 12 ตัว (ค่าตั้งต้น env NONCE)")
        p.add_argument("--results", default=str(home / "hw/results/train"))
        p.add_argument("--work", default=str(home / "hw/work"), help="dataset + runs (นอก results/)")
        p.add_argument("--phase-file", default=str(home / "hw/PHASE"))
        p.add_argument("--set-phase", action="store_true", help=f"เขียน '{phase}' ลง phase file ก่อนเริ่ม")
        p.add_argument("--device", default=None, help="'0' หรือ 'cpu' (ค่าตั้งต้น: GPU 0 ถ้ามี)")
        p.add_argument("--expect-train", type=int, default=EXPECT_TRAIN)
        p.add_argument("--expect-val", type=int, default=EXPECT_VAL)
        p.add_argument("--min-free-gb", type=float, default=15.0)
        p.set_defaults(smoke=False)

    p = sub.add_parser("prepare", help="phase setup · ดาวน์โหลด + split.json + DATA-CARD.md")
    common(p, "setup")
    p.add_argument("--dataset-dir", default=None, help="ใช้ Dataset ที่แตก zip แล้ว (ข้ามการดาวน์โหลด)")
    p.add_argument("--redownload", action="store_true")
    p.add_argument("--rf-format", default="yolov11")

    p = sub.add_parser("train", help="phase train · fine-tune yolo11s.pt")
    common(p, "train")
    p.add_argument("--epochs", type=int, default=60,
                   help="epoch เริ่มต้น · ultralytics `time` ปรับจำนวน epoch ให้พอดีงบเวลาหลังทุก epoch")
    p.add_argument("--baseline-epoch", type=int, default=BASELINE_EPOCH)
    p.add_argument("--imgsz", type=int, default=640)
    p.add_argument("--batch", type=int, default=32)
    p.add_argument("--workers", type=int, default=8)
    p.add_argument("--optimizer", default="AdamW")
    p.add_argument("--lr0", type=float, default=0.001)
    p.add_argument("--cache", default=False, help="False | ram | disk")
    p.add_argument("--time-budget-min", type=float, default=TIME_BUDGET_MIN,
                   help="ทั้งสคริปต์ต้องจบก่อนเวลานี้ (นาที)")
    p.add_argument("--reserve-min", type=float, default=4.0,
                   help="กันเวลาไว้สำหรับ setup + final val + เลือก conf (นาที)")
    p.add_argument("--allow-version-mismatch", action="store_true")

    p = sub.add_parser("eval-val", help="phase eval · val_predictions.jsonl (baseline + trained)")
    common(p, "eval")
    p.add_argument("--url", default=None, help="เช่น http://127.0.0.1:8080 · ไม่ใส่ = inference ในโปรเซส")
    p.add_argument("--model", default=None, help="baseline | trained (ใช้คู่กับ --url)")

    p = sub.add_parser("smoke", help="ทดสอบ 1 epoch บน CPU ด้วยข้อมูลสังเคราะห์ชุดเล็ก")
    p.add_argument("--smoke-dir", default="/tmp/sitegate-smoke")
    p.add_argument("--tag", default=None)
    p.add_argument("--nonce", default=None)
    p.add_argument("--n-train", type=int, default=16)
    p.add_argument("--n-val", type=int, default=8)
    p.add_argument("--epochs", type=int, default=1)
    p.add_argument("--baseline-epoch", type=int, default=1)
    p.add_argument("--imgsz", type=int, default=320)
    p.add_argument("--batch", type=int, default=4)
    p.add_argument("--time-budget-min", type=float, default=15.0)
    p.add_argument("--allow-version-mismatch", action="store_true")

    args = ap.parse_args()
    if args.cmd == "prepare":
        cmd_prepare(args)
    elif args.cmd == "train":
        if isinstance(args.cache, str) and args.cache.lower() in ("false", "0", "no"):
            args.cache = False
        cmd_train(args)
    elif args.cmd == "eval-val":
        cmd_eval_val(args)
    elif args.cmd == "smoke":
        cmd_smoke(args)


if __name__ == "__main__":
    main()
