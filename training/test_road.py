"""Tests the helmet, plate and phone models on real road video they were not trained on.

  .venv/bin/python training/test_road.py run      run the models once and save what they see (runs/road)
  .venv/bin/python training/test_road.py score    score helmet and triple riding on the HELMET clips (Myanmar)
"""
import csv
import os
import pickle
import sys
from collections import defaultdict
from pathlib import Path

os.environ.setdefault("YOLO_OFFLINE", "true")
import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT, HELMET = ROOT / "runs/road", ROOT / "data/processed/triple_riding"
VIDEOS = sorted((ROOT / "samples/stock").glob("*.mp4")) + [ROOT / "samples/commons/Kochi_traffic_20260903_182015.webm"]


def frames(path, every=0.5):
    v = cv2.VideoCapture(str(path))
    step, i = max(round((v.get(cv2.CAP_PROP_FPS) or 25) * every), 1), 0
    while v.grab():
        if i % step == 0:
            ok, im = v.retrieve()
            if ok:
                yield i, im
        i += 1


def run():
    from ultralytics import YOLO
    OUT.mkdir(parents=True, exist_ok=True)
    model = {m: YOLO(str(ROOT / f"models/trained/{m}.pt")) for m in ("helmet", "plate", "phone")}

    def see(m, ims, size):
        return [r.boxes.data.cpu().numpy() for r in
                model[m].predict(ims, imgsz=size, conf=0.1, device="mps", verbose=False)]
    for split in ("val", "test"):
        files = sorted((HELMET / "images" / split).glob("*.jpg"))
        for size in (1280, 1920):
            out = {}
            for i in range(0, len(files), 4):
                for f, b in zip(files[i:i + 4], see("helmet", [str(f) for f in files[i:i + 4]], size)):
                    out[f.stem] = b
            pickle.dump(out, open(OUT / f"helmet_{split}_{size}.pkl", "wb"))
            print(split, size, len(out), flush=True)
    seen = []
    for v in VIDEOS:
        for i, im in frames(v):
            if im.shape[1] > 1920:
                im = cv2.resize(im, (1920, round(im.shape[0] * 1920 / im.shape[1])), interpolation=cv2.INTER_AREA)
            bikes = see("helmet", im, 1280)[0]
            # riders are small in a street view and the phone model learned from close photos, so it gets a crop
            phones = []
            for b in bikes[(bikes[:, 5] == 0) & (bikes[:, 4] > 0.4)]:
                x1, y1, x2, y2 = b[:4].astype(int)
                crop = im[max(y1 - 10, 0):y2, max(x1 - 10, 0):x2 + 10]
                p = see("phone", crop, 640)[0]
                p[:, [0, 2]] += max(x1 - 10, 0)
                p[:, [1, 3]] += max(y1 - 10, 0)
                phones.append(p)
            seen.append((v.name, i, bikes, see("plate", im, 1280)[0], np.concatenate(phones) if phones else np.zeros((0, 6))))
        print(v.name, flush=True)
    pickle.dump(seen, open(OUT / "videos.pkl", "wb"))


def share(a, b):
    """Overlap of one box with many (shared area / joined area)."""
    w = (np.minimum(a[2], b[:, 2]) - np.maximum(a[0], b[:, 0])).clip(0)
    h = (np.minimum(a[3], b[:, 3]) - np.maximum(a[1], b[:, 1])).clip(0)
    size = (b[:, 2] - b[:, 0]) * (b[:, 3] - b[:, 1])
    return w * h / ((a[2] - a[0]) * (a[3] - a[1]) + size - w * h + 1e-9)


def riders(d, bike_conf=0.3, head_conf=0.3):
    """Gives each head to one motorcycle. Returns (bike box, [(bare head?, confidence), ...]) for each motorcycle."""
    bikes, heads = d[(d[:, 5] == 0) & (d[:, 4] >= bike_conf)], d[(d[:, 5] > 0) & (d[:, 4] >= head_conf)]
    kept = []  # one head is sometimes found twice, once as helmet and once as no helmet
    for h in heads[np.argsort(-heads[:, 4])]:
        if not kept or share(h, np.stack(kept)).max() < 0.5:
            kept.append(h)
    out = [(b, []) for b in bikes]
    for h in kept:
        x, y = (h[0] + h[2]) / 2, (h[1] + h[3]) / 2
        best = None
        for n, b in enumerate(bikes):
            w, t = b[2] - b[0], b[3] - b[1]
            if b[0] <= x <= b[2] and b[1] - 0.1 * t <= y <= b[1] + 0.6 * t:
                off = abs(x - (b[0] + b[2]) / 2) / w + abs(y - b[1]) / t
                if best is None or off < best[0]:
                    best = off, n
        if best:
            out[best[1]][1].append((h[5] == 1, float(h[4])))
    return out


def judge(split, size, head_conf, need, min_height=0):
    """Scores each motorcycle over all its frames. need = part of its frames that must agree."""
    seen = pickle.load(open(OUT / f"helmet_{split}_{size}.pkl", "rb"))
    truth, tracks, spare = defaultdict(list), defaultdict(list), 0
    for r in csv.DictReader(open(HELMET / "boxes.csv")):
        if r["split"] == split:
            truth[r["image"]].append(r)
    for image, d in seen.items():
        found = riders(d, head_conf=head_conf)
        left = set(range(len(found)))
        for r in truth[image]:
            x, y, w, h = (float(r[k]) for k in "xywh")
            if h < min_height:
                continue
            got = None
            if found:
                o = share((x, y, x + w, y + h), np.stack([f[0] for f in found]))
                n = int(o.argmax())
                if o[n] >= 0.4 and n in left:
                    left.discard(n)
                    got = found[n][1]
            # all people on the motorcycle that are seen and labelled without a helmet
            tracks[image.rsplit("_", 1)[0], r["track_id"]].append(("NoHelmet" in r["seat_label"], int(r["people"]) >= 3, got))
        spare += sum(1 for n in left if len(found[n][1]) >= 3)
    rows = list(tracks.values())
    out = dict(motorcycles=len(rows), found=sum(any(g is not None for _, _, g in t) for t in rows) / len(rows), spare=spare)
    for name, col, test in (("no helmet", 0, lambda g: any(b for b, _ in g)), ("triple riding", 1, lambda g: len(g) >= 3)):
        real = np.array([sum(f[col] for f in t) * 2 > len(t) for t in rows])
        says = []
        for t in rows:
            votes = [test(g) for _, _, g in t if g is not None]
            says.append(bool(votes) and sum(votes) >= max(need * len(votes), 1))
        says = np.array(says)
        right = (real & says).sum()
        out[name] = dict(real=int(real.sum()), alerts=int(says.sum()), precision=right / max(says.sum(), 1), recall=right / max(real.sum(), 1))
    return out


def score():
    """Settings are chosen on the val clips, then used once on the test clips."""
    best = {}
    for size in (1280, 1920):
        for conf in (0.15, 0.2, 0.3, 0.4, 0.5, 0.6):
            for need in (0.3, 0.5, 0.7):
                o = judge("val", size, conf, need)
                for name in ("no helmet", "triple riding"):
                    p, r = o[name]["precision"], o[name]["recall"]
                    f = 2 * p * r / (p + r + 1e-9)
                    if name not in best or f > best[name][0]:
                        best[name] = f, size, conf, need
    for name, (f, size, conf, need) in best.items():
        print(f"{name}: picture size {size}, head confidence {conf}, {need:.0%} of frames must agree")
        for split in ("val", "test"):
            for low in (0, 150):
                o = judge(split, size, conf, need, low)
                print(f"  {split:4} {'all' if not low else 'near (150+ px high)':20} {o['motorcycles']:5} motorcycles, found {o['found']:.0%};"
                      f" real {o[name]['real']}, alerts {o[name]['alerts']}, right {o[name]['precision']:.0%}, caught {o[name]['recall']:.0%}")


if __name__ == "__main__":
    {"run": run, "score": score}[sys.argv[1]]()
