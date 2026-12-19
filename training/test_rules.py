"""Tests the whole engine, models and rules together, on street video that no model was trained on.

    .venv/bin/python training/test_rules.py look            run the models on the clips (about 12 minutes on an Apple M5)
    .venv/bin/python training/test_rules.py score           score the rules on the test clips, and write the result for the website
    .venv/bin/python training/test_rules.py score tuning    the same on the clips that were used to choose the settings

The clips come from the HELMET dataset (Myanmar): 24 random validation clips and 24 clips with three people on a bike
to choose the settings, and 36 random test clips for the score. Put data_split.csv, annotation.zip and image/part_*.zip
in data/raw/helmet, see docs/DATASETS.md.
"""
import collections
import csv
import io
import json
import pickle
import random
import sys
import time
import zipfile
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
import rules as R  # noqa: E402
import run  # noqa: E402
import see  # noqa: E402

DATA, KEEP, RESULT = ROOT / "data/raw/helmet", ROOT / "engine/cache/helmet_test", ROOT / "web/src/content/test-results.json"
PARTS = dict(validation=24, triple=24, test=36)


def labels(zipped, clip):
    """{bike: {picture: (box, label)}}, as people marked them."""
    out = collections.defaultdict(dict)
    for r in csv.DictReader(io.TextIOWrapper(zipped.open(f"annotation/{clip}.csv"), "utf-8")):
        x, y, w, h = (float(r[k]) for k in "xywh")
        out[r["track_id"]][int(float(r["frame_id"]))] = (np.array([x, y, x + w, y + h], np.float32), r["label"])
    return out


def choose(zipped):
    """The same random clips every time."""
    rows = list(csv.DictReader(open(DATA / "data_split.csv")))
    clip, part = list(rows[0])[0], list(rows[0])[-1]
    random.seed(18)
    pick = {p: random.sample(sorted(r[clip] for r in rows if r[part] == p), PARTS[p]) for p in ("validation", "test")}
    full = []
    for c in (r[clip] for r in rows if r[part] == "training"):
        for bike in labels(zipped, c).values():
            if sum(l.count("Helmet") >= 3 and b[3] - b[1] >= see.NEAR for b, l in bike.values()) >= 12:
                full.append(c)
                break
    random.seed(18)
    return dict(pick, triple=random.sample(sorted(full), PARTS["triple"]))


def look():
    KEEP.mkdir(parents=True, exist_ok=True)
    pick = choose(zipfile.ZipFile(DATA / "annotation.zip"))
    where = {}
    for z in sorted((DATA / "image").glob("part_*.zip")):
        f = zipfile.ZipFile(z)
        for n in f.namelist():
            if n.endswith(".jpg"):
                where.setdefault(n.split("/")[-2], (f, []))[1].append(n)
    eyes, t0 = see.Eyes(), time.time()
    for part, clip in [(p, c) for p in ("test", "validation", "triple") for c in pick[p]]:
        out = KEEP / f"{part}_{clip}.pkl"
        old = pickle.loads(out.read_bytes()) if out.exists() else None
        if old and all("three" in c for p in old for c in p["close"].values() if "heads" in c):
            continue
        f, names = where[clip]
        names = sorted(names, key=lambda n: int(Path(n).stem))
        see.video = lambda path, fps=10: ((int(Path(n).stem) / 10, cv2.imdecode(np.frombuffer(f.read(n), np.uint8), 1)) for n in names)
        if old:  # looked at before the rider model was there: only that model is missing
            for p, (_, im) in zip(old, see.video(None)):
                js = [j for j, c in p["close"].items() if "heads" in c]
                for j, v in zip(js, eyes.three(im, p["det"][js, :4])):
                    p["close"][j]["three"] = v
            out.write_bytes(pickle.dumps(old))
            continue
        out.write_bytes(pickle.dumps(see.look_at(None, eyes, walkers=False, say=lambda *a, **k: None)))
        print(part, clip, round(time.time() - t0), "s", flush=True)


def bikes_in(parts):
    """Every labelled bike with the engine's tracks on it, and the engine's tracks that nobody labelled."""
    zipped, bikes, loose, clips = zipfile.ZipFile(DATA / "annotation.zip"), [], [], 0
    for path in sorted(p for part in parts for p in KEEP.glob(part + "_*.pkl")):
        clip, clips = path.stem.split("_", 1)[1], clips + 1
        seen, names = see.follow(pickle.loads(path.read_bytes()))
        R.one_owner(seen, names)
        seen, marked, facts = run.real_users(seen, names), labels(zipped, clip), {}
        for k, pictures in marked.items():
            near = [v for v in pictures.values() if v[0][3] - v[0][1] >= see.NEAR]
            label = collections.Counter(v[1] for v in near or pictures.values()).most_common(1)[0][0]
            facts[k] = dict(no_helmet="NoHelmet" in label, triple_riding=label.count("Helmet") >= 3, near=len(near) >= 10, tracks=[])
        for i, sights in seen.items():
            if names[i] != "two_wheeler":
                continue
            hits = collections.Counter()
            for s in sights:
                here = [(k, v[int(round(s["t"] * 10))][0]) for k, v in marked.items() if int(round(s["t"] * 10)) in v]
                if here:
                    cover = see.share(s["box"], np.stack([b for _, b in here]))
                    if cover.max() > 0.3:
                        hits[here[int(cover.argmax())][0]] += 1
            best = hits.most_common(1)
            (facts[best[0][0]]["tracks"] if best and best[0][1] >= 0.4 * len(sights) else loose).append(R.judged(sights))
        bikes += facts.values()
    return bikes, loose, clips


def score(rule, kind, bikes, loose, least=0):
    """(alerts that were right, all alerts), (real cases caught, all real cases near enough to judge)"""
    fired = [any((e := rule(t)) and e["confidence"] >= least for t in b["tracks"]) for b in bikes]
    stray = sum(bool((e := rule(t)) and e["confidence"] >= least) for t in loose)  # an alert on something nobody labelled counts as wrong
    right, real = sum(f and b[kind] for f, b in zip(fired, bikes)), [f for f, b in zip(fired, bikes) if b[kind] and b["near"]]
    return dict(right=[right, sum(fired) + stray], caught=[sum(real), len(real)])


if __name__ == "__main__":
    if sys.argv[1:2] == ["look"]:
        look()
    elif sys.argv[1:2] == ["score"]:
        tuning = sys.argv[2:] == ["tuning"]
        bikes, loose, clips = bikes_in(("validation", "triple") if tuning else ("test",))
        result = dict(clips=clips, bikes=len(bikes))
        for kind, rule, table in (("no_helmet", R.no_helmet, R.HELMET_RIGHT), ("triple_riding", R.triple_riding, R.TRIPLE_RIGHT)):
            result[kind] = dict(score(rule, kind, bikes, loose), board_right=score(rule, kind, bikes, loose, table[0][1])["right"])
        print(json.dumps(result, indent=1))
        if not tuning:
            RESULT.write_text(json.dumps(json.loads(RESULT.read_text()) | result, indent=2) + "\n")
    else:
        print(__doc__)
