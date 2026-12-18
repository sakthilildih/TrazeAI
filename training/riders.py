"""Cuts out every motorbike of the HELMET clips, to train a model that counts the people on it: one, two, three or more.

  .venv/bin/python training/riders.py          makes data/processed/riders
  .venv/bin/python training/train.py riders    trains it, then scores it on clips it has not seen

Finding each person separately fails when people sit close together and hide each other. This model looks at the whole
bike at once. The clips are split as their authors did it, so no test clip was in the training.
"""
import csv
import random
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
    sys.exit(main())
