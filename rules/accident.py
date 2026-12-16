"""Finds accidents in a road video by watching how vehicles move.

Normal traffic is full of strange moments: hard braking, near misses, one vehicle hiding another. So one sign is
never enough. An alert needs two different ones:

  1. A hit. Two road users touch and stop closing in on each other at once, both pushed in opposite directions
     (track_collision). Or one vehicle loses speed faster than any brake can do it (sudden_stop).
  2. A vehicle that was moving now stands still (stillness).

  .venv/bin/python rules/accident.py VIDEO     check one video; saves a marked video and the alerts
  .venv/bin/python rules/accident.py --tune    score on the clips used to choose the limits
  .venv/bin/python rules/accident.py --test    score on clips that were never used to choose them
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cv2  # noqa: E402

import clips  # noqa: E402
from tracking import FOUR_WHEELS, PERSON, ROOT, Camera, Detector, Tracker, read_video  # noqa: E402

# How big a box usually is (square root of its area), in metres. It turns pixels into rough metres without
# measuring the road. For one camera it can be off by about a third, so every limit below leaves room for that.
METRES = {"car": 2.2, "bus": 4.5, "truck": 3.2, "motorcycle": 1.3, "bicycle": 1.2, "person": 0.9}
EPS = 0.05

# Chosen on the tuning clips only. Speeds are in rough metres a second.
LIMITS = dict(
    closing=2.5,    # two vehicles must be closing in at least this fast, and lose at least this much
    left=0.7,       # at most this part of the closing speed may be left after the hit
    opposite=0.5,   # pushed in opposite directions: 1 is exactly opposite
    push=0.2,       # both sides must feel the hit
    foot=1.0,       # both stand on about the same piece of road
    stop=5.0,       # speed one vehicle loses at once when it hits something that is not tracked
    rough=0.13,     # how shaky a box may be
    still=0.7,      # slower than this is standing still
    moved=1.8,      # it must have been faster than this before
    colour=0.55, size=0.6,  # it must still look like the same vehicle
    small=1 / 30,   # vehicles smaller than this part of the picture width are too far away
    wait=4.0,       # how long after the hit a vehicle may take to stand still
    quiet=30.0,     # one accident gives one alert
)


class Recent:
    """The last seconds of one track, as arrays."""

    def __init__(self, k, n=40):
        self.id, self.name, self.group, self.track = k.id, k.name, k.group, k
        self.t, self.box, self.hidden = np.array(k.t[-n:]), np.stack(k.box[-n:]).astype(float), np.stack(k.hidden[-n:])
        self.size = np.sqrt(((self.box[:, 2] - self.box[:, 0]) * (self.box[:, 3] - self.box[:, 1])).clip(1))
        self.ppm = self.size / METRES[self.name]
        self.born = k.t[0]

    def at(self, t):
        return np.array([np.interp(t, self.t, self.box[:, e]) for e in range(4)])


def slope(t, y):
    x = t - t.mean()
    v = (x[:, None] * (y - y.mean(0))).sum(0) / (x ** 2).sum()
    return v, np.abs(y - y.mean(0) - x[:, None] * v).mean(0)


def motion(p, t0, t1):
    """Speed just before and just after t0 in m/s, or None.

    A box can change because the vehicle moved, turned, or was partly hidden. So each side of the box is followed
    on its own, hidden sides are left out, and the side that changed least is believed.
    """
    a = np.flatnonzero((p.t <= t0 + EPS) & (p.t >= t0 - 0.8 - EPS))[-4:]
    b = np.flatnonzero((p.t >= t0 - EPS) & (p.t <= t1 + EPS))[:4]
    if len(a) < 3 or len(b) < 2 or p.t[b[-1]] - t0 < 0.4 - EPS or t0 - p.t[a[0]] < 0.4 - EPS:
        return None
    (e0, r0), (e1, _) = slope(p.t[a], p.box[a]), slope(p.t[b], p.box[b])
    ok0, ok1 = p.hidden[a].mean(0) <= 0.34, p.hidden[b].mean(0) <= 0.34
    w = np.r_[a, b]
    ppm, s = np.median(p.ppm[w]), np.median(p.size[w])
    v0, v1, sure, rough = np.zeros(2), np.zeros(2), np.zeros(2, bool), 0.0
    for ax in (0, 1):
        pairs = [(e1[g] - e0[f], f, g) for f in (ax, ax + 2) if ok0[f] for g in (ax, ax + 2) if ok1[g]]
        if not pairs:
            continue
        sure[ax] = True
        same = [x for x in pairs if x[1] == x[2]]
        if len(same) == 2 and same[0][0] * same[1][0] < 0:  # the box grew or shrank, the middle went on
            f = ax if r0[ax] < r0[ax + 2] else ax + 2
            v0[ax] = v1[ax] = e0[f]
        else:
            _, f, g = min(pairs, key=lambda x: abs(x[0]))
            v0[ax], v1[ax] = e0[f], e1[g]
        rough = max(rough, r0[f] / s)
    if not sure.any():
        return None
    look = np.stack(p.track.looks[-len(p.t):])[w].astype(float)
    n = len(a)
    return dict(v0=v0 / ppm, v1=v1 / ppm, sure=sure, rough=rough, ppm=ppm, gap=float(np.diff(p.t[b]).max()),
                look=float(np.abs(look[:n].mean(0) - look[n:].mean(0)).mean() / 64),
                grow=float(abs(np.log(p.size[b[-1]] / p.size[a[0]]))), seen=len(a) + len(b))


def carried(p, q):
    """How much of p is inside q most of the time: a rider on a two-wheeler, or passengers on a truck."""
    t = p.t[(p.t >= q.t[0]) & (p.t <= q.t[-1])]
    if not len(t):
        return 0.0
    a, b = p.box[np.isin(p.t, t)], np.stack([np.interp(t, q.t, q.box[:, e]) for e in range(4)], 1)
    w = (np.minimum(a[:, 2], b[:, 2]) - np.maximum(a[:, 0], b[:, 0])).clip(0)
    h = (np.minimum(a[:, 3], b[:, 3]) - np.maximum(a[:, 1], b[:, 1])).clip(0)
    return float((w * h / ((a[:, 2] - a[:, 0]) * (a[:, 3] - a[:, 1])) > (0.5 if q.group == FOUR_WHEELS else 0.2)).mean())


def collision(p, q, t0, t1):
    """What happened between two road users that touch at t0, or None if they do not touch."""
    a, b = p.at(t0), q.at(t0)
    s = np.sqrt(min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1])))
    gap = np.hypot(max(max(a[0], b[0]) - min(a[2], b[2]), 0), max(max(a[1], b[1]) - min(a[3], b[3]), 0))
    if gap > 0.15 * s:
        return None
    m, n = motion(p, t0, t1), motion(q, t0, t1)
    if m is None or n is None or not 0.45 < m["ppm"] / n["ppm"] < 2.2:  # one is much further away
        return None
    use = (m["sure"] & n["sure"]).astype(float)
    if not use.any():
        return None
    d = np.array([(b[0] + b[2] - a[0] - a[2]) / 2, (b[1] + b[3] - a[1] - a[3]) / 2])
    d /= np.linalg.norm(d) + 1e-6
    r0, r1 = (m["v0"] - n["v0"]) * use, (m["v1"] - n["v1"]) * use
    da, db = (m["v1"] - m["v0"]) * use, (n["v1"] - n["v0"]) * use
    ja, jb = float(np.linalg.norm(da)), float(np.linalg.norm(db))
    c0, c1 = float(r0 @ d), float(r1 @ d)
    return dict(kind="pair", t=t0, a=p, b=q, c0=c0, c1=c1, lost=c0 - c1, ja=ja, jb=jb, opp=-float(da @ db) / (ja * jb + 1e-6),
                s0=(float(np.linalg.norm(m["v0"])), float(np.linalg.norm(n["v0"]))),
                s1=(float(np.linalg.norm(m["v1"])), float(np.linalg.norm(n["v1"]))),
                rel0=float(np.linalg.norm(r0)), rel1=float(np.linalg.norm(r1)),
                ratio=float(max(m["ppm"] / n["ppm"], n["ppm"] / m["ppm"])), rough=max(m["rough"], n["rough"]),
                look=max(m["look"], n["look"]), grow=max(m["grow"], n["grow"]), gap=max(m["gap"], n["gap"]),
                foot=float(abs(a[3] - b[3]) / min(a[3] - a[1], b[3] - b[1])), ppm=min(m["ppm"], n["ppm"]),
                box=np.r_[np.minimum(a[:2], b[:2]), np.maximum(a[2:], b[2:])])


def stop(p, t0, t1):
    """How one vehicle changed its speed at t0."""
    m = motion(p, t0, t1)
    if m is None or not m["sure"].all():
        return None
    s0, s1 = float(np.linalg.norm(m["v0"])), float(np.linalg.norm(m["v1"]))
    return dict(kind="single", t=t0, a=p, b=None, s0=(s0,), s1=(s1,), lost=s0 - s1, jolt=float(np.linalg.norm(m["v1"] - m["v0"])),
                rough=m["rough"], look=m["look"], grow=m["grow"], gap=m["gap"], ppm=m["ppm"], box=p.at(t0))


def speed_now(p, t, window=1.0):
    """Speed over the last second, or None if it cannot be seen well."""
    i = np.flatnonzero(p.t >= t - window - EPS)
    if len(i) < 4 or p.t[-1] < t - 0.4 - EPS or p.t[i[-1]] - p.t[i[0]] < 0.6 * window:
        return None
    v, _ = slope(p.t[i], p.box[i])
    ok, out = p.hidden[i].mean(0) <= 0.5, np.zeros(2)
    for ax in (0, 1):
        c = [v[e] for e in (ax, ax + 2) if ok[e]]
        if not c:
            return None
        out[ax] = 0 if len(c) == 2 and c[0] * c[1] < 0 else min(c, key=abs)
    return float(np.linalg.norm(out) / np.median(p.ppm[i]))


def colours(looks):
    """The main colours of the middle of the box, dark to light. They stay the same when a car spins."""
    c = np.median(looks.astype(float), 0).reshape(6, 6, 3)[1:5, 1:5].reshape(16, 3)
    return c[np.argsort(c.sum(1))].reshape(4, 4, 3).mean(1)


def changed(p, t0, t):
    """How different the vehicle looks and how much its size changed between just before t0 and now."""
    looks = np.stack(p.track.looks[-len(p.t):])
    a, b = np.flatnonzero((p.t < t0 - EPS) & (p.t >= t0 - 1 - EPS)), np.flatnonzero(p.t >= t - 0.8 - EPS)
    if not len(a) or not len(b):
        return 9.0, 9.0
    return (float(np.abs(colours(looks[a]) - colours(looks[b])).mean() / 64),
            float(abs(np.log(np.median(p.size[b]) / np.median(p.size[a])))))


class Accidents:
    """Watches one camera. Call update() for every frame; it returns the new alerts."""

    def __init__(self, wh, limits=LIMITS):
        self.wh, self.lim, self.tracker, self.hits, self.done = wh, limits, Tracker(tuple(wh)), [], []

    def update(self, t, boxes, looks, change=0.0):
        if change > 35:  # the video was cut, or the camera turned away
            self.tracker.tracks, self.hits = [], []
        self.tracker.update(t, boxes, looks)
        now = {k.id: Recent(k) for k in self.tracker.tracks if len(k.t) >= 4}
        for wait in (0.6, 1.2):  # 1.2 is for a vehicle that was hidden just after the hit
            self.find_hits(t - wait, wait, list(now.values()))
        self.hits = [h for h in self.hits if t - h["t"] <= self.lim["wait"] + EPS]
        self.done = [d for d in self.done if t - d["t"] < self.lim["quiet"]]
        out = []
        for h in self.hits:
            if t - h["t"] < 1 - EPS or self.reported(h):
                continue
            for n, k in enumerate(h["ids"]):
                p = now.get(k)
                v = speed_now(p, t) if p and h["s0"][n] >= self.lim["moved"] else None
                colour, size = changed(p, h["t"], t) if v is not None else (9, 9)
                ok = v is not None and v <= self.lim["still"] and colour <= self.lim["colour"] and size <= self.lim["size"]
                h["still"][n] = h["still"][n] + 1 if ok else 0
            if max(h["still"]) >= 3:
                self.done.append(h)
                out.append(self.alert(h, t))
        return out

    def reported(self, h):
        return any(set(h["ids"]) & set(d["ids"]) or (overlap1(h["box"], d["box"])) for d in self.done)

    def find_hits(self, t0, wait, now):
        lim = self.lim
        here = [p for p in now if p.t[0] <= t0 - 0.35 and p.t[-1] >= t0 + 0.35
                and p.group != PERSON and p.size[-1] >= lim["small"] * self.wh[0]]
        for i, p in enumerate(here):
            if p.group == FOUR_WHEELS:
                e = stop(p, t0, t0 + wait)
                if e and e["lost"] >= lim["stop"] and e["s1"][0] <= 0.5 * e["s0"][0] and e["rough"] <= lim["rough"]:
                    self.hits.append(e | dict(ids=[p.id], names=[p.name], still=[0]))
            for q in here[i + 1:]:
                e = collision(p, q, t0, t0 + wait)
                if e and min(e["lost"], e["c0"]) >= lim["closing"] and e["c1"] <= lim["left"] * e["c0"] \
                        and e["opp"] >= lim["opposite"] and min(e["ja"], e["jb"]) >= lim["push"] \
                        and e["foot"] <= lim["foot"] and e["rough"] <= lim["rough"]:
                    self.hits.append(e | dict(ids=[p.id, q.id], names=[p.name, q.name], still=[0, 0]))

    def alert(self, h, t):
        """The crash part of an event, as in docs/API_CONTRACT.md section 6, plus the hit time and place."""
        pair = h["kind"] == "pair"
        score = 0.5 + 0.5 * min(1.0, h["lost"] / (2 * self.lim["closing" if pair else "stop"]))
        return dict(
            score=round(score, 2), hit_at=round(h["t"], 1), alerted_at=round(t, 1), box=[int(x) for x in h["box"]],
            signals=[dict(kind="track_collision", value=round(h["lost"], 1) if pair else 0, fired=pair),
                     dict(kind="sudden_stop", value=0 if pair else round(h["lost"], 1), fired=not pair),
                     dict(kind="stillness", value=1, fired=True)],
            vehicles=[dict(track_id=i, cls=c, plate=None, documents=None) for i, c in zip(h["ids"], h["names"])])


def overlap1(a, b):
    return min(a[2], b[2]) > max(a[0], b[0]) and min(a[3], b[3]) > max(a[1], b[1])


def run_clip(name):
    """Alerts for one saved clip, and how long the clip is in seconds."""
    frames, wh = clips.seen(name)
    watch = Accidents(wh)
    alerts = [a for t, b, l, _, change in frames for a in watch.update(t, b, l, change)]
    return name, alerts, frames[-1][0] - frames[0][0] + 0.2


def score(split):
    rows, found, waits = clips.crashes(split), 0, []
    print(f"Crash clips ({split})")
    for r in rows:
        _, alerts, _ = run_clip(r["clip"])
        right = [a for a in alerts if -0.7 < a["hit_at"] - r["crash_at"] < 4 and near(a["box"], r)]
        found += bool(right)
        if right:
            waits.append(right[0]["alerted_at"] - r["crash_at"])
        other = [a["hit_at"] for a in alerts if a not in right]
        print(f"  {'FOUND ' if right else 'missed'} {r['clip'].split('/')[1][:28]:28} {r['what']}" + (f"  (also at {other})" if other else ""))
    names = clips.normal(split)
    with ProcessPoolExecutor(5) as pool:
        normal = list(pool.map(run_clip, names, chunksize=4))
    hours, false = sum(n[2] for n in normal) / 3600, [(n[0], a) for n in normal for a in n[1]]
    for name, a in false:
        print(f"  false alarm {name} at {a['hit_at']} s: {[v['cls'] + str(v['track_id']) for v in a['vehicles']]}")
    print(f"Found {found} of {len(rows)} crashes. {len(false)} false alarms in {hours:.2f} hours of normal traffic"
          f" ({len(false) / hours:.1f} an hour). Crash to alert: {np.median(waits) if waits else 0:.1f} s (middle value).")


def near(box, r):
    return np.hypot(max(box[0] - r["x"], r["x"] - box[2], 0), max(box[1] - r["y"], r["y"] - box[3], 0)) < 60


def hide(im, box):
    x1, y1, x2, y2 = [max(int(v), 0) for v in box]
    part = im[y1:y2, x1:x2]
    if part.size:
        small = cv2.resize(part, (4, 4), interpolation=cv2.INTER_AREA)
        im[y1:y2, x1:x2] = cv2.resize(small, part.shape[1::-1], interpolation=cv2.INTER_NEAREST)


def check_video(frames, name):
    """Runs on any video. Faces and plates are hidden in the saved copy."""
    from ultralytics import YOLO
    out = ROOT / "runs/accident/out"
    out.mkdir(parents=True, exist_ok=True)
    detect, camera, plates = Detector(), Camera(), YOLO(str(ROOT / "models/trained/plate.pt"))
    watch = video = None
    alerts = []
    for t, im in frames:
        if watch is None:
            watch = Accidents(im.shape[1::-1])
            video = cv2.VideoWriter(str(out / f"{name}.mp4"), cv2.VideoWriter_fourcc(*"avc1"), 5, im.shape[1::-1])
        _, change = camera(im)
        boxes, looks = detect([im])[0]
        for a in watch.update(t, boxes, looks, change):
            alerts.append(a)
            print(f"ACCIDENT at {a['hit_at']} s, alert at {a['alerted_at']} s, score {a['score']}: "
                  + " and ".join(v["cls"] for v in a["vehicles"]))
        for b in plates.predict(im, conf=0.15, imgsz=960, device="mps", verbose=False)[0].boxes.xyxy.tolist():
            hide(im, b)
        for b in boxes[boxes[:, 5] == 0]:
            hide(im, (b[0], b[1], b[2], b[1] + 0.3 * (b[3] - b[1])))
        red = {v["track_id"] for a in alerts if t - a["alerted_at"] < 10 for v in a["vehicles"]}
        for k in watch.tracker.tracks:
            if k.t[-1] == t and k.group != PERSON:
                x1, y1, x2, y2 = k.box[-1].astype(int).tolist()
                cv2.rectangle(im, (x1, y1), (x2, y2), (0, 0, 255) if k.id in red else (200, 200, 200), 3 if k.id in red else 1)
        if red:
            cv2.rectangle(im, (0, 0), (330, 44), (0, 0, 200), -1)
            cv2.putText(im, "ACCIDENT ALERT", (12, 32), cv2.FONT_HERSHEY_SIMPLEX, 1, (255, 255, 255), 2)
        video.write(im)
    if video is None:
        raise SystemExit("No pictures in this video")
    video.release()
    (out / f"{name}.json").write_text(json.dumps(alerts, indent=2))
    print(f"{len(alerts)} accident(s). Saved {out / name}.mp4 and .json")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    if sys.argv[1] in ("--tune", "--test"):
        score(sys.argv[1][2:])
    elif sys.argv[1].startswith("kaggle/"):
        check_video(clips.pictures(sys.argv[1]), sys.argv[1].split("/")[1])
    else:
        check_video(read_video(sys.argv[1]), Path(sys.argv[1]).stem)
