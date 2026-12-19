"""Tests the one-way rule on real wrong-way riders: does it learn the direction of the road by itself, and who does it find?

    .venv/bin/python training/test_one_way.py

The videos are the four of CATTAC wrong-way-cycling (Hugging Face, Apache 2.0), 5 minutes each. Put them in
data/raw/cattac/extracted. The models look at them once (about 2 minutes a video on an Apple M5), then only the rules run.
A rider counts as wrong-way when the whole trip goes against the main direction of all riders. The rule never sees that:
it only knows what the other vehicles did at each place on the road.
"""
import json
import pickle
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
import rules as R  # noqa: E402
import run  # noqa: E402
import see  # noqa: E402

VIDEOS, KEEP, RESULT = ROOT / "data/raw/cattac/extracted", ROOT / "engine/cache/one_way", ROOT / "web/src/content/test-results.json"
CLIPS = ("140-6", "78-2", "93-4", "96-12")


def judge(clip):
    pictures = pickle.loads((KEEP / f"{clip}.pkl").read_bytes())
    seen, names = see.follow(pictures)
    users = {i: s for i, s in run.real_users(seen, names).items() if names[i] != "person"}
    trips = {i: s[-1]["foot"] - s[0]["foot"] for i, s in users.items() if names[i] in ("two_wheeler", "bicycle")}
    tall = {i: np.mean([q["box"][3] - q["box"][1] for q in users[i]]) for i in trips}
    trips = {i: v for i, v in trips.items() if np.linalg.norm(v) >= 1.2 * tall[i]}
    main = sum(v / np.linalg.norm(v) for v in trips.values())
    main = main / np.linalg.norm(main)
    wrong = {i for i, v in trips.items() if v @ main / np.linalg.norm(v) < -0.3}
    found = {i for i in R.wrong_way(users, pictures[0]["size"])[1] if names[i] in ("two_wheeler", "bicycle")}
    return clip, len(trips), wrong, found


if __name__ == "__main__":
    KEEP.mkdir(parents=True, exist_ok=True)
    eyes = None
    for c in CLIPS:
        if not (KEEP / f"{c}.pkl").exists():
            eyes = eyes or see.Eyes()
            KEEP.joinpath(f"{c}.pkl").write_bytes(pickle.dumps(see.look_at(next(VIDEOS.glob(f"{c}.*")), eyes, walkers=False, riders=False)))
    with ProcessPoolExecutor(4) as many:
        rows = list(many.map(judge, CLIPS))
    for clip, n, wrong, found in rows:
        print(f"{clip:6} {n:4} riders, {len(wrong):2} go the wrong way, found {len(wrong & found):2}, false alarms {sorted(found - wrong)}")
    riders, real, right, alerts = (sum(x) for x in zip(*((n, len(w), len(w & f), len(f)) for _, n, w, f in rows)))
    print(f"all: {right} of {real} found, {alerts - right} false alarms among {riders} riders")
    data = json.loads(RESULT.read_text())
    data["wrong_side"] = dict(minutes=20, riders=riders, right=[right, alerts], caught=[right, real])
    RESULT.write_text(json.dumps(data, indent=2) + "\n")
