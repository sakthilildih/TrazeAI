"""The second look at a near vehicle: cut it out of the original phone camera picture, make the cut-out clearer, and run every
model on it. Several pictures of the same bike are checked, and they vote.

Used by engine/street.py. The numbers that come out are the same kind as in rules.py, but from larger pictures.
"""
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor

import cv2
import numpy as np

import photo

PICTURES = 12  # so many pictures of each vehicle are enough
TALL = 0.17  # a vehicle must be this part of the picture's height before it gets a second look
BARE, HELMET, MOST = 0.60, 0.50, 0.5  # how sure one picture must be, and which share of the pictures must agree
THREE, PHONE, READ = 0.60, 0.50, 0.75
MODELS = None


def enhance(im):
    """Less noise, more light in the dark parts, sharper edges. Only the picture that is there: nothing is invented."""
    im = cv2.bilateralFilter(im, 5, 18, 5)
    lab = cv2.cvtColor(im, cv2.COLOR_BGR2LAB)
    lab[..., 0] = cv2.createCLAHE(1.8, (4, 4)).apply(lab[..., 0])
    im = cv2.cvtColor(lab, cv2.COLOR_LAB2BGR)
    return cv2.addWeighted(im, 1.55, cv2.GaussianBlur(im, (0, 0), 2.2), -0.55, 0)


def look(models, raw, box, bike):
    """Everything the models say about one cut-out. Every model sees the cut-out as it is and made clearer. A head is bare
    only when both say so: more contrast can make a shiny black helmet look like hair. Boxes are in pixels of the cut-out."""
    b, out = np.asarray(box, float), dict(heads=[], three=0.0, phone=None, plate=None, reads=[])
    for part in (raw, enhance(raw)):
        bw = photo.grey(part)
        if bike:
            heads = photo.heads_on(b, photo.find(models, "helmet", part, 0.25), photo.find(models, "helmet", bw, 0.25))
            for h in heads:
                old = next((o for o in out["heads"] if photo.cover(o["box"], h["box"][None])[0] > 0.4), None)
                if old is None:
                    out["heads"].append(dict(h, looks=1))
                else:
                    old.update(bare=min(old["bare"], h["bare"]), helmet=old["helmet"] or h["helmet"], sure=max(old["sure"], h["sure"]), looks=2)
            out["three"] += photo.three(models, part, b) / 2
            phone = photo.phone_at(photo.find(models, "phone", part, 0.25), heads, b)
            out["phone"] = [*(out["phone"] or []), phone if phone is not None and phone[4] >= PHONE else None]
        found = photo.find(models, "plate", bw, photo.PLATE_SURE)
        x, y = (found[:, 0] + found[:, 2]) / 2, (found[:, 1] + found[:, 3]) / 2
        found = found[(x > b[0]) & (x < b[2]) & (y > b[1] + 0.35 * (b[3] - b[1]))]
        if len(found):
            read = photo.read_plate(models, part, found[0]) or dict(text="", valid=False, sure=0.0)
            out["reads"].append(dict(box=found[0][:4], found=float(found[0][4]), **read))
    out["heads"] = [h for h in out["heads"] if h["looks"] == 2 or h["sure"] >= 0.6]
    for h in out["heads"]:
        h["bare"] = h["bare"] if h["looks"] == 2 else 0.0
    both = out["phone"] or [None]
    out["phone"] = both[0] if len(both) == 2 and all(p is not None for p in both) else None
    out["plate"] = max(out["reads"], key=lambda r: (r["valid"], r["sure"]), default=None)
    return out


def near_heads(heads):
    """Somebody far behind the bike has a much smaller head than the people on it."""
    tall = max((h["box"][3] - h["box"][1] for h in heads), default=0)
    return [h for h in heads if h["box"][3] - h["box"][1] >= 0.66 * tall]


def agrees(q, kind):
    """Does one picture of a bike say yes?"""
    if kind == "no_helmet":
        return max((h["bare"] for h in q["heads"] if not h["helmet"]), default=0.0) >= BARE
    if kind == "helmet":
        return bool(q["heads"]) and all(h["helmet"] and h["sure"] >= HELMET for h in q["heads"])
    if kind == "triple_riding":
        return q["three"] >= THREE or len(q["heads"]) >= 3
    # a phone in a holder on the handlebar is allowed. Only a phone at the head counts
    x1, y1, x2, y2 = q["phone"][:4] if q["phone"] is not None else (0, 0, 0, 0)
    return q["phone"] is not None and any(
        x1 < b[2] + 0.4 * (b[2] - b[0]) and x2 > b[0] - 0.4 * (b[2] - b[0]) and y1 < b[3] + 0.4 * (b[3] - b[1]) for b in (h["box"] for h in q["heads"]))


def decide(looks):
    """One answer from all pictures of a vehicle."""
    for q in looks:
        q["heads"] = near_heads(q["heads"])
    n = len(looks)
    heads = [len(q["heads"]) for q in looks]
    bare, safe, three, phone = ([agrees(q, k) for q in looks] for k in ("no_helmet", "helmet", "triple_riding", "phone_use"))
    both = float(np.median([q["three"] for q in looks])) >= 0.1  # the head count alone also counts people on the next bike
    # the original and the clearer cut-out of one picture count as one reading
    texts = [t for q in looks for t in {r["text"] for r in q["reads"] if r["valid"] and r["sure"] >= READ}]
    text = max(set(texts), key=texts.count) if texts else None
    enough = max(3, MOST * n)
    return dict(pictures=n, people=int(np.median(heads)) if heads else 0,
                no_helmet=(sum(bare), sum(bare) >= enough), helmet=(sum(safe), sum(safe) >= enough),
                triple_riding=(sum(three), both and sum(three) >= enough), phone_use=(sum(phone), sum(phone) >= enough),
                plate_seen=sum(q["plate"] is not None for q in looks),
                plate=dict(text=text, agree=texts.count(text), pictures=len(texts)) if text and texts.count(text) >= 3 else None)


def check(job):
    """One cut-out, in a process of its own."""
    global MODELS
    if MODELS is None:
        cv2.setNumThreads(1)
        photo.THREADS = 2
        MODELS = photo.Models()
    k, t, at, jpg, box, bike = job
    return k, dict(t=t, at=at, raw=jpg, box=box, **look(MODELS, cv2.imdecode(jpg, 1), box, bike))


def whole(q):
    """Enough of the vehicle is in the picture. A bike that is cut off at the side still shows all the people on it."""
    left, _, right, below = q["hidden"]
    w, h = q["box"][2:] - q["box"][:2]
    return not below and (not (left or right) or w > 0.7 * h)


def closeups(path, seen, names, at, scale=2.0, every=0.2, workers=5, known=None):
    """{vehicle: its looks}. `at(sights, t)` says where it is at a moment; `scale`: the original against the working copy.
    `known`: looks from an earlier run. Only what is new is checked."""
    known = {(k, round(q["t"], 1)): q for k, rows in (known or {}).items() for q in rows}
    v = cv2.VideoCapture(str(path))
    rate, high, i, step = v.get(cv2.CAP_PROP_FPS), v.get(cv2.CAP_PROP_FRAME_HEIGHT) / scale, 0, 0
    plan, jobs, out = defaultdict(list), [], defaultdict(list)
    for k, s in seen.items():
        if names[k] in ("person", "bicycle"):
            continue
        good = []  # the largest pictures of each vehicle that are not cut off by the edge
        for n in range(int(np.ceil(s[0]["t"] / every)), int(s[-1]["t"] / every) + 1):
            box, q = at(s, n * every)
            if box is not None and box[3] - box[1] >= TALL * high and whole(q):
                good.append((box[3] - box[1], n))
        for _, n in sorted(good, reverse=True)[:PICTURES]:
            plan[n].append(k)
    last = max(plan, default=-1)
    while step <= last and v.grab():
        t = i / rate
        i += 1
        if t < step * every - 1e-6:
            continue
        now, step = step, step + 1
        if now not in plan:
            continue
        im = v.retrieve()[1]
        for k in plan[now]:
            box = at(seen[k], t)[0]
            old = known.get((k, round(t, 1)))
            if box is not None and old is not None and np.abs(old["at"] - box).max() < 3:
                out[k].append(old)
            elif box is not None:
                raw, start = photo.cut(im, box * scale, 0.08)
                jobs.append((k, t, box, cv2.imencode(".jpg", raw, [1, 95])[1], box * scale - start, names[k] == "two_wheeler"))
    with ProcessPoolExecutor(workers) as pool:
        for k, q in pool.map(check, jobs, chunksize=4):
            out[k].append(q)
    return dict(out)
