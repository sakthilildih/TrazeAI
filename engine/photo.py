"""Checks one photo: who has no helmet, how many people are on the bike, who holds a phone, and the number plate.

    .venv/bin/python engine/photo.py picture.jpg [more.jpg]

It needs only onnxruntime, OpenCV and NumPy. The page "Test a picture" on the website does the same thing in the
browser with the same model files (web/public/vision, code in web/src/vision). No picture leaves the computer.

A single photo cannot show speed or direction. For those, and for votes over many pictures, see engine/run.py.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort

MODELS = Path(__file__).resolve().parent.parent / "web/public/vision"
BIKE, BARE, HELMET = 0, 1, 2  # classes of the helmet model
SIZE = dict(helmet=640, plate=640, phone=480, riders=224)
BIKE_SURE, HEAD_SURE, BARE_SURE, PHONE_SURE, PLATE_SURE, THREE_SURE = 0.4, 0.35, 0.5, 0.5, 0.4, 0.7
READ_SURE = 0.8  # a number below this is shown as "not sure", and nothing is looked up with it

THREADS = 0  # processor cores for each model, 0: all. closeup.py runs several at once and gives each a few
LETTERS, DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ", "0123456789"
STATES = set("AN AP AR AS BH BR CG CH DD DL DN GA GJ HP HR JH JK KA KL LA LD MH ML MN MP MZ NL OD OR PB PY RJ SK TG TN TR TS UK UP WB".split())
AS_DIGIT = dict(O="0", Q="0", D="0", U="0", I="1", L="1", J="1", Z="2", A="4", S="5", G="6", T="7", B="8")
AS_LETTER = {"0": "O", "1": "I", "2": "Z", "4": "A", "5": "S", "6": "G", "7": "T", "8": "B"}


def load(name):
    """A model is a small graph and a file of weights, stored as 8-bit numbers with one scale for each channel."""
    table, raw = json.loads((MODELS / f"{name}.json").read_text()), (MODELS / f"{name}.bin").read_bytes()
    out, at = np.empty(table["bytes"] // 4, "<f4"), 0
    for n, channels, start in table["tensors"]:
        if channels:
            scale = np.frombuffer(raw, "<f4", channels, start)
            out[at:at + n] = (np.frombuffer(raw, np.int8, n, start + 4 * channels).reshape(channels, -1) * scale[:, None]).ravel()
        else:
            out[at:at + n] = np.frombuffer(raw, "<f4", n, start)
        at += n
    options, data = ort.SessionOptions(), out.tobytes()
    options.intra_op_num_threads = THREADS
    options.add_external_initializers_from_files_in_memory(["w"], [data], [len(data)])
    return ort.InferenceSession(str(MODELS / f"{name}.onnx"), options, providers=["CPUExecutionProvider"])


class Models(dict):
    def __missing__(self, name):
        self[name] = load(name)
        return self[name]

    def run(self, name, x):
        s = self[name]
        return s.run(None, {s.get_inputs()[0].name: x})[0]


def square(im, size):
    """The picture in the middle of a grey square. Returns also the scale and the edges."""
    k = size / max(im.shape[:2])
    w, h = max(1, min(size, round(im.shape[1] * k))), max(1, min(size, round(im.shape[0] * k)))
    out, x, y = np.full((size, size, 3), 114, np.uint8), (size - w) // 2, (size - h) // 2
    out[y:y + h, x:x + w] = cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_LINEAR)
    return out, k, x, y


def numbers(im):
    return im[..., ::-1].transpose(2, 0, 1)[None].astype(np.float32) / 255


def find(models, name, im, least):
    """Rows of x1, y1, x2, y2, how sure, class, in pixels of this picture."""
    q, k, x, y = square(im, SIZE[name])
    p = models.run(name, numbers(q))[0].T
    p = p[p[:, 4:].max(1) >= least]
    sure, kind = p[:, 4:].max(1), p[:, 4:].argmax(1)
    rows = np.c_[(p[:, 0] - p[:, 2] / 2 - x) / k, (p[:, 1] - p[:, 3] / 2 - y) / k,
                 (p[:, 0] + p[:, 2] / 2 - x) / k, (p[:, 1] + p[:, 3] / 2 - y) / k, sure, kind]
    return singles(rows, 0.5, same_kind=True)


def cover(a, b, of_smaller=False):
    """Overlap of one box with many: shared area / joined area, or / area of the smaller box."""
    w = (np.minimum(a[2], b[:, 2]) - np.maximum(a[0], b[:, 0])).clip(0)
    h = (np.minimum(a[3], b[:, 3]) - np.maximum(a[1], b[:, 1])).clip(0)
    one, all_of_them = (a[2] - a[0]) * (a[3] - a[1]), (b[:, 2] - b[:, 0]) * (b[:, 3] - b[:, 1])
    return w * h / ((np.minimum(one, all_of_them) if of_smaller else one + all_of_them - w * h) + 1e-9)


def singles(rows, least, same_kind=False, of_smaller=False):
    """Keeps the surest box of each thing."""
    rows, kept = rows[np.argsort(-rows[:, 4], kind="stable")], []
    while len(rows):
        kept.append(rows[0])
        again = cover(rows[0], rows, of_smaller) > least
        rows = rows[~(again & (rows[:, 5] == rows[0, 5]) if same_kind else again)]
    return np.array(kept).reshape(-1, 6)


def cut(im, box, grow):
    """A part of the picture with an edge around it, and where it starts."""
    e = grow * (box[3] - box[1])
    x1, y1 = int(max(box[0] - e, 0)), int(max(box[1] - e, 0))
    return im[y1:int(np.ceil(min(box[3] + e, im.shape[0]))), x1:int(np.ceil(min(box[2] + e, im.shape[1])))], np.array([x1, y1, x1, y1], float)


def grey(im):
    return cv2.cvtColor(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY), cv2.COLOR_GRAY2BGR)


def heads_on(bike, colour, black_white):
    """The heads of the people on this bike. Each is looked at in colour and in black and white: a black helmet can
    look like hair in one of them, but seldom in both. A head is bare only if both looks say so."""
    looks = np.r_[np.c_[colour, np.zeros(len(colour))], np.c_[black_white, np.ones(len(black_white))]]
    looks = looks[looks[:, 5] != BIKE]
    w, h = bike[2] - bike[0], bike[3] - bike[1]
    x, y = (looks[:, 0] + looks[:, 2]) / 2, (looks[:, 1] + looks[:, 3]) / 2
    looks, out = looks[(x > bike[0] - 0.03 * w) & (x < bike[2] + 0.03 * w) & (y > bike[1] - 0.12 * h) & (y < bike[1] + 0.55 * h)], []
    looks = looks[np.argsort(-looks[:, 4], kind="stable")]
    while len(looks):
        same = (cover(looks[0], looks) > 0.4) | (cover(looks[0], looks, True) > 0.75)
        one = looks[same]
        bare = min(one[(one[:, 5] == BARE) & (one[:, 6] == k), 4].max(initial=0) for k in (0, 1))
        helmet = one[one[:, 5] == HELMET, 4].max(initial=0)
        out.append(dict(box=looks[0, :4], sure=float(looks[0, 4]), helmet=bool(helmet >= bare), bare=float(bare)))
        looks = looks[~same]
    return [h for h in out if h["sure"] >= HEAD_SURE]


def three(models, im, bike):
    """How sure the rider model is that three or more people are on this bike. Its classes: one, three, two."""
    e = 0.08 * np.array([bike[2] - bike[0], bike[3] - bike[1]])
    x1, y1 = np.maximum(bike[:2] - e, 0).astype(int)
    x2, y2 = np.minimum(bike[2:4] + e, im.shape[1::-1]).astype(int)
    return float(models.run("riders", numbers(square(im[y1:y2, x1:x2], SIZE["riders"])[0]))[0][1])


def phone_at(phones, heads, bike):
    """The surest phone near the head or the hands of somebody on this bike."""
    best = None
    for p in phones[phones[:, 5] == 0]:
        x, y, w = (p[0] + p[2]) / 2, (p[1] + p[3]) / 2, bike[2] - bike[0]
        near = bike[0] - 0.1 * w < x < bike[2] + 0.1 * w and bike[1] < y < bike[1] + 0.6 * (bike[3] - bike[1])
        if near and any(y < h["box"][3] + 2.5 * (h["box"][3] - h["box"][1]) for h in heads) and (best is None or p[4] > best[4]):
            best = p
    return best


def read_line(models, im):
    """(text, how sure) of one line of a plate."""
    w = int(np.clip(round(im.shape[1] * 48 / im.shape[0]), 16, 640))
    x = np.zeros((1, 3, 48, max(w, 320)), np.float32)
    x[0, :, :, :w] = (cv2.resize(im, (w, 48), interpolation=cv2.INTER_LINEAR).transpose(2, 0, 1) / 255 - 0.5) / 0.5
    p = models.run("read", x)[0]
    best, text, sure = p.argmax(1), "", []
    for i, c in enumerate(best):
        if c and (i == 0 or c != best[i - 1]):
            text += LETTERS[c - 1]
            sure.append(p[i, c])
    return text, float(np.mean(sure)) if sure else 0.0


def number(text):
    """"TN74AB3S97" -> ("TN 74 AB 3597", changed letters), or None if it cannot be an Indian number."""
    text, best = text.removeprefix("IND"), None
    for series in range(4):
        digits = len(text) - 4 - series
        if not 1 <= digits <= 4:
            continue
        changed, out = 0, ""
        for c, kind in zip(text, "LLDD" + "L" * series + "D" * digits):
            fits = c.isalpha() if kind == "L" else c.isdigit()
            c2 = c if fits else (AS_LETTER if kind == "L" else AS_DIGIT).get(c)
            if c2 is None:
                break
            changed, out = changed + (not fits), out + c2
        else:
            if out[:2] in STATES:
                # nearly all have four digits and one or two letters before them; I and O are not used there
                cost = changed + (digits != 4) * 1.5 + (series == 0) * 1.5 + (series == 3) * 0.6 + any(c in "IO" for c in out[4:4 + series])
                if best is None or cost < best[0]:
                    middle = out[4:4 + series].replace("O", "D")
                    middle = middle[1:] if series == 3 and middle[0] == "I" else middle  # the edge of the plate
                    best = (cost, " ".join(p for p in (out[:2], out[2:4], middle, out[4 + series:]) if p), changed)
    return best and best[1:]


def read_plate(models, im, box):
    """Plates have one line or two. Both are tried, and the one that gives an Indian number is taken."""
    w, h = box[2] - box[0], box[3] - box[1]
    x1, y1 = int(max(box[0] - 0.03 * w, 0)), int(max(box[1] - 0.05 * h, 0))
    p = im[y1:int(box[3] + 0.05 * h) + 1, x1:int(box[2] + 0.03 * w) + 1]
    if p.shape[0] < 12 or p.shape[1] < 30:
        return None
    k = max(1.0, 96 / p.shape[0])
    p, tries = cv2.resize(p, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC), []
    t = p.shape[0]
    if w / h < 3.4:
        for a in (0.5, 0.45, 0.55):
            top, low = read_line(models, p[:int((a + 0.05) * t)]), read_line(models, p[int((a - 0.05) * t):])
            tries.append((top[0] + low[0], min(top[1], low[1])))
    if w / h > 2.2:
        tries.append(read_line(models, p))
    best = None
    for text, sure in tries:
        n = number(text)
        good = sure - 0.12 * n[1] if n else sure - 1
        if best is None or good > best["good"]:
            best = dict(good=good, text=n[0] if n else text, valid=bool(n), sure=round(sure, 2))
    return best


def check(models, im):
    """Everything the models see in one photo: one entry for each two-wheeler, and the plates of other vehicles."""
    first, bw = find(models, "helmet", im, 0.25), grey(im)
    bikes = singles(first[(first[:, 5] == BIKE) & (first[:, 4] >= BIKE_SURE)], 0.55, of_smaller=True)
    bikes = bikes[np.argsort(-(bikes[:, 3] - bikes[:, 1]))][:6]
    plates, out = find(models, "plate", bw, 0.25), []
    for b in bikes:
        part, start = cut(im, b, 0.1)
        here = lambda name, p, least: (lambda d: np.c_[d[:, :4] + start, d[:, 4:]])(find(models, name, p, least))  # noqa: E731
        heads = heads_on(b, here("helmet", part, 0.25), here("helmet", grey(part), 0.25))
        if not heads:
            continue  # a parked bike, or not a bike at all
        more = here("plate", grey(part), 0.25)
        mine = np.r_[plates, more] if len(plates) or len(more) else np.zeros((0, 6))
        x, y = (mine[:, 0] + mine[:, 2]) / 2, (mine[:, 1] + mine[:, 3]) / 2
        mine = mine[(x > b[0]) & (x < b[2]) & (y > b[1] + 0.4 * (b[3] - b[1])) & (y < b[3]) & (mine[:, 4] >= PLATE_SURE)]
        plate = mine[np.argmax(mine[:, 4])] if len(mine) else None
        phone, p3 = phone_at(here("phone", part, 0.25), heads, b), three(models, im, b)
        out.append(dict(box=b[:4], sure=float(b[4]), heads=heads, three=p3, phone=phone if phone is not None and phone[4] >= PHONE_SURE else None,
                        plate=None if plate is None else dict(box=plate[:4], found=float(plate[4]), **(read_plate(models, im, plate) or dict(text="", valid=False, sure=0.0)))))
    others = [p for p in plates if p[4] >= PLATE_SURE and not any(b[0] < (p[0] + p[2]) / 2 < b[2] and b[1] < (p[1] + p[3]) / 2 < b[3] for b in bikes)]
    return out, [dict(box=p[:4], found=float(p[4]), **(read_plate(models, im, p) or dict(text="", valid=False, sure=0.0))) for p in others[:6]]


def violations(bike):
    """What the law says no to, as far as one photo can show it."""
    out, bare = [], [h for h in bike["heads"] if not h["helmet"] and h["bare"] >= BARE_SURE]
    if bare:
        out.append(("no_helmet", max(h["bare"] for h in bare), f"{len(bare)} without a helmet"))
    if bike["three"] >= THREE_SURE or len(bike["heads"]) >= 3:
        out.append(("triple_riding", max(bike["three"], THREE_SURE), "3 or more people"))
    if bike["phone"] is not None:
        out.append(("phone_use", float(bike["phone"][4]), "phone in use"))
    return out


if __name__ == "__main__":
    if not sys.argv[1:]:
        raise SystemExit(__doc__)
    models = Models()
    for f in sys.argv[1:]:
        im = cv2.imread(f)
        if im is None:
            raise SystemExit(f"Cannot open {f}")
        bikes, others = check(models, im)
        print(f"{f}: {len(bikes)} two-wheeler{'s' * (len(bikes) != 1)} with riders")
        for b in bikes:
            p = b["plate"]
            print("  ", "; ".join(f"{k}: {t} ({s:.0%} sure)" for k, s, t in violations(b)) or "nothing wrong",
                  "| plate:", "not seen" if p is None else p["text"] if p["valid"] else f"not readable ({p['text']})")
        for p in others:
            print("   another vehicle | plate:", p["text"] if p["valid"] else f"not readable ({p['text']})")
