"""The pictures of the Architecture page and of the steps on the Violations page, made from our real clips and samples.

    .venv/bin/python training/flow_pictures.py       after engine/run.py, training/samples.py and training/wrong_side_clips.py
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
import photo as P  # noqa: E402

PUBLIC = ROOT / "web/public"
OUT, SIZE = PUBLIC / "flow", (720, 450)
RED, WHITE, GREEN, AMBER, BLUE = (48, 36, 224), (255, 255, 255), (80, 160, 18), (0, 183, 255), (220, 101, 23)


def save(name, im, at=0.5):
    """Fills a 16:10 field; at says which part stays, 0 the top and 1 the bottom."""
    k = max(SIZE[0] / im.shape[1], SIZE[1] / im.shape[0])
    q = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
    y, x = int((q.shape[0] - SIZE[1]) * at), (q.shape[1] - SIZE[0]) // 2
    cv2.imwrite(str(OUT / f"{name}.webp"), q[y:y + SIZE[1], x:x + SIZE[0]], [cv2.IMWRITE_WEBP_QUALITY, 82])


def rect(im, b, colour, text=None, line=4):
    x1, y1, x2, y2 = (int(v) for v in b[:4])
    cv2.rectangle(im, (x1, y1), (x2, y2), colour, line)
    if text:
        s = line / 5
        (w, h), _ = cv2.getTextSize(text, cv2.FONT_HERSHEY_DUPLEX, s, 1)
        y = max(y1, h + 14)
        cv2.rectangle(im, (x1 - line // 2, y - h - 12), (x1 + w + 10, y), colour, -1)
        cv2.putText(im, text, (x1 + 4, y - 6), cv2.FONT_HERSHEY_DUPLEX, s, WHITE if colour not in (AMBER, WHITE) else (20, 20, 20), max(1, line // 4), cv2.LINE_AA)


def frame(clip, t):
    v = cv2.VideoCapture(str(PUBLIC / "footage" / clip / "video.mp4"))
    v.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
    data = json.loads((PUBLIC / "footage" / clip / "detections.json").read_text())
    im = v.read()[1]
    return im, data, im.shape[0] / data["source"]["height"]


def at(data, t):
    return min(data["frames"], key=lambda f: abs(f["t"] - t))["objects"]


def zoomed(im, grow=0.62, x=0.5, y=0.6):
    h, w = im.shape[:2]
    a, b = int(w * grow), int(h * grow)
    x1, y1 = int((w - a) * x), int((h - b) * y)
    return im[y1:y1 + b, x1:x1 + a]


def road():
    t = 14.0
    for i in range(3):
        save(f"frame-{i + 1}", zoomed(frame("mandalay", t - 0.8 + 0.4 * i)[0]))
    im, data, k = frame("mandalay", t)
    found, follow = im.copy(), im.copy()
    for o in at(data, t):
        b = [v * k for v in o["bbox"]]
        rect(found, b, AMBER if o["cls"] == "two_wheeler" else WHITE)
        trail = [((q["bbox"][0] + q["bbox"][2]) / 2 * k, q["bbox"][3] * k) for f in data["frames"] if t - 2.5 < f["t"] <= t for q in f["objects"] if q["track_id"] == o["track_id"]]
        if len(trail) > 4:
            cv2.polylines(follow, [np.int32(trail)], False, AMBER, 6, cv2.LINE_AA)
        rect(follow, b, WHITE, f"#{o['track_id']}")
    save("found", zoomed(found))
    save("follow", zoomed(follow))
    im, data, k = frame("mumbai", 4.9)
    for o in at(data, 4.9):
        kmh = o.get("speed_kmh")
        rect(im, [v * k for v in o["bbox"]], RED if kmh and kmh > 43 else WHITE, f"{kmh:.0f} km/h" if kmh else None)
    save("speed", zoomed(im, 0.75))


def near():
    models = P.Models()
    for name, sample, what in (("heads", "no-helmet-7", "heads"), ("three", "three-2", "three"), ("phone", "phone-1", "phone"), ("plate", "no-helmet-5", "plate"), ("cut", "no-helmet-5", None)):
        im = cv2.imread(str(PUBLIC / f"samples/{sample}.jpg"))
        bike = P.check(models, im)[0][0]
        if what == "heads":
            for h in bike["heads"]:
                rect(im, h["box"], GREEN if h["helmet"] else RED, "Helmet" if h["helmet"] else "No helmet", 5)
        if what == "three":
            rect(im, bike["box"], RED, "Three on a bike", 6)
            for h in bike["heads"]:
                rect(im, h["box"], AMBER, None, 5)
        if what == "phone":
            rect(im, bike["phone"], RED, "Phone", 5)
        if what == "plate":
            b = bike["plate"]["box"]
            rect(im, b, BLUE, None, 5)
            w = b[2] - b[0]
            crop = im[int(max(0, b[1] - w)):int(b[3] + 0.4 * w), int(max(0, b[0] - 1.1 * w)):int(b[2] + 0.6 * w)]
            save(name, crop, 1)
            continue
        save(name, im, 0.0 if what else 0.12)


def crash():
    from ultralytics import YOLO
    sys.path.insert(0, str(ROOT / "training"))
    import crash as C
    im = cv2.imread(str(PUBLIC / "crash/jilin/18.jpg"))
    looks = C.judge(YOLO(ROOT / "models/yolo/yolo11s.pt"), YOLO(ROOT / "models/trained/crash.pt"), im)
    for b, q in reversed(looks):
        rect(im, b, RED if q >= C.SURE else WHITE, f"Crash {100 * q:.0f}%" if q >= C.SURE else None)
    save("crash", im[0:430, 230:920])


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    road()
    near()
    crash()
    save("way", cv2.imread(str(PUBLIC / "oneway/wrong-1.webp")))
    print(sorted(p.name for p in OUT.iterdir()))
