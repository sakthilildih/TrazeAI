"""Build clean training sets in data/processed from the zips in data/raw.

helmet, triple_riding, plate, phone : YOLO detection (images/, labels/, data.yaml)
accident                            : image folders (train|val|test / class)

Photos or clips that belong together never cross a split.
Usage: .venv/bin/python scripts/prepare_datasets.py [name ...]
"""
import collections
import csv
import io
import json
import random
import re
import shutil
import sys
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAW, OUT = ROOT / "data/raw", ROOT / "data/processed"
SPLITS = ("train", "val", "test")
CLASSES = {
    "helmet": ["motorcycle_with_rider", "no_helmet", "helmet"],
    "triple_riding": ["one_rider", "two_riders", "triple_riding"],
    "plate": ["number_plate"],
    "phone": ["phone", "head"],
    "accident": ["accident", "no_accident"],
}
POP = np.array([bin(i).count("1") for i in range(256)], dtype=np.uint16)


def dhash(data):
    a = np.asarray(Image.open(io.BytesIO(data)).convert("L").resize((17, 16)), dtype=np.int16)
    return np.packbits((a[:, 1:] > a[:, :-1]).ravel())


def yolo_line(cls, x, y, w, h, W, H):
    """Pixel x,y,w,h to a YOLO line, clipped to the image. None if nothing is left."""
    x1, y1, x2, y2 = max(0, x), max(0, y), min(W, x + w), min(H, y + h)
    if x2 - x1 < 2 or y2 - y1 < 2:
        return None
    return f"{cls} {(x1+x2)/2/W:.6f} {(y1+y2)/2/H:.6f} {(x2-x1)/W:.6f} {(y2-y1)/H:.6f}"


def clean_yolo(text):
    """Re-clip existing YOLO labels and drop exact repeats."""
    out = []
    for line in text.splitlines():
        if line.strip():
            c, cx, cy, w, h = line.split()[:5]
            cx, cy, w, h = map(float, (cx, cy, w, h))
            new = yolo_line(int(c), (cx-w/2)*10000, (cy-h/2)*10000, w*10000, h*10000, 10000, 10000)
            if new and new not in out:
                out.append(new)
    return out


def assign(groups, seed=7, val=0.1, test=0.1):
    """{group: size} to {group: split}, filling test then val up to their share."""
    keys = sorted(groups)
    random.Random(seed).shuffle(keys)
    total, seen, out = sum(groups.values()), 0, {}
    for k in keys:
        out[k] = "test" if seen < test*total else "val" if seen < (test+val)*total else "train"
        seen += groups[k]
    return out


class Writer:
    def __init__(self, name):
        self.name, self.dir = name, OUT / name
        shutil.rmtree(self.dir, ignore_errors=True)
        for s in SPLITS:
            (self.dir / "images" / s).mkdir(parents=True)
            (self.dir / "labels" / s).mkdir(parents=True)

    def add(self, split, stem, data, lines):
        (self.dir / "images" / split / f"{stem}.jpg").write_bytes(data)
        (self.dir / "labels" / split / f"{stem}.txt").write_text("".join(f"{l}\n" for l in lines))

    def close(self):
        names = "".join(f"  {i}: {n}\n" for i, n in enumerate(CLASSES[self.name]))
        (self.dir / "data.yaml").write_text(
            f"path: {self.dir}\ntrain: images/train\nval: images/val\ntest: images/test\n"
            f"nc: {len(CLASSES[self.name])}\nnames:\n{names}")


def helmet():
    """EdgeVision (India). Split by runs of 20 neighbouring photos, joined when they look alike."""
    z = zipfile.ZipFile(RAW / "edgevision/EdgeVision Dataset.zip")
    ims = sorted(n for n in z.namelist() if n.endswith(".jpg"))
    num = [int(n[-9:-4]) for n in ims]
    hashes = np.array([dhash(z.read(n)) for n in ims])
    parent = {n // 20: n // 20 for n in num}

    def find(a):
        while parent[a] != a:
            a = parent[a]
        return a
    for i, h in enumerate(hashes):
        for j in np.where(POP[hashes ^ h].sum(1) <= 40)[0]:
            a, b = find(num[i] // 20), find(num[j] // 20)
            if a != b:
                parent[a] = b
    split = assign(collections.Counter(find(n // 20) for n in num))
    w = Writer("helmet")
    for n, k in zip(ims, num):
        label = n.replace("/images/", "/labels/yolo/")[:-3] + "txt"
        w.add(split[find(k // 20)], f"edgevision_{k:05d}", z.read(n), clean_yolo(z.read(label).decode()))
    w.close()


def triple_riding():
    """HELMET (Myanmar), authors' own clip split. One box per motorcycle, class = people on it.

    Frames are 0.1 s apart, so 1 in 10 is kept, or 1 in 4 of training frames with 3+ people.
    boxes.csv keeps the per-seat helmet label and track id for every box.
    """
    names = {"training": "train", "validation": "val", "test": "test"}
    with open(RAW / "helmet/data_split.csv") as f:
        split = {r["video_id"]: names[r["Set"]] for r in csv.DictReader(f)}
    ann = zipfile.ZipFile(RAW / "helmet/annotation.zip")
    w = Writer("triple_riding")
    with open(w.dir / "boxes.csv", "w", newline="") as f:
        log = csv.writer(f)
        log.writerow(["split", "image", "track_id", "x", "y", "w", "h", "people", "seat_label"])
        for part in range(1, 8):
            z = zipfile.ZipFile(RAW / f"helmet/image/part_{part}.zip")
            clips = collections.defaultdict(dict)
            for n in z.namelist():
                if n.endswith(".jpg"):
                    clips[n.split("/")[-2]][int(Path(n).stem)] = n
            for clip, frames in sorted(clips.items()):
                rows = collections.defaultdict(list)
                for r in csv.DictReader(io.StringIO(ann.read(f"annotation/{clip}.csv").decode())):
                    rows[int(r["frame_id"])].append(r)
                for k, n in sorted(frames.items()):
                    people = [r["label"].count("Helmet") for r in rows[k]]
                    busy = split[clip] == "train" and any(p >= 3 for p in people)
                    if k % 10 != 5 and not (busy and k % 4 == 0):
                        continue
                    lines, stem = [], f"{clip}_{k:03d}"
                    for r, p in zip(rows[k], people):
                        x, y, bw, bh = (float(r[c]) for c in "xywh")
                        line = yolo_line(min(p, 3) - 1, x, y, bw, bh, 1920, 1080)
                        if line:
                            lines.append(line)
                            log.writerow([split[clip], stem, r["track_id"], x, y, bw, bh, p, r["label"]])
                    w.add(split[clip], stem, z.read(n), lines)
    w.close()


def plate():
    """IURS (India). The published split puts copies of one photo in train and test, so it is redone.

    Split by runs of 10 photo numbers. Training keeps up to 3 copies of a photo;
    val and test keep one copy, taken from the published val/test files.
    """
    z = zipfile.ZipFile(RAW / "iurs/IURS_Number_Plate_Dataset.zip")
    photos = collections.defaultdict(list)
    for s in ("valid", "test", "train"):
        d = json.loads(z.read(f"{s}/_annotations.coco.json"))
        boxes = collections.defaultdict(list)
        for a in d["annotations"]:
            boxes[a["image_id"]].append(a["bbox"])
        for i in d["images"]:
            photos[i["file_name"].split(".rf.")[0]].append((s, i, boxes[i["id"]]))

    def group(p):
        return int(re.search(r"\d+", p).group()) // 10
    split = assign(collections.Counter(group(p) for p in photos))
    w = Writer("plate")
    for p, copies in sorted(photos.items()):
        s = split[group(p)]
        copies = copies[:3] if s == "train" else [c for c in copies if c[0] != "train"][:1]
        for k, (src, i, boxes) in enumerate(copies):
            lines = [yolo_line(0, *b, i["width"], i["height"]) for b in boxes]
            w.add(s, f"iurs_{p}_{k}", z.read(f"{src}/{i['file_name']}"), [l for l in lines if l])
    w.close()


def phone():
    """FPI-Det, published split, minus training images that look like a val/test image."""
    z = zipfile.ZipFile(RAW / "fpi_det/reorganized_phone_dataset_yolo.zip")
    ims = [n for n in z.namelist() if n.endswith(".jpg")]
    held = np.array([dhash(z.read(n)) for n in ims if "/train/" not in n])
    w = Writer("phone")
    for n in ims:
        s, data = n.split("/")[1], z.read(n)
        if s == "train" and POP[held ^ dhash(data)].sum(1).min() <= 25:
            continue
        w.add(s, Path(n).stem, data, clean_yolo(z.read(n.replace("/images/", "/labels/")[:-3] + "txt").decode()))
    w.close()


def accident():
    """Kaggle CCTV accident photos, re-split by source video."""
    src = RAW / "kaggle_cctv_accident/extracted/data"
    files = [f for f in src.rglob("*.jpg")]

    def video(f):
        return re.sub(r"(_\d+| ?\(\d+\))$", "", f.stem)
    split = assign(collections.Counter(video(f) for f in files), val=0.15, test=0.2)
    out = OUT / "accident"
    shutil.rmtree(out, ignore_errors=True)
    for s in SPLITS:
        for c in CLASSES["accident"]:
            (out / s / c).mkdir(parents=True)
    for f in files:
        c = "accident" if f.parent.name == "Accident" else "no_accident"
        to = out / split[video(f)] / c / f.name.replace(" ", "_")
        assert not to.exists(), to
        shutil.copy(f, to)


if __name__ == "__main__":
    for name in sys.argv[1:] or CLASSES:
        globals()[name]()
        print("built", name, flush=True)
