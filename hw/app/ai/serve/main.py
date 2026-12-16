"""SiteGate · FastAPI YOLO micro-batching worker (1 process ต่อ 1 พอร์ต · cluster.sh เป็นตัวเปิด)

POST /v1/detect  multipart field "file" → {"model", "answer": {P,NH,NM,NV}, "raw": {"boxes", "conf_threshold", "imgsz"}}
GET  /healthz    → {"ok": true, "model", "max_batch", "max_wait_ms"}

env: MODEL_PATH (บังคับ) · TRAIN_CONFIG (ค่าตั้งต้น <hw>/results/train/train-config.json)
     MAX_BATCH (1 = ไม่รวม batch · แบบ c1) · MAX_WAIT_MS · AI_API_KEY (ถ้าตั้ง ตรวจซ้ำหลัง NGINX)
รูปแบบ raw.boxes และการนับ answer ใช้ boxes_of / answer_from_raw ตัวเดียวกับ train.py
ติดตั้ง: pip install ultralytics==8.3.253 fastapi uvicorn python-multipart · ทดสอบบน CPU: ./selftest.sh
ponytail: batch ที่ภาพขนาดต่างกันถูก letterbox เป็นขนาดเดียว กรอบอาจต่างจาก predict ทีละภาพเล็กน้อย
          (answer ยังนับจาก raw ชุดเดียวกัน) · ถ้าต้องตรงกับ eval-val ทุกบิต ให้ใช้ MAX_BATCH=1
"""
from __future__ import annotations

import asyncio
import hmac
import json
import os
import sys
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

import cv2
import numpy as np
from fastapi import FastAPI, File, Header, HTTPException, UploadFile

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "train"))
from train import RAW_MIN_CONF, answer_from_raw, boxes_of

MODEL_PATH = os.environ.get("MODEL_PATH", "")
TRAIN_CONFIG = Path(os.environ.get("TRAIN_CONFIG", HERE.parents[2] / "results" / "train" / "train-config.json"))
MAX_BATCH = max(1, int(os.environ.get("MAX_BATCH", "32")))
MAX_WAIT_S = max(0, int(os.environ.get("MAX_WAIT_MS", "5"))) / 1000
API_KEY = os.environ.get("AI_API_KEY", "")

state: dict = {}


def load_config() -> tuple[float, int]:
    cfg = json.loads(TRAIN_CONFIG.read_text(encoding="utf-8"))
    if cfg.get("conf_threshold") is None or cfg.get("image_size") is None:
        raise SystemExit(f"{TRAIN_CONFIG} ยังไม่มี conf_threshold/image_size (การเทรนยังไม่จบ)")
    return float(cfg["conf_threshold"]), int(cfg["image_size"])


def infer(images: list[np.ndarray]) -> list[list[dict]]:
    rs = state["model"].predict(source=images, imgsz=state["imgsz"], conf=RAW_MIN_CONF,
                                batch=len(images), verbose=False)
    return [boxes_of(r) for r in rs]


async def batcher(q: asyncio.Queue) -> None:
    """รวมคำขอที่มาถึงภายใน MAX_WAIT_MS สูงสุด MAX_BATCH ภาพ → predict ครั้งเดียว (model ไม่ thread-safe · รันทีละ batch)"""
    loop = asyncio.get_running_loop()
    while True:
        batch = [await q.get()]
        deadline = loop.time() + MAX_WAIT_S
        while len(batch) < MAX_BATCH:
            left = deadline - loop.time()
            try:
                batch.append(q.get_nowait() if left <= 0 else await asyncio.wait_for(q.get(), left))
            except (asyncio.QueueEmpty, asyncio.TimeoutError):  # noqa: UP041 · ต่างจาก TimeoutError บน py3.10
                break
        try:
            results = await asyncio.to_thread(infer, [img for img, _ in batch])
        except Exception as e:  # noqa: BLE001 · ส่ง error ให้ทุกคำขอใน batch แล้วรับ batch ถัดไป
            for _, fut in batch:
                if not fut.done():
                    fut.set_exception(e)
            continue
        for (_, fut), boxes in zip(batch, results):
            if not fut.done():
                fut.set_result(boxes)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if not MODEL_PATH:
        raise SystemExit("ตั้ง MODEL_PATH ก่อน (เช่น ~/hw/results/train/weights/best.pt)")
    from ultralytics import YOLO
    state["thr"], state["imgsz"] = load_config()
    state["model"] = YOLO(MODEL_PATH)
    state["name"] = Path(MODEL_PATH).name
    infer([np.zeros((state["imgsz"], state["imgsz"], 3), np.uint8)])   # warm-up: CUDA init ไม่ตกที่คำขอแรก
    q: asyncio.Queue = asyncio.Queue()
    state["q"] = q
    task = asyncio.create_task(batcher(q))
    yield
    task.cancel()


app = FastAPI(lifespan=lifespan)


@app.get("/healthz")
async def healthz():
    return {"ok": True, "model": state["name"], "max_batch": MAX_BATCH, "max_wait_ms": MAX_WAIT_S * 1000}


@app.post("/v1/detect")
async def detect(file: Annotated[UploadFile, File()], authorization: Annotated[str | None, Header()] = None):
    if API_KEY and not hmac.compare_digest(authorization or "", f"Bearer {API_KEY}"):
        raise HTTPException(401)
    img = cv2.imdecode(np.frombuffer(await file.read(), np.uint8), cv2.IMREAD_COLOR)   # BGR เหมือนอ่านจาก path
    if img is None:
        raise HTTPException(400, "ไฟล์ไม่ใช่ภาพที่อ่านได้")
    fut = asyncio.get_running_loop().create_future()
    await state["q"].put((img, fut))
    boxes = await fut
    thr = state["thr"]
    return {"model": state["name"], "answer": answer_from_raw(boxes, thr),
            "raw": {"boxes": boxes, "conf_threshold": thr, "imgsz": state["imgsz"]}}
