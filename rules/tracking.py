"""Find and follow vehicles and people in a road video.

Everything runs at 5 frames a second. That is enough to see a crash, and it leaves the Mac free for the other models.
Distances are measured in "sizes": one size is the square root of the box area, so a far car and a near car
are treated the same. A car is roughly 2 to 2.5 metres in this unit.
"""
import os

os.environ.setdefault("YOLO_OFFLINE", "true")  # no usage reports, no surprise downloads

from pathlib import Path

import cv2
import numpy as np
from scipy.optimize import linear_sum_assignment

ROOT = Path(__file__).resolve().parent.parent
FPS = 5
NAMES = {0: "person", 1: "bicycle", 2: "car", 3: "motorcycle", 5: "bus", 7: "truck"}
FOUR_WHEELS, TWO_WHEELS, PERSON = 0, 1, 2
GROUP = {0: PERSON, 1: TWO_WHEELS, 3: TWO_WHEELS, 2: FOUR_WHEELS, 5: FOUR_WHEELS, 7: FOUR_WHEELS}


def read_video(path, fps=FPS):
    """Yields (seconds, picture), 5 times a second."""
    video = cv2.VideoCapture(str(path))
    if not video.isOpened():
        raise SystemExit(f"Cannot open {path}")
    rate, i, due = video.get(cv2.CAP_PROP_FPS) or 25, 0, 0.0
    while video.grab():
        if i / rate >= due - 1e-6:
            ok, im = video.retrieve()
            if ok:
                yield i / rate, im
            due += 1 / fps
        i += 1


def overlap(a, b):
    """Shared area of two sets of boxes, as a table (a down, b across)."""
    w = np.minimum(a[:, None, 2], b[None, :, 2]) - np.maximum(a[:, None, 0], b[None, :, 0])
    h = np.minimum(a[:, None, 3], b[None, :, 3]) - np.maximum(a[:, None, 1], b[None, :, 1])
    return w.clip(0) * h.clip(0)


def area(b):
    return (b[..., 2] - b[..., 0]) * (b[..., 3] - b[..., 1])


def look(im, boxes, n=6):
    """A tiny colour picture of each box. It helps to tell a white car from a dark one when they touch."""
    out, (h, w) = np.zeros((len(boxes), n * n * 3), np.uint8), im.shape[:2]
    for i, (x1, y1, x2, y2) in enumerate(boxes.astype(int)):
        crop = im[max(y1, 0):min(y2, h), max(x1, 0):min(x2, w)]
        if crop.size:
            out[i] = cv2.resize(crop, (n, n), interpolation=cv2.INTER_AREA).ravel()
    return out


class Detector:
    def __init__(self, weights=ROOT / "models/yolo/yolo11m.pt", size=960, device="mps"):
        from ultralytics import YOLO
        self.model = YOLO(str(weights))
        self.args = dict(imgsz=size, conf=0.1, iou=0.6, classes=list(NAMES), device=device, quantize=16, verbose=False)

    def __call__(self, ims):
        """For each picture: rows of x1, y1, x2, y2, confidence, class, and the look of each box."""
        out = []
        for im, r in zip(ims, self.model.predict(ims, **self.args)):
            d = r.boxes.data.cpu().numpy().astype(np.float32)
            out.append((d, look(im, d[:, :4])))
        return out


def singles(d, limit=0.55):
    """Which boxes to keep when the same vehicle is found twice, for example as a car and as a truck."""
    g = np.array([GROUP[int(c)] for c in d[:, 5]], int)
    shared, size = overlap(d, d), area(d)
    same = (shared / (size[:, None] + size[None] - shared + 1e-9) > limit) & (g[:, None] == g[None])
    keep = []
    for i in np.argsort(-d[:, 4]):
        if not same[i, keep].any():
            keep.append(int(i))
    return keep


def hidden_edges(d, wh):
    """For each box, which edges (left, top, right, bottom) are not real edges of the vehicle.

    An edge is not real when the picture ends there, or when something nearer to the camera covers it.
    Whatever stands lower in the picture is nearer. Such an edge can move while the vehicle does not.
    """
    m = 0.006 * max(wh)
    bad = np.stack([d[:, 0] < m, d[:, 1] < m, d[:, 2] > wh[0] - m, d[:, 3] > wh[1] - m], 1)
    if len(d) < 2:
        return bad
    g = np.array([GROUP[int(c)] for c in d[:, 5]], int)
    w, h, shared, size = d[:, 2] - d[:, 0], d[:, 3] - d[:, 1], overlap(d, d), area(d)
    for i in range(len(d)):
        front = d[:, 3] > d[i, 3] - 0.02 * h[i]
        front[i] = False
        # a rider does not hide their own two-wheeler, or the other way round
        front &= ~((g + g[i] == TWO_WHEELS + PERSON) & (g != g[i]) & (shared[i] > 0.3 * np.minimum(size, size[i])))
        c = d[front]
        if not len(c):
            continue
        beside = (np.minimum(d[i, 3], c[:, 3]) - np.maximum(d[i, 1], c[:, 1])) / h[i] > 0.35
        above = (np.minimum(d[i, 2], c[:, 2]) - np.maximum(d[i, 0], c[:, 0])) / w[i] > 0.35
        for e, near, lo, hi, margin in ((0, beside, 0, 2, w[i]), (2, beside, 0, 2, w[i]),
                                        (1, above, 1, 3, h[i]), (3, above, 1, 3, h[i])):
            bad[i, e] |= bool((near & (c[:, lo] - 0.04 * margin <= d[i, e]) & (d[i, e] <= c[:, hi] + 0.04 * margin)).any())
    return bad


class Camera:
    """Notices when the picture jumps: the camera turned, shook, or the video was cut."""

    def __init__(self):
        self.last, self.window = None, cv2.createHanningWindow((320, 180), cv2.CV_32F)

    def __call__(self, im):
        """Returns (shift in parts of the picture width, how different the picture is from the last one)."""
        g = cv2.cvtColor(cv2.resize(im, (320, 180), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY).astype(np.float32)
        last, self.last = self.last, g
        if last is None:
            return 0.0, 0.0
        (dx, dy), sure = cv2.phaseCorrelate(last.copy(), g.copy(), self.window)  # it changes the pictures it is given
        return float(np.hypot(dx, dy) / 320) if sure > 0.1 else 0.0, float(np.abs(g - last).mean())


class Track:
    """One vehicle or person, followed over time."""

    def __init__(self, id, t, det, look, hidden):
        self.id, self.group, self.votes = id, GROUP[int(det[5])], {}
        self.t, self.box, self.conf, self.looks, self.hidden = [], [], [], [], []
        self.v = np.zeros(2)
        self.add(t, det, look, hidden)

    def add(self, t, det, look, hidden):
        if self.t:
            dt = t - self.t[-1]
            v = (centre(det) - centre(self.box[-1])) / dt
            self.v = v if len(self.t) == 1 else 0.6 * v + 0.4 * self.v
            self.look = 0.7 * self.look + 0.3 * look
        else:
            self.look = look.astype(np.float32)
        self.t.append(t)
        self.box.append(np.array(det[:4], np.float32))
        self.conf.append(float(det[4]))
        self.looks.append(look.astype(np.uint8))
        self.hidden.append(hidden)
        self.votes[int(det[5])] = self.votes.get(int(det[5]), 0) + float(det[4])

    @property
    def name(self):
        return NAMES[max(self.votes, key=self.votes.get)]

    def expected(self, t):
        """Where the box should be now if it kept moving the same way. The box before the last one is a second
        guess, because one box sometimes covers two vehicles that touch."""
        out = [self.box[-1] + np.tile(self.v * (t - self.t[-1]), 2)]
        if len(self.box) > 2:
            v = (centre(self.box[-2]) - centre(self.box[-3])) / (self.t[-2] - self.t[-3])
            out.append(self.box[-2] + np.tile(v * (t - self.t[-2]), 2))
        return out


def centre(b):
    return np.array([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2])


def size(b):
    return float(np.sqrt(max(area(np.asarray(b)), 1)))


class Tracker:
    """Joins the boxes of each frame into tracks.

    At 5 frames a second a fast car moves almost its own length between frames, so its old and new boxes may not
    overlap. Each track is matched to the box nearest to where it should be now, with a similar size and colour.
    """

    def __init__(self, wh, start=0.35, forget=1.2):
        self.wh, self.start, self.forget, self.tracks, self.next_id = wh, start, forget, [], 1

    def cost(self, tracks, t, det, looks):
        out = np.full((len(tracks), len(det)), 1e6)
        if not len(det):
            return out
        groups = np.array([GROUP[int(c)] for c in det[:, 5]])
        mid, s2 = (det[:, :2] + det[:, 2:4]) / 2, np.sqrt(area(det).clip(1))
        for i, k in enumerate(tracks):
            dt, new = t - k.t[-1], len(k.t) < 3
            colour = np.abs(k.look - looks).mean(1) / 64
            for n, p in enumerate(k.expected(t)):
                s = size(p)
                # a new track has no known speed yet, so it may be further from its last place
                reach = (1.5 * min(1, dt * FPS) if new else 0.55 + 0.25 * np.linalg.norm(k.v) * dt / s) + 0.3 * (dt - 1 / FPS)
                far = np.linalg.norm(mid - centre(p), axis=1) / (0.5 * (s + s2))
                grow = np.abs(np.log(s2 / s))
                c = far + 0.7 * grow + colour.clip(max=1) + 0.3 * new + 0.2 * n
                ok = (groups == k.group) & (far < reach) & (grow < 0.4)
                out[i, ok] = np.minimum(out[i, ok], c[ok])
        return out

    def update(self, t, det, looks):
        """Returns the tracks seen in this frame."""
        keep = singles(det)
        det, looks = det[keep], looks[keep].astype(np.float32)
        hidden = hidden_edges(det, self.wh)
        self.tracks = [k for k in self.tracks if t - k.t[-1] <= self.forget]
        free, left = list(range(len(det))), list(self.tracks)
        for sure in (True, False):  # clear boxes choose first, then the faint ones
            pick = [j for j in free if (det[j, 4] >= 0.3) == sure]
            if not pick or not left:
                continue
            c = self.cost(left, t, det[pick], looks[pick])
            matched = set()
            for i, j in zip(*linear_sum_assignment(c)):
                if c[i, j] < 1e5:
                    left[i].add(t, det[pick[j]], looks[pick[j]], hidden[pick[j]])
                    matched.add(left[i].id)
                    free.remove(pick[j])
            left = [k for k in left if k.id not in matched]
        for j in free:
            if det[j, 4] >= self.start:
                self.tracks.append(Track(self.next_id, t, det[j], looks[j], hidden[j]))
                self.next_id += 1
        return [k for k in self.tracks if k.t[-1] == t]
