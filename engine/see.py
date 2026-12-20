"""What the engine sees: vehicles, people, heads and phones, followed from frame to frame.

Two-wheelers get a second look. Each one is cut out of the full-size picture, enlarged, and checked again,
because a head is only 20 to 30 pixels wide in a road view.
"""
import os
import sys
from collections import defaultdict
from pathlib import Path

os.environ.setdefault("YOLO_OFFLINE", "true")  # no usage reports, no surprise downloads

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "rules"))
import tracking as T  # noqa: E402

FPS = 10  # pictures checked each second
PERSON, BICYCLE, CAR, BIKE, BUS, TRUCK, AUTO = 0, 1, 2, 3, 5, 7, 80
# UVH-26 is trained on Indian CCTV. Its classes in the numbers the tracker uses:
UVH = {0: CAR, 1: CAR, 2: CAR, 3: CAR, 4: BUS, 5: TRUCK, 6: AUTO, 7: BIKE, 8: TRUCK, 9: BUS, 10: BUS, 11: BICYCLE, 12: CAR, 13: CAR}
NAME = {PERSON: "person", BICYCLE: "bicycle", CAR: "car", BIKE: "two_wheeler", BUS: "bus", TRUCK: "truck", AUTO: "three_wheeler"}
T.NAMES[AUTO], T.GROUP[AUTO] = "three_wheeler", T.FOUR_WHEELS
BARE, HELMET = 1, 2  # classes of the helmet model
NEAR = 70  # a bike must be this many pixels tall before I judge the people on it


class Eyes:
    """The trained models."""

    def __init__(self, device=None):
        import torch
        from ultralytics import YOLO
        device = device or ("cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu")
        files = dict(vehicles="uvh26/UVH-26-MV-YOLOv11-S.pt", people="yolo/yolo11m.pt", heads="trained/helmet.pt",
                     phones="trained/phone.pt", plates="trained/plate.pt", riders="trained/riders_far.pt")
        self.model = {k: YOLO(str(ROOT / "models" / f)) for k, f in files.items()}
        self.device = device

    def __call__(self, name, ims, size, conf, classes=None):
        """For each picture: rows of x1, y1, x2, y2, confidence, class."""
        r = self.model[name].predict(ims, imgsz=size, conf=conf, classes=classes, device=self.device, quantize=None if self.device == "cpu" else 16, verbose=False)
        return [x.boxes.data.cpu().numpy().astype(np.float32) for x in r]

    def closeups(self, name, ims, size, conf, classes=None, batch=6):
        """The same for small cut-outs. Always the same size and number at a time, or the Mac's memory fills up."""
        out = []
        for i in range(0, len(ims), batch):
            some, pads = ims[i:i + batch], []
            sheet = np.full((batch, size, size, 3), 114, np.uint8)
            for q, im in zip(sheet, some):
                k = size / max(im.shape[:2])
                small = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_LINEAR if k > 1 else cv2.INTER_AREA)[:size, :size]
                y, x = (size - small.shape[0]) // 2, (size - small.shape[1]) // 2
                q[y:y + small.shape[0], x:x + small.shape[1]] = small
                pads.append((k, x, y))
            for (k, x, y), d in zip(pads, self(name, list(sheet), size, conf, classes)):
                d[:, [0, 2]] = (d[:, [0, 2]] - x) / k
                d[:, [1, 3]] = (d[:, [1, 3]] - y) / k
                out.append(d)
        return out


    def three(self, im, boxes):
        """How sure the rider model is, for each bike, that three or more people are on it. Its classes: one, three, two."""
        cuts = []
        for x1, y1, x2, y2 in boxes:
            w, h = 0.08 * (x2 - x1), 0.08 * (y2 - y1)
            cut = im[int(max(y1 - h, 0)):int(y2 + h), int(max(x1 - w, 0)):int(x2 + w)]
            k = 224 / max(cut.shape[:2])
            cut = cv2.resize(cut, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_LINEAR)[:224, :224]
            q = np.full((224, 224, 3), 114, np.uint8)
            y, x = (224 - cut.shape[0]) // 2, (224 - cut.shape[1]) // 2
            q[y:y + cut.shape[0], x:x + cut.shape[1]] = cut
            cuts.append(q)
        return [float(r.probs.data[1]) for r in self.model["riders"].predict(cuts, imgsz=224, device=self.device, verbose=False)] if cuts else []


class Steady:
    """Undoes camera movement: finds where a point of this picture lies in the reference picture."""

    def __init__(self, reference, scale=0.5):
        self.sift, self.match, self.k = cv2.SIFT_create(1500), cv2.BFMatcher(), scale
        self.ref, self.last = self.points(reference), np.eye(3)

    def points(self, im):
        g = cv2.resize(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY), None, fx=self.k, fy=self.k, interpolation=cv2.INTER_AREA)
        return self.sift.detectAndCompute(g, None)

    def __call__(self, im):
        (k, d), (k0, d0) = self.points(im), self.ref
        good = [p for p, q in self.match.knnMatch(d, d0, k=2) if p.distance < 0.75 * q.distance]
        if len(good) >= 30:
            a, b = (np.float32([x[getattr(p, n)].pt for p in good]) / self.k for x, n in ((k, "queryIdx"), (k0, "trainIdx")))
            h, ok = cv2.findHomography(a, b, cv2.RANSAC, 3)
            if h is not None and ok.sum() >= 25:
                self.last = h
        return self.last


def move(h, points):
    return cv2.perspectiveTransform(np.float32(points).reshape(-1, 1, 2), h).reshape(-1, 2)


def video(path, fps=FPS):
    """Yields (seconds, picture)."""
    v = cv2.VideoCapture(str(path))
    if not v.isOpened():
        raise SystemExit(f"Cannot open {path}. See engine/README.md for where to get the clip.")
    rate, i, due = v.get(cv2.CAP_PROP_FPS) or 25, 0, 0.0
    while v.grab():
        if i / rate >= due - 1e-6:
            ok, im = v.retrieve()
            if ok:
                yield i / rate, im
            due += 1 / fps
        i += 1


def inside(points, box, grow=0.0):
    w, h = box[2] - box[0], box[3] - box[1]
    return ((points[:, 0] > box[0] - grow * w) & (points[:, 0] < box[2] + grow * w)
            & (points[:, 1] > box[1] - grow * h) & (points[:, 1] < box[3] + grow * h))


def middle(d):
    return np.stack([(d[:, 0] + d[:, 2]) / 2, (d[:, 1] + d[:, 3]) / 2], 1)


def share(a, b):
    """Overlap of one box with many (shared area / joined area)."""
    w = (np.minimum(a[2], b[:, 2]) - np.maximum(a[0], b[:, 0])).clip(0)
    h = (np.minimum(a[3], b[:, 3]) - np.maximum(a[1], b[:, 1])).clip(0)
    s = w * h
    return s / (T.area(a) + T.area(b) - s + 1e-9)


def heads_on(bike, colour, grey):
    """The heads that belong to this bike. Each place is looked at twice, once in colour and once in grey: a black
    helmet looks like hair in one of them, but seldom in both. Rows: x1, y1, x2, y2, how sure that it is a head,
    class, how sure that it is bare (the less sure of the two looks)."""
    d = np.concatenate([np.c_[colour, np.zeros(len(colour))], np.c_[grey, np.ones(len(grey))]]).astype(np.float32)
    m = middle(d)
    d = d[inside(m, bike, 0.04) & (m[:, 1] < bike[1] + 0.62 * (bike[3] - bike[1]))]
    d, kept = d[np.argsort(-d[:, 4])], []
    while len(d):
        same = share(d[0], d) > 0.45
        one = d[same]
        looks = [one[(one[:, 5] == BARE) & (one[:, 6] == k), 4].max(initial=0) for k in (0, 1)]
        helmet, bare = one[one[:, 5] == HELMET, 4].max(initial=0), min(looks)
        kept.append([*d[0, :4], d[0, 4], BARE if bare > helmet else HELMET, bare])
        d = d[~same]
    return np.array(kept, np.float32).reshape(-1, 7)


def people_on(bike, d):
    """People on this bike found by plain YOLO, not those standing behind it."""
    if not len(d):
        return d
    w, t = bike[2] - bike[0], bike[3] - bike[1]
    cx, height = (d[:, 0] + d[:, 2]) / 2, d[:, 3] - d[:, 1]
    d = d[(cx > bike[0]) & (cx < bike[2]) & (d[:, 1] < bike[1] + 0.45 * t) & (d[:, 1] > bike[1] - 0.12 * t)
          & (d[:, 3] < bike[3] + 0.02 * t) & (height > 0.28 * t)]
    kept = []
    for p in d[np.argsort(-d[:, 4])]:
        if not kept or share(p, np.stack(kept)).max() < 0.7:
            kept.append(p)
    return np.array(kept, np.float32).reshape(-1, 6)


def phone_at_head(phones, heads):
    """Confidence of the best phone that is held beside a head. Mirrors and lamps near the handlebar do not count."""
    best = 0.0
    for p in phones:
        x, y, long = (p[0] + p[2]) / 2, (p[1] + p[3]) / 2, max(p[2] - p[0], p[3] - p[1])
        for h in heads:
            w, t = h[2] - h[0], h[3] - h[1]
            beside = 0.2 < abs(x - (h[0] + h[2]) / 2) / w < 0.85 and 0.25 < (y - h[1]) / t < 1.2
            if beside and 0.15 * t < long < 0.8 * t:
                best = max(best, float(p[4]))
    return best


def faces(path, largest=0.07):
    """Faces anywhere in the picture, also behind a windscreen. Only used to blur them."""
    out, net = {}, None
    for t, im in video(path):
        if net is None:
            net = cv2.FaceDetectorYN.create(str(ROOT / "models/yunet/face_detection_yunet_2023mar.onnx"), "", (im.shape[1], im.shape[0]), 0.5)
        _, f = net.detect(im)
        if f is not None:
            b = f[(f[:, 14] > 0.6) & (f[:, 2] < largest * im.shape[1]), :4]  # a larger "face" is something else
            out[t] = np.concatenate([b[:, :2], b[:, :2] + b[:, 2:]], 1)
    return out


# The vehicle model learned from far CCTV, where a bike is small. On a near camera every picture is made smaller, so that
# a near bike looks like a far one again: (input size, least and most height of a vehicle, as part of the picture).
NEAR_LOOKS = ((256, 0.50, 9), (416, 0.20, 0.75), (640, 0, 0.30))


def vehicles(eyes, im, near):
    """The vehicles in one picture, with the classes of the tracker."""
    if not near:
        v = eyes("vehicles", [im], 1280, 0.12)[0]
    else:
        looks = []
        for size, least, most in NEAR_LOOKS:
            d = eyes("vehicles", [im], size, 0.2)[0]
            tall = (d[:, 3] - d[:, 1]) / im.shape[0]
            looks.append(d[(tall >= least) & (tall < most)])
        v = np.concatenate(looks)
        v = v[np.argsort(-v[:, 4])]
    v[:, 5] = [UVH[int(c)] for c in v[:, 5]]
    return v[T.singles(v)]


def look_at(path, eyes, steady_at=None, walkers=True, riders=True, say=print, near_camera=False):
    """Runs the models on every picture. This is the slow part, so its result is saved and used again.
    walkers: also look for people on foot. riders: also look closely at the people on each two-wheeler."""
    out, steady = [], None
    if steady_at is not None:
        steady = Steady(next(im for t, im in video(path) if t >= steady_at))
    for n, (t, im) in enumerate(video(path)):
        v = vehicles(eyes, im, near_camera)
        if walkers:
            p = eyes("people", [im], 1280, 0.2, [PERSON, BICYCLE, BIKE])[0]
            two, p = p[p[:, 5] != PERSON], p[p[:, 5] == PERSON]
            foot = np.stack([(p[:, 0] + p[:, 2]) / 2, p[:, 1] + 0.7 * (p[:, 3] - p[:, 1])], 1)
            riding = np.zeros(len(p), bool)
            for b in v[np.isin(v[:, 5], (BIKE, BICYCLE)) & (v[:, 4] > 0.25)]:  # riders are part of the bike, not pedestrians
                riding |= inside(foot, b, 0.06)
            v = np.concatenate([v, p[~riding]])
        tall, wide = v[:, 3] - v[:, 1], v[:, 2] - v[:, 0]
        near = np.where(riders & (v[:, 5] == BIKE) & (v[:, 4] > 0.3) & (tall >= NEAR) & (wide < 1.6 * tall))[0]
        cuts = []
        for b, h in zip(v[near], tall[near]):
            x, y = int(max(b[0] - 0.1 * h, 0)), int(max(b[1] - 0.1 * h, 0))
            cuts.append((x, y, im[y:int(b[3] + 0.1 * h), x:int(b[2] + 0.1 * h)]))
        close, crops = {}, [c for *_, c in cuts]
        greys = [cv2.cvtColor(cv2.cvtColor(c, cv2.COLOR_BGR2GRAY), cv2.COLOR_GRAY2BGR) for c in crops]
        threes = eyes.three(im, v[near, :4])
        for j, p3, (x, y, _), hd, hg, ph, pe in zip(near, threes, cuts, eyes.closeups("heads", crops, 640, 0.15, [BARE, HELMET]),
                                                eyes.closeups("heads", greys, 640, 0.15, [BARE, HELMET]),
                                                eyes.closeups("phones", crops, 480, 0.15),
                                                eyes.closeups("people", crops, 416, 0.3, [PERSON])):
            for q in (hd, hg, ph, pe):
                q[:, [0, 2]] += x
                q[:, [1, 3]] += y
            heads = heads_on(v[j], hd, hg)
            close[int(j)] = dict(heads=heads, three=p3, people=people_on(v[j], pe),
                                 phone=phone_at_head(ph[ph[:, 5] == 0], np.concatenate([ph[ph[:, 5] == 1, :4], heads[:, :4]])))
        if walkers:  # is it a bicycle? Plain YOLO knows them better than the Indian vehicle model
            for j in np.where(np.isin(v[:, 5], (BIKE, BICYCLE)))[0]:
                same = two[share(v[j], two) > 0.3] if len(two) else two
                if len(same):
                    cycle = same[same[:, 5] == BICYCLE, 4].max(initial=0) - same[same[:, 5] == BIKE, 4].max(initial=0)
                    close.setdefault(int(j), {})["cycle"] = float(cycle)
        if walkers and n % 4 == 0:  # plates, only to blur them
            cars = [int(j) for j in np.where((v[:, 5] != PERSON) & (tall > 75))[0]]
            grey = cv2.cvtColor(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY), cv2.COLOR_GRAY2BGR)  # the plate model learned on grey pictures
            boxes = v[cars, :4].astype(int).clip(0)
            for j, b, r in zip(cars, boxes, eyes.closeups("plates", [grey[b[1]:b[3], b[0]:b[2]] for b in boxes], 512, 0.1)):
                close.setdefault(j, {})["plates"] = r[:, :4] + np.array([b[0], b[1], b[0], b[1]], np.float32)
        out.append(dict(t=t, det=v, look=T.look(im, v[:, :4]), close=close, size=(im.shape[1], im.shape[0]),
                        camera=steady(im) if steady and n % 2 == 0 else steady.last if steady else np.eye(3)))
        if n % 50 == 0:
            say(f"  {t:5.1f} s", flush=True)
    return out


def follow(pictures, cuts=()):
    """Joins the sightings of each road user. Returns one list per road user, and what each of them is."""
    seen, votes, tracker, shift, cuts = defaultdict(list), {}, None, 0, list(cuts)
    for p in pictures:
        t, det = p["t"], p["det"]
        if tracker is None or (cuts and t >= cuts[0] - 1e-6):  # a new tracker after each cut in the film
            if tracker is not None:
                cuts.pop(0)
                shift += tracker.next_id
            tracker = T.Tracker(p["size"])
        for k in tracker.update(t, det, p["look"]):
            b = k.box[-1]
            j = int(np.abs(det[:, :4] - b).sum(1).argmin())
            votes[k.id + shift] = k.votes
            seen[k.id + shift].append(dict(t=t, box=b, conf=k.conf[-1], hidden=k.hidden[-1],
                                           foot=move(p["camera"], [[(b[0] + b[2]) / 2, b[3]]])[0], **p["close"].get(j, {})))
    names = {i: NAME[max(v, key=v.get)] for i, v in votes.items()}
    for i, v in votes.items():
        cycle = [s["cycle"] for s in seen[i] if "cycle" in s]
        if names[i] == "two_wheeler" and (v.get(BICYCLE, 0) > 0.2 * sum(v.values()) or (len(cycle) > 4 and np.mean(cycle) > 0)):
            names[i] = "bicycle"
    return dict(seen), names
