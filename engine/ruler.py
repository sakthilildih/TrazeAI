"""Speed without lane lines: known cars are the ruler, and a hand-held phone is held still afterwards.

Many Indian roads have no lane lines. But the distance between the wheels of a Wagon R is 2.435 m on every road. From
the wheels and the roof of a few known cars in the clip ("cars" in clips.json) this finds how high the camera is, how it
is tilted, and so how many metres each part of the road is.
"""
import cv2
import numpy as np
from scipy.optimize import least_squares

LENS = 4800  # pixels, for a 1920 wide picture: the 3x camera of a Galaxy S24. Seven cars, each alone, gave 4,630 to 5,170
HIGH = 1.55  # metres: a phone held in front of the eyes


def turned(q, tilt):
    c, s = np.cos(tilt), np.sin(tilt)
    x, y = q[0] - 960, q[1] - 540
    return c * x + s * y, -s * x + c * y + 540


def metres(cam, q):
    """A point of the road on the picture -> metres to the right, metres away."""
    horizon, high, tilt = cam
    x, y = turned(q, tilt)
    return np.array([x, LENS]) * high / (y - horizon)


def pixel(cam, g):
    horizon, high, tilt = cam
    x, y = LENS * g[0] / g[1], horizon + LENS * high / g[1] - 540
    c, s = np.cos(tilt), np.sin(tilt)
    return [float(c * x - s * y + 960), float(s * x + c * y + 540)]


def off(v, cars):
    """How badly a camera fits the known sizes. Each part is divided by the error that I expect when I mark a wheel."""
    cam, out = (v[0] * 100, v[1], v[2] / 50), []
    for c in cars:
        front, rear = metres(cam, c["front_left"]), metres(cam, c["rear_left"])
        along = (front - rear) / np.linalg.norm(front - rear)
        right = metres(cam, c["rear_right"]) if c.get("rear_right") is not None else rear + np.array([along[1], -along[0]]) * c["track"]
        out.append((np.linalg.norm(front - rear) - c["wheelbase"]) / 0.06)
        if c.get("rear_right") is not None:
            out += [(np.linalg.norm(right - rear) - c["track"]) / 0.06, along @ (right - rear) / c["track"] / 0.05]
        under = (rear + right) / 2 + (front - rear) * c["roof_at"]
        out.append((cam[0] + LENS * (cam[1] - c["height"]) / under[1] - turned(c["roof"], cam[2])[1]) / 8)
    return out + [(v[1] - HIGH) / 0.12, v[2] / 50 / 0.06]


def ground(cars, pictures):
    """The four points, their metres and the area, as in "ground" in clips.json. The cars are marked in the picture of
    their moment, and moved to the place where the camera pointed in the reference picture."""
    there = []
    for c in cars:
        h = min(pictures, key=lambda p: abs(p["t"] - c["t"]))["camera"]
        there.append(dict(c, **{k: cv2.perspectiveTransform(np.float32([[c[k]]]), h)[0, 0] for k in ("front_left", "rear_left", "rear_right", "roof") if k in c}))
    fit = min((least_squares(off, [h, HIGH, t], args=(there,), bounds=([-9, 0.6, -8], [6.4, 3.5, 8])) for h in (0, 2, 4) for t in (-3, 0, 3)), key=lambda r: r.cost)
    cam = (fit.x[0] * 100, fit.x[1], fit.x[2] / 50)
    at = [[-1.5, 12], [1.5, 12], [4, 40], [-4, 40]]
    return dict(image=[pixel(cam, g) for g in at], metres=at, area=[pixel(cam, g) for g in ([-25, 6], [25, 6], [25, 45], [-25, 45])],
                camera=dict(high_m=round(cam[1], 2), tilt_deg=round(float(np.degrees(cam[2])), 1), worst_error=round(float(np.abs(fit.fun).max()), 1)))


def hold_still(pictures, frames):
    """Takes the shaking of the hand out. Only the background is used, never the vehicles. Every picture is compared with
    the one that most others look like, or, when a lorry hides the view, with its neighbours. Where nothing
    fits, the picture is marked as lost, and no speed is given around it."""
    sift, match = cv2.SIFT_create(2500), cv2.BFMatcher()

    def points(im, boxes):
        g = cv2.resize(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY), None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
        mask = np.full(g.shape, 255, np.uint8)
        for b in boxes[boxes[:, 4] > 0.2]:
            x1, y1, x2, y2 = ((b[:4] / 2).astype(int) + [-6, -6, 6, 6]).clip(0)
            mask[y1:y2, x1:x2] = 0
        mask[int(0.72 * g.shape[0]):] = 0
        k, d = sift.detectAndCompute(g, mask)
        return np.float32([p.pt for p in k]) * 2, d

    def fit(a, b):
        if a[1] is None or b[1] is None or min(len(a[0]), len(b[0])) < 12:
            return None, 0
        good = [p for p, q in match.knnMatch(a[1], b[1], k=2) if p.distance < 0.72 * q.distance]
        if len(good) < 12:
            return None, 0
        m, ok = cv2.estimateAffinePartial2D(np.float32([a[0][p.queryIdx] for p in good]), np.float32([b[0][p.trainIdx] for p in good]),
                                            method=cv2.RANSAC, ransacReprojThreshold=2.5, maxIters=3000)
        if m is None or not 0.93 < np.hypot(m[0, 0], m[1, 0]) < 1.07:
            return None, 0
        return np.vstack([m, [0, 0, 1]]), int(ok.sum())

    seen = [points(im, p["det"]) for p, (_, im) in zip(pictures, frames)]
    middle = max(range(0, len(seen), 10), key=lambda i: sum(fit(seen[j], seen[i])[1] >= 40 for j in range(5, len(seen), 30)))
    out, lost = {middle: np.eye(3)}, set()
    for way in (range(middle + 1, len(seen)), range(middle - 1, -1, -1)):
        last, near = middle, []
        for i in way:
            m, n = fit(seen[i], seen[middle])
            if n < 35:
                best = (0, None)
                for j in [last, *near[:-5:-1]]:
                    q, c = fit(seen[i], seen[j])
                    if c > best[0]:
                        best = (c, out[j] @ q)
                    if c >= 60:
                        break
                m = best[1] if best[0] >= 15 else out[last]
                if best[0] < 15:
                    lost.add(i)
            out[i], last = m, i
            if i % 5 == 0:
                near.append(i)
    for i, p in enumerate(pictures):
        p["camera"], p["lost"] = out[i], i in lost
    return len(lost)
