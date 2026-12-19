"""The crashes that a visitor can run the crash model on (page "Crash alerts").

    .venv/bin/python training/crash_scenes.py

The Jilin video is in the public domain (Wikimedia Commons), so its pictures are in this repository. The others are from
the Kaggle dataset "Accident Detection From CCTV Footage", belong to their authors and stay on this computer. All of them
are crashes the model never saw, and "normal" is a calm road from HELMET (CC BY 4.0) that it never saw either. Heads and number plates are blurred. Five pictures a second.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "engine"), str(ROOT / "training"), str(ROOT / "rules")]
import clips  # noqa: E402
import crash as C  # noqa: E402
import run  # noqa: E402
import see  # noqa: E402

PUBLIC = ROOT / "web/public"
JILIN = next((ROOT / "samples/commons").glob("Jilin*"))


def scenes():
    v = cv2.VideoCapture(str(JILIN))
    pictures = []
    for t in np.arange(2.6, 7.4, 0.2):
        v.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
        pictures.append(v.read()[1])
    yield "jilin", PUBLIC / "crash", pictures
    yield "normal", PUBLIC / "crash", [im for _, im in clips.pictures("helmet/Bago_urban_43")][:24]
    s = C.sequences()
    for name, a, b in (("test23", 1, 28), ("test25", 10, 31)):
        yield name, PUBLIC / "footage/crash", [cv2.imread(str(f)) for n, _, f in s[name] if a <= n <= b]


if __name__ == "__main__":
    from ultralytics import YOLO
    eyes, finder, model = see.Eyes(), YOLO(ROOT / "models/yolo/yolo11s.pt"), YOLO(ROOT / "models/trained/crash.pt")
    for name, folder, pictures in scenes():
        to = folder / name
        to.mkdir(parents=True, exist_ok=True)
        seen, alarms = [], []
        for i, im in enumerate(pictures):
            people = eyes("people", [im], 1280, 0.1, [0])[0][:, :4]
            heads = [(np.array([a, b, c, b + 0.3 * (d - b)]), "plate") for a, b, c, d in people]
            plates = [(p, "plate") for p in eyes("plates", [im], 1280, 0.12)[0][:, :4] if p[2] - p[0] < 0.12 * im.shape[1]]
            im = run.blur(im, heads + plates)
            cv2.imwrite(str(to / f"{i + 1:02d}.jpg"), im, [cv2.IMWRITE_JPEG_QUALITY, 86])
            seen.append(C.judge(finder, model, cv2.imread(str(to / f"{i + 1:02d}.jpg"))))
            if C.alert(seen):
                alarms.append(i + 1)
        (to / "list.json").write_text(json.dumps(dict(pictures=len(pictures))))
        print(name, len(pictures), "pictures, best", " ".join(f"{100 * (s[0][1] if s else 0):.0f}" for s in seen), "alarms", alarms, flush=True)
