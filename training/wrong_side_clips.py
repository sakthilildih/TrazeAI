"""Cuts a short clip of every wrong-way rider that the one-way rule found, for the Violations page.

    .venv/bin/python training/wrong_side_clips.py          after training/test_one_way.py, which looks at the videos

Same four CATTAC videos (Hugging Face, Apache 2.0) and the same rule as in the test. Only right alarms are cut; the test
result on the website also counts the riders it missed. Heads and number plates are blurred. Nothing is staged: the box
turns red at the moment the rule was sure.
"""
import json
import pickle
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "engine"), str(ROOT / "training")]
import rules as R  # noqa: E402
import run  # noqa: E402
import see  # noqa: E402
from test_one_way import CLIPS, KEEP, VIDEOS, judge  # noqa: E402

OUT, LIST = ROOT / "web/public/oneway", ROOT / "web/src/content/oneway.json"
MOST, SIZE, RATE = 5, (1280, 720), 15  # clips from one video, size and pictures a second
RED, AMBER, GREEN = (48, 36, 224), (0, 183, 255), (90, 160, 40)


def found(clip):
    """The right alarms of one video, with the way the traffic goes."""
    pictures = pickle.loads((KEEP / f"{clip}.pkl").read_bytes())
    seen, names = see.follow(pictures)
    users = {i: s for i, s in run.real_users(seen, names).items() if names[i] != "person"}
    flow, events = R.wrong_way(users, pictures[0]["size"])
    _, riders, wrong, got = judge(clip)
    out = []
    for i in wrong & got:
        e, s = events[i], users[i]
        ways = [a[0] for q in s if (a := flow.arrow(q["foot"], i)) is not None and a[0] is not None]
        way = np.mean(ways, 0)
        out.append(dict(clip=clip, id=int(i), t=float(e["t"]), learned=e["details"]["learned_from"], metres=e["details"]["distance_m"], way=(way / np.linalg.norm(way)).tolist(),
                        boxes=[(float(q["t"]), [float(v) for v in q["box"]]) for q in s], wide=pictures[0]["size"][0]))
    return sorted(out, key=lambda e: -np.mean([b[3] - b[1] for _, b in e["boxes"]]))[:MOST]


def arrow(im, at, way, long, colour):
    a, b = np.array(at) - np.array(way) * long / 2, np.array(at) + np.array(way) * long / 2
    for c, w in ((255, 255, 255), 16), (colour, 9):
        cv2.arrowedLine(im, [int(v) for v in a], [int(v) for v in b], c, w, cv2.LINE_AA, tipLength=0.35)


def sign(im, text, x, y, colour, ink=(255, 255, 255)):
    (w, h), _ = cv2.getTextSize(text, cv2.FONT_HERSHEY_DUPLEX, 0.75, 1)
    x, y = int(np.clip(x, 6, SIZE[0] - w - 22)), int(max(y, h + 18))
    cv2.rectangle(im, (x, y - h - 14), (x + w + 16, y), colour, -1)
    cv2.putText(im, text, (x + 8, y - 8), cv2.FONT_HERSHEY_DUPLEX, 0.75, ink, 1, cv2.LINE_AA)


def cut(e, eyes, name):
    v = cv2.VideoCapture(str(next(VIDEOS.glob(f"{e['clip']}.*"))))
    times, boxes = np.array([t for t, _ in e["boxes"]]), np.array([b for _, b in e["boxes"]])
    start, end = max(times[0] - 0.3, e["t"] - 4.5), min(times[-1] + 0.3, e["t"] + 3.5)
    v.set(cv2.CAP_PROP_POS_MSEC, start * 1000)
    k, film, still, best = SIZE[0] / v.get(3), run.ffmpeg(OUT / f"{name}.mp4", *SIZE, RATE), None, 0
    trail, step = [], 0
    while True:
        ok, full = v.read()
        t = v.get(cv2.CAP_PROP_POS_MSEC) / 1000
        if not ok or t > end:
            break
        if t < start + step / RATE:
            continue
        step += 1
        people = eyes("people", [full], 1280, 0.12, [0])[0][:, :4]
        heads = [(np.array([x1 - 0.05 * (x2 - x1), y1, x2 + 0.05 * (x2 - x1), y1 + (0.3 if y2 - y1 > 1.2 * (x2 - x1) else 0.45) * (y2 - y1)]), "plate") for x1, y1, x2, y2 in people]
        signs = [(p, "plate") for size in (1280, 1920) for p in eyes("plates", [full], size, 0.1)[0][:, :4]]
        im = cv2.resize(run.blur(full, heads + signs), SIZE, interpolation=cv2.INTER_AREA)
        arrow(im, (84, 96), e["way"], 96, GREEN)
        sign(im, "Traffic goes this way", 150, 110, GREEN)
        if times[0] - 0.2 <= t <= times[-1] + 0.2:
            b = np.array([np.interp(t, times, boxes[:, j]) for j in range(4)]) * k
            sure = t >= e["t"]
            colour = RED if sure else AMBER
            trail.append([int((b[0] + b[2]) / 2), int(b[3])])
            cv2.polylines(im, [np.int32(trail)], False, colour, 4, cv2.LINE_AA)
            cv2.rectangle(im, [int(x) for x in b[:2]], [int(x) for x in b[2:]], colour, 4)
            sign(im, "Wrong side" if sure else "Checking", b[0], b[1] - 4, colour, (255, 255, 255) if sure else (30, 30, 30))
            if sure and b[3] - b[1] > best and b[3] < SIZE[1] - 8:
                best, still = b[3] - b[1], im.copy()
        film.stdin.write(im.tobytes())
    film.stdin.close()
    film.wait()
    cv2.imwrite(str(OUT / f"{name}.webp"), cv2.resize(still if still is not None else im, (960, 540), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 80])
    return dict(name=name, clip=e["clip"], at=round(e["t"] - start, 1), metres=e["metres"], learned=e["learned"])


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    keep = KEEP / "found.json"
    if not keep.exists():
        with ProcessPoolExecutor(4) as many:
            keep.write_text(json.dumps([e for es in many.map(found, CLIPS) for e in es]))
    eyes, n, rows = see.Eyes(), 0, []
    for n, e in enumerate(json.loads(keep.read_text()), 1):
        rows.append(cut(e, eyes, f"wrong-{n}"))
        print(rows[-1], flush=True)
    LIST.write_text(json.dumps(rows, indent=1) + "\n")
