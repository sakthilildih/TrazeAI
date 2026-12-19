"""Cuts out every motorbike of the HELMET clips, to train a model that counts the people on it: one, two, three or more.

  .venv/bin/python training/riders.py          makes data/processed/riders
  .venv/bin/python training/train.py riders    trains it, then scores it on clips it has not seen

  .venv/bin/python training/riders.py close          makes data/processed/riders_close
  .venv/bin/python training/train.py riders_close    goes on training the same model with pictures taken from near

Finding each person separately fails when people sit close together and hide each other. This model looks at the whole
bike at once. The clips are split as their authors did it, so no test clip was in the training.

The near pictures come from three places: road camera pictures from Tamil Nadu (used with permission, not in this
repository), labelled by eye in riders_close/labels.csv and split by day; the bikes of the Indian helmet photos, where
people had already marked every head; and a part of the clips above, so the model does not forget far bikes.
"""
import csv
import os
import pickle
import random
import shutil
import sys
from collections import Counter, defaultdict
from multiprocessing import Pool
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
FROM, TO = ROOT / "data/processed/triple_riding", ROOT / "data/processed/riders"
SIZE = 224
NAMES = ("one", "three", "two")  # in the order of the alphabet, as the trainer numbers them
MOST = dict(train=dict(one=6500, two=6500, three=9999), val=dict(one=700, two=700, three=700), test=dict(one=1200, two=1200, three=9999))


def name_of(people):
    return "one" if people == 1 else "two" if people == 2 else "three"


def square(im, box, grow=0.08, size=SIZE):
    """The bike with a small edge around it, in the middle of a grey square. The engine cuts bikes out the same way."""
    x, y, w, h = box
    x1, y1 = int(max(x - grow * w, 0)), int(max(y - grow * h, 0))
    x2, y2 = int(min(x + w + grow * w, im.shape[1])), int(min(y + h + grow * h, im.shape[0]))
    cut = im[y1:y2, x1:x2]
    k = size / max(cut.shape[:2])
    cut = cv2.resize(cut, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_LINEAR)[:size, :size]
    out = np.full((size, size, 3), 114, np.uint8)
    top, left = (size - cut.shape[0]) // 2, (size - cut.shape[1]) // 2
    out[top:top + cut.shape[0], left:left + cut.shape[1]] = cut
    return out


def work(job):
    split, image, rows = job
    im = cv2.imread(str(FROM / "images" / split / f"{image}.jpg"))
    for r in rows:
        box = [float(r[k]) for k in "xywh"]
        to = TO / split / name_of(int(r["people"])) / f"{image}_{r['track_id'].strip('_')}.jpg"
        cv2.imwrite(str(to), square(im, box), [cv2.IMWRITE_JPEG_QUALITY, 92])


CLOSE = ROOT / "data/processed/riders_close"
DAYS = {"2026-05-03": "test", "2026-04-28": "test", "2026-04-25": "test", "2026-05-04": "val", "2026-05-05": "val"}  # the other days: train
COPIES = {"train": {"one": 1, "two": 3, "three": 8}}  # every copy is cut out a little differently


def moved(box, grow, rng):
    """The same bike, cut out as if the detector had put its box a little higher, lower, wider or narrower."""
    x, y, w, h = box
    a, b, c, d = (rng.uniform(-0.06, 0.06) for _ in range(4))
    return (x + a * w, y + b * h, w * (1 + c), h * (1 + d)), grow + rng.uniform(-0.04, 0.08)


def save_close(job):
    picture, box, people, split, name, copies = job
    im, rng = cv2.imread(picture), random.Random(name)
    for n in range(copies):
        b, grow = moved(box, 0.08, rng) if n else (box, 0.08)
        cv2.imwrite(str(CLOSE / split / people / f"{name}_{n}.jpg"), square(im, b, grow), [cv2.IMWRITE_JPEG_QUALITY, 92])


def road_camera():
    """Labelled by eye, and for the easy ones: pictures on which every model says the same."""
    day = lambda f: Path(f).parent.parent.name
    seen, jobs = set(), []
    for r in csv.DictReader(open(CLOSE / "labels.csv")):
        x1, y1, x2, y2 = (float(r[k]) for k in ("x1", "y1", "x2", "y2"))
        seen.add(r["picture"])
        jobs.append((r["picture"], (x1, y1, x2 - x1, y2 - y1), r["people"], DAYS.get(r["day"], "train"), "eye"))
    easy = defaultdict(list)
    for x in pickle.loads((CLOSE / "rows3.pkl").read_bytes()):
        if x["f"] in seen or min(x["size"][:2]) < 200:
            continue
        heads, people = len(x["heads"]), x["people"]
        kind = "one" if heads == people == 1 and x["p"][0] > 0.9 else "two" if heads == people == 2 and x["p"][2] > 0.9 else None
        if kind:
            x1, y1, x2, y2 = (float(v) for v in x["bike"][:4])
            split = DAYS.get(day(x["f"]), "train")
            easy[split, kind].append((x["f"], (x1, y1, x2 - x1, y2 - y1), kind, split, "easy"))
    for (split, kind), rows in sorted(easy.items()):
        jobs += random.sample(rows, min(len(rows), {"train": 800, "val": 120, "test": 250}[split]))
    return jobs


def helmet_photos():
    """Indian photos on which people marked each bike (0) and each head (1 bare, 2 helmet)."""
    jobs = []
    for split in ("train", "val", "test"):
        for f in sorted((ROOT / "data/processed/helmet/labels" / split).glob("*.txt")):
            rows = [[float(v) for v in l.split()] for l in f.read_text().splitlines() if l.strip()]
            bikes, heads = [r for r in rows if r[0] == 0], [r for r in rows if r[0] > 0]
            if not bikes or not heads:
                continue
            picture = next((ROOT / "data/processed/helmet/images" / split).glob(glob_safe(f.stem) + ".*"))
            h, w = cv2.imread(str(picture)).shape[:2]
            count = Counter()
            for _, x, y, _, _ in heads:  # a head belongs to the bike whose upper half it is nearest to
                on = [i for i, (_, bx, by, bw, bh) in enumerate(bikes) if abs(x - bx) < 0.55 * bw and by - 0.6 * bh < y < by + 0.1 * bh]
                if on:
                    count[min(on, key=lambda i: abs(x - bikes[i][1]) / bikes[i][3])] += 1
            for i, n in count.items():
                _, bx, by, bw, bh = bikes[i]
                if bh * h >= 90:
                    jobs.append((str(picture), ((bx - bw / 2) * w, (by - bh / 2) * h, bw * w, bh * h), name_of(n), split, "photo"))
    return jobs


def glob_safe(name):
    return "".join(f"[{c}]" if c in "[]*?" else c for c in name)


def close_ups():
    random.seed(19)
    jobs = road_camera() + helmet_photos()
    for split in ("train", "val", "test"):
        shutil.rmtree(CLOSE / split, ignore_errors=True)
        for name in NAMES:
            (CLOSE / split / name).mkdir(parents=True)
    with Pool(6) as p:
        p.map(save_close, [(f, box, people, split, f"{source}{i}", 1 if split != "train" or source == "easy" else COPIES["train"][people])
                           for i, (f, box, people, split, source) in enumerate(jobs)], chunksize=16)
    for split, most in (("train", dict(one=2000, two=2300, three=3000)), ("val", dict(one=150, two=150, three=150))):
        for name, n in most.items():
            there = sorted((TO / split / name).glob("*.jpg"))
            for f in random.sample(there, min(n, len(there))):
                os.link(f, CLOSE / split / name / f"far_{f.name}")
    print("bikes", sorted(Counter((s, source, k) for _, _, k, s, source in jobs).items()))
    print("files", sorted(Counter(f"{f.parent.parent.name} {f.parent.name}" for f in CLOSE.glob("*/*/*.jpg")).items()))


def main():
    random.seed(19)
    kinds = defaultdict(list)
    for r in csv.DictReader(open(FROM / "boxes.csv")):
        if float(r["h"]) >= 60 and float(r["x"]) > 2 and float(r["x"]) + float(r["w"]) < 1918:  # near enough, and not cut by the edge
            kinds[r["split"], name_of(int(r["people"]))].append(r)
    images = defaultdict(list)
    for (split, name), rows in sorted(kinds.items()):
        rows = random.sample(rows, min(len(rows), MOST[split][name]))
        (TO / split / name).mkdir(parents=True, exist_ok=True)
        print(split, name, len(rows), "from", len({r["track_id"] for r in rows}), "bikes")
        for r in rows:
            images[split, r["image"]].append(r)
    with Pool(6) as p:
        p.map(work, [(s, i, rows) for (s, i), rows in images.items()], chunksize=16)
    print(Counter(f.parent.parent.name for f in TO.glob("*/*/*.jpg")))


if __name__ == "__main__":
    sys.exit(close_ups() if sys.argv[1:] == ["close"] else main())
