"""The videos used to tune and test the accident rules: real crashes, and about 3 hours of normal traffic.

Crashes: 23 sequences from the Kaggle CCTV accident photos (they are video frames in order) and 2 full videos from
Wikimedia Commons. The moment and place of each crash were marked by eye in crash_clips.csv.
Normal traffic: HELMET (Myanmar), CATTAC (China), stock clips. Split by camera site, so test cameras are new.

  .venv/bin/python rules/clips.py      find the vehicles in every clip once and save them in runs/accident/seen
"""
import csv
import re
import sys
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from tracking import FPS, ROOT, Camera, Detector, read_video  # noqa: E402

RAW, SEEN = ROOT / "data/raw", ROOT / "runs/accident/seen"
LABELS = Path(__file__).with_name("crash_clips.csv")
TUNE_SITES = {"Mandalay_2", "NyaungU_urban", "Bago_rural", "Naypyitaw_1", "Yangon_II", "Bago_highway"}
NORMAL_VIDEOS = {  # file: split
    "data/raw/cattac/extracted/140-6.mov": "tune", "data/raw/cattac/extracted/96-12.mov": "tune",
    "data/raw/cattac/extracted/78-2.MOV": "test", "data/raw/cattac/extracted/93-4.MOV": "test",
    "samples/stock/120678-721759752.mp4": "tune", "samples/stock/8698-213454544.mp4": "tune",
    "samples/stock/44624-439925054.mp4": "test", "samples/stock/154195-807166827.mp4": "test",
    "samples/commons/Kochi_traffic_20260903_182015.webm": "test",
}


def crashes(split=None):
    """Rows of crash_clips.csv: clip, split, crash_at (seconds), x, y, what."""
    rows = [r | {"crash_at": float(r["crash_at"]), "x": float(r["x"]), "y": float(r["y"])}
            for r in csv.DictReader(open(LABELS))]
    return [r for r in rows if split in (None, r["split"])]


def helmet_clips():
    """{clip: (zip file, folder in the zip)} for the 910 normal traffic clips of 10 seconds."""
    out = {}
    for z in sorted((RAW / "helmet/image").glob("part_*.zip")):
        for n in zipfile.ZipFile(z).namelist():
            if n.endswith("/") and n.count("/") == 2:
                out["helmet/" + n.split("/")[1]] = (z, n)
    return out


def normal(split):
    site = [c for c in helmet_clips() if (re.sub(r"_\d+$", "", c[7:]) in TUNE_SITES) == (split == "tune")]
    return sorted(site) + ["video/" + Path(f).name for f, s in NORMAL_VIDEOS.items() if s == split]


def pictures(clip):
    """Yields (seconds, picture) for any clip by name."""
    kind, name = clip.split("/", 1)
    if kind == "kaggle":
        found = []
        for f in (RAW / "kaggle_cctv_accident/extracted/data").rglob(f"{name}*.jpg"):
            m = re.fullmatch(r"(.+?)(?:_(\d+)| ?\((\d+)\))", f.stem)
            if m and m[1] == name:
                found.append((int(m[2] or m[3]), f))
        for n, f in sorted(found):  # about 5 frames a second, judged from how far the cars move
            yield n / FPS, cv2.imread(str(f))
    elif kind == "helmet":
        z, folder = helmet_clips()[clip]
        with zipfile.ZipFile(z) as z:  # recorded at 10 frames a second, every second one is used
            for n in range(1, 101, 2):
                data = np.frombuffer(z.read(f"{folder}{n:02d}.jpg"), np.uint8)
                yield (n - 1) / 10, cv2.imdecode(data, cv2.IMREAD_REDUCED_COLOR_2)
    else:
        path = ROOT / "samples/commons" / name if kind == "commons" else \
            next(ROOT / f for f in NORMAL_VIDEOS if Path(f).name == name)
        yield from read_video(path)


def seen(clip):
    """Saved boxes of a clip: a list of (seconds, boxes, looks, camera shift, picture change) and the picture size."""
    d = np.load(SEEN / f"{clip}.npz")
    at = np.cumsum(d["count"])[:-1]
    return list(zip(d["t"].tolist(), np.split(d["boxes"], at), np.split(d["looks"], at), d["shift"], d["change"])), d["size"]


def find_all(clips, batch=16):
    """Runs the detector once over each clip and saves what it saw."""
    todo = [c for c in clips if not (SEEN / f"{c}.npz").exists()]
    print(f"{len(clips)} clips, {len(todo)} to do", flush=True)
    detect = Detector() if todo else None

    def load(c):
        return c, list(pictures(c)) if c.startswith("helmet/") else None
    with ThreadPoolExecutor(3) as pool:
        jobs = []
        for n, c in enumerate(todo):
            jobs += [pool.submit(load, x) for x in todo[len(jobs):n + 4]]  # read a few clips ahead
            _, ims = jobs[n].result()
            jobs[n] = None
            camera, t, shift, change, boxes, looks, part = Camera(), [], [], [], [], [], []

            def flush():
                for b, l in detect(part):
                    boxes.append(b), looks.append(l)
                part.clear()
            for sec, im in ims if ims is not None else pictures(c):
                s, d = camera(im)
                t.append(sec), shift.append(s), change.append(d), part.append(im)
                wh = im.shape[1::-1]
                if len(part) == batch:
                    flush()
            if part:
                flush()
            (SEEN / c).parent.mkdir(parents=True, exist_ok=True)
            np.savez_compressed(SEEN / f"{c}.npz", t=t, shift=shift, change=change, count=[len(b) for b in boxes],
                                boxes=np.concatenate(boxes), looks=np.concatenate(looks), size=wh)
            if n % 25 == 0:
                print(f"{n + 1}/{len(todo)} {c}", flush=True)


if __name__ == "__main__":
    find_all([r["clip"] for r in crashes()] + normal("tune") + normal("test"))
