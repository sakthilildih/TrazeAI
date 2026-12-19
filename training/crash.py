"""The crash model: cuts out every vehicle, enlarges it and says crash or normal.

    .venv/bin/python training/crash.py            makes the training pictures in data/processed/crash
    .venv/bin/python training/train.py crash      trains on them
    .venv/bin/python training/crash.py test       tests on crashes the model never saw, writes the result for the website

The crashes are the CCTV frames of the Kaggle dataset "Accident Detection From CCTV Footage" (not in this repository).
rules/crash_clips.csv says where in the picture each crash is. Eight whole crashes are only for the test: no picture of
them, not even from before the crash, is used for training. Normal traffic also comes from road videos from Asia.
"""
import csv
import json
import random
import re
import sys
from collections import defaultdict
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
RAW, OUT = ROOT / "data/raw/kaggle_cctv_accident/extracted/data", ROOT / "data/processed/crash"
RESULT = ROOT / "web/src/content/test-results.json"
UNSEEN = ("test11", "test14", "test23", "test25", "test27", "test28", "test29", "test30")
CHECK = ("test3", "test19")  # to choose the best epoch
VEHICLES = [1, 2, 3, 5, 7]
GROW, LEAST = 2.0, 96  # a cut-out is twice as large as the vehicle; the smallest cut-out
SURE, RISE = 0.7, 0.35  # limits of the alarm


def sequences():
    """{name: [(number, is a crash, file)]} in the right order."""
    out = defaultdict(list)
    for f in RAW.glob("*/*/*.jpg"):
        if m := re.match(r"(.+?)(?:_| \()(\d+)\)?$", f.stem):
            out[m[1].strip()].append((int(m[2]), "Non" not in f.parent.name, f))
    return {k: sorted(v) for k, v in out.items()}


def square(box, grow=GROW, dx=0.0, dy=0.0):
    x1, y1, x2, y2 = box[:4]
    s = max(grow * max(x2 - x1, y2 - y1), LEAST)
    cx, cy = (x1 + x2) / 2 + dx * s, (y1 + y2) / 2 + dy * s
    return cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2


def cut(im, q, size=224):
    """The part of the picture inside this square, grey where the picture ends."""
    s = size / (q[2] - q[0])
    m = np.float32([[s, 0, -q[0] * s], [0, s, -q[1] * s]])
    if s < 0.7:  # smooth first, or thin lines break
        im = cv2.GaussianBlur(im, (0, 0), 0.4 / s)
    return cv2.warpAffine(im, m, (size, size), flags=cv2.INTER_LINEAR, borderValue=(114, 114, 114))


def vehicles(model, im, size=1280):
    return model.predict(im, imgsz=size, conf=0.2, classes=VEHICLES, device="mps", verbose=False, agnostic_nms=True)[0].boxes.data.cpu().numpy()


def make():
    from ultralytics import YOLO
    model, rng, n = YOLO(ROOT / "models/yolo/yolo11m.pt"), random.Random(0), defaultdict(int)
    place = {r["clip"].split("/")[1]: (float(r["x"]), float(r["y"])) for r in csv.DictReader(open(ROOT / "rules/crash_clips.csv")) if r["clip"].startswith("kaggle")}
    for s in ("train", "val"):
        for k in ("crash", "normal"):
            (OUT / s / k).mkdir(parents=True, exist_ok=True)

    def keep(im, box, part, kind, name, times):
        for i in range(times):
            q = square(box, GROW * rng.uniform(0.75, 1.3), rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12)) if i else square(box)
            cv2.imwrite(str(OUT / part / kind / f"{name}-{i}.jpg"), cut(im, q), [cv2.IMWRITE_JPEG_QUALITY, 92])
            n[part, kind] += 1

    for name, frames in sequences().items():
        if name in UNSEEN:
            continue
        part, since = "val" if name in CHECK else "train", 0
        for number, crash, file in frames:
            im = cv2.imread(str(file))
            since += crash
            if crash and (name not in place or since > 12):  # later the cars may have moved away from the place
                continue
            for j, b in enumerate(vehicles(model, im)):
                big = max(b[2] - b[0], b[3] - b[1])
                far = max(abs((b[0] + b[2]) / 2 - place[name][0]), abs((b[1] + b[3]) / 2 - place[name][1])) / big if crash else 9
                if far < 0.8:
                    keep(im, b, part, "crash", f"{name}-{number}-{j}", 6)
                elif far > 1.8 and rng.random() < 0.6:
                    keep(im, b, part, "normal", f"{name}-{number}-{j}", 1)
    roads = [ROOT / "web/public/footage/mandalay/video.mp4", ROOT / "web/public/footage/mumbai/video.mp4", *sorted((ROOT / "data/raw/cattac/extracted").glob("*.m*"))]
    for f in roads:
        v = cv2.VideoCapture(str(f))
        for t in np.linspace(1, min(v.get(7) / v.get(5), 290) - 1, 22):
            v.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
            ok, im = v.read()
            if not ok:
                continue
            found = vehicles(model, im)
            for j in rng.sample(range(len(found)), min(len(found), 8)):
                keep(im, found[j], "train", "normal", f"{f.parent.name}-{f.stem}-{t:.0f}-{j}", 1)
    print(dict(n))


def judge(finder, model, im):
    """[(box, how sure it is a crash)] for every vehicle in the picture."""
    boxes = vehicles(finder, im, 960)
    if not len(boxes):
        return []
    hit = next(i for i, k in model.names.items() if k == "crash")
    r = model.predict([cut(im, square(b)) for b in boxes], imgsz=224, device="mps", verbose=False)
    return sorted(((b[:4], float(x.probs.data[hit])) for b, x in zip(boxes, r)), key=lambda q: -q[1])


def level(scores, box):
    """The highest score around this place in one picture."""
    cx, cy, s = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2, 0.6 * max(box[2] - box[0], box[3] - box[1])
    return max((q for b, q in scores if abs((b[0] + b[2]) / 2 - cx) < s and abs((b[1] + b[3]) / 2 - cy) < s), default=0.0)


def alert(seen):
    """Is the last of these pictures (5 a second) the moment of an alarm? A crash is a sudden change: the score at one place is
    high for three pictures, and it was much lower there before. Cars that stand close together all the time give no alarm."""
    if len(seen) < 5:
        return None
    for box, q in seen[-1]:
        now = np.mean([level(s, box) for s in seen[-3:]])
        before = np.mean([level(s, box) for s in seen[-13:-3]])
        if q >= SURE and now >= SURE and now - before >= RISE:
            return box, float(now)
    return None


def test():
    from ultralytics import YOLO
    sys.path.insert(0, str(ROOT / "rules"))
    import clips
    finder, model, seqs = YOLO(ROOT / "models/yolo/yolo11s.pt"), YOLO(ROOT / "models/trained/crash.pt"), sequences()
    found, early = 0, 0
    for name in UNSEEN:
        seen, alarms, start = [], [], min(n for n, c, _ in seqs[name] if c)
        for number, crash, f in seqs[name]:
            seen.append(judge(finder, model, cv2.imread(str(f))))
            if alert(seen):
                alarms.append((number, crash))
        found += any(c for _, c in alarms)
        early += any(n < start for n, _ in alarms)
        print(f"{name}: crash from picture {start}, alarms {[n for n, _ in alarms]}", flush=True)
    minutes, false = 0, 0
    still = sorted(clips.normal("test"))
    for c in [x for x in still if x.startswith("helmet/")][::37][:8] + ["video/Kochi_traffic_20260903_182015.webm", "video/44624-439925054.mp4", "video/154195-807166827.mp4"]:
        seen, last, n = [], -99, 0
        for i, (t, im) in enumerate(clips.pictures(c)):
            if i >= 150:
                break
            seen.append(judge(finder, model, im))
            if alert(seen) and i - last > 25:
                n, last = n + 1, i
        minutes, false = minutes + len(seen) / 300, false + n
        print(f"{c}: {len(seen)} pictures, {n} false alarms", flush=True)
    print(f"{found} of {len(UNSEEN)} crashes found, {early} with an alarm before the crash; {false} false alarms in {minutes:.1f} minutes of normal traffic")
    data = json.loads(RESULT.read_text())
    data["crash"] = dict(caught=[found, len(UNSEEN)], early=early, false=false, minutes=round(minutes, 1))
    RESULT.write_text(json.dumps(data, indent=2) + "\n")


if __name__ == "__main__":
    test() if "test" in sys.argv else make()
