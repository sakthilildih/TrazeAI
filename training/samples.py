"""Makes the sample pictures of the website from road camera pictures (used with permission, not in this repository).

  .venv/bin/python training/samples.py

For each picture: an invented number is painted over the real plate (no vehicle in India has a TN 00 number), faces are
blurred, and anything written by the camera is cut off. Then engine/photo.py must still give the right answer.
The list of pictures is data/processed/samples.json: [[name, violation, file], ...]
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
import photo as P  # noqa: E402

OUT = ROOT / "web/public/samples"
FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
FACES = cv2.FaceDetectorYN.create(str(next((ROOT / "models/yunet").glob("*.onnx"))), "", (320, 320), 0.8)


# One bare head looks like a helmet, the browser is not sure enough of the third person, the browser misses a digit
LEFT_OUT = {"three-1", "phone-3", "ok-4"}


def plate_corners(im, box):
    """Four corners of the white plate inside its box, so the new one gets the same tilt."""
    x1, y1, x2, y2 = (int(v) for v in box[:4])
    e = int(0.08 * (y2 - y1))
    x1, y1, x2, y2 = max(x1 - e, 0), max(y1 - e, 0), min(x2 + e, im.shape[1]), min(y2 + e, im.shape[0])
    g = cv2.GaussianBlur(cv2.cvtColor(im[y1:y2, x1:x2], cv2.COLOR_BGR2GRAY), (5, 5), 0)
    _, m = cv2.threshold(g, 0, 255, cv2.THRESH_OTSU)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((max(3, g.shape[0] // 4),) * 2, np.uint8))
    found, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = cv2.convexHull(max(found, key=cv2.contourArea))[:, 0].astype(float)
    if cv2.contourArea(c.astype(np.float32)) < 0.45 * g.size:
        c = np.array([[0, 0], [g.shape[1], 0], [g.shape[1], g.shape[0]], [0, g.shape[0]]], float)
    s, d = c.sum(1), c[:, 0] - c[:, 1]
    q = np.array([c[s.argmin()], c[d.argmax()], c[s.argmax()], c[d.argmin()]])
    q = q.mean(0) + (q - q.mean(0)) * 1.1  # no edge of the real plate stays
    return (q + [x1, y1]).astype(np.float32)


def paint(im, box, number):
    q = plate_corners(im, box)
    a, b, c, d = number.split()
    w, h, two = 600, 380, True
    if np.linalg.norm(q[1] - q[0]) / np.linalg.norm(q[3] - q[0]) > 3.2:
        h, two = 150, False
    p = Image.new("RGB", (w, h), (238, 238, 236))
    g = ImageDraw.Draw(p)
    g.rectangle([6, 6, w - 7, h - 7], outline=(40, 40, 40), width=6)
    for text, y in ([(f"{a} {b} {c}", h * 0.28), (d, h * 0.72)] if two else [(number, h / 2)]):
        size = 10
        while g.textlength(text, ImageFont.truetype(FONT, size)) < w * (0.84 if len(text) > 4 else 0.7) and size < h * (0.44 if two else 0.8):
            size += 2
        g.text((w / 2, y), text, font=ImageFont.truetype(FONT, size), fill=(22, 22, 26), anchor="mm")
    big = 4
    m = cv2.getPerspectiveTransform(np.float32([[0, 0], [w, 0], [w, h], [0, h]]), q * big)
    size = (im.shape[1] * big, im.shape[0] * big)
    new = cv2.resize(cv2.warpPerspective(np.array(p)[..., ::-1], m, size), im.shape[1::-1], interpolation=cv2.INTER_AREA)
    mask = cv2.resize(cv2.warpPerspective(np.full((h, w), 255, np.uint8), m, size), im.shape[1::-1], interpolation=cv2.INTER_AREA)[..., None] / 255
    return (im * (1 - mask) + new * mask).astype(np.uint8)


def blur_faces(im):
    FACES.setInputSize(im.shape[1::-1])
    for x, y, w, h in (f[:4] for f in (lambda r: r if r is not None else [])(FACES.detect(im)[1])):
        x1, y1, x2, y2 = (int(max(v, 0)) for v in (x - 0.15 * w, y - 0.15 * h, x + 1.15 * w, y + 1.15 * h))
        part = im[y1:y2, x1:x2]
        if part.size:
            im[y1:y2, x1:x2] = cv2.GaussianBlur(part, (0, 0), max(w, h) / 6)
    return im


def wide(im, name, bike):
    """The picture on a 16:9 field, as the review page shows it. Returns the box of the bike there, 0 to 1."""
    w, h = 1280, 720
    back = cv2.GaussianBlur(cv2.resize(im, (w, h)), (0, 0), 30) // 2
    k = min(w / im.shape[1], h / im.shape[0])
    s = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)[:h, :w]
    x, y = (w - s.shape[1]) // 2, (h - s.shape[0]) // 2
    back[y:y + s.shape[0], x:x + s.shape[1]] = s
    cv2.imwrite(str(OUT / f"{name}-wide.webp"), back, [cv2.IMWRITE_WEBP_QUALITY, 80])
    if bike is None:
        return None
    a, b, c, d = (float(v) for v in bike["box"])
    return [round(min(max(v, 0), 1), 4) for v in ((a * k + x) / w, (b * k + y) / h, (c * k + x) / w, (d * k + y) / h)]


def page_pictures():
    """The pictures of the project page, from the Mandalay clip and from one sample."""
    to = ROOT / "web/public/real"
    to.mkdir(exist_ok=True)
    clip = ROOT / "web/public/footage/mandalay"
    data = json.loads((clip / "detections.json").read_text())
    t = 14.0
    v = cv2.VideoCapture(str(clip / "video.mp4"))
    v.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
    im = v.read()[1]
    seen = min(data["frames"], key=lambda f: abs(f["t"] - t))["objects"]
    k = im.shape[0] / data["source"]["height"]
    on = im.copy()
    for o in seen:
        x1, y1, x2, y2 = (int(q * k) for q in o["bbox"])
        colour = (48, 36, 224) if "no_helmet" in o.get("flags", []) or "triple_riding" in o.get("flags", []) else (255, 255, 255)
        cv2.rectangle(on, (x1, y1), (x2, y2), colour, 4)
    h, w = im.shape[:2]
    x = min(max(int(np.median([(o["bbox"][0] + o["bbox"][2]) / 2 * k for o in seen])) - h * 2 // 5, 0), w - h * 4 // 5)
    for name, p in (("step-camera", im), ("step-track", on)):
        cv2.imwrite(str(to / f"{name}.webp"), cv2.resize(p[:, x:x + h * 4 // 5], (720, 900), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 82])
    sample = cv2.imread(str(OUT / "no-helmet-6.jpg"))
    models = P.Models()
    bike = P.check(models, sample)[0][0]
    boxes = sample.copy()
    line = max(2, sample.shape[1] // 150)
    for b, colour in [(bike["box"], (48, 36, 224)), *[(q["box"], (48, 36, 224)) for q in bike["heads"]], (bike["plate"]["box"], (220, 101, 23))]:
        cv2.rectangle(boxes, tuple(int(q) for q in b[:2]), tuple(int(q) for q in b[2:4]), colour, line)
    x1, y1, x2, y2 = (int(q) for q in bike["plate"]["box"])
    hidden = sample.copy()
    hidden[y1 - 4:y2 + 4, x1 - 4:x2 + 4] = cv2.GaussianBlur(hidden[y1 - 4:y2 + 4, x1 - 4:x2 + 4], (0, 0), 14)
    for name, p, (w2, h2) in (("step-check", boxes, (720, 900)), ("evidence-clear", sample, (1000, 800)), ("evidence-blurred", hidden, (1000, 800))):
        h, w = p.shape[:2]
        f = max(w2 / w, h2 / h)
        q = cv2.resize(p, None, fx=f, fy=f, interpolation=cv2.INTER_CUBIC)
        y, x = (q.shape[0] - h2) * (1 if w2 > h2 else 1) // 1, (q.shape[1] - w2) // 2
        cv2.imwrite(str(to / f"{name}.webp"), q[y:y + h2, x:x + w2], [cv2.IMWRITE_WEBP_QUALITY, 82])


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    models, rows = P.Models(), []
    for i, (name, kind, file) in enumerate(json.loads((ROOT / "data/processed/samples.json").read_text())):
        if name in LEFT_OUT:
            continue
        im = cv2.imread(file)
        im = blur_faces(im[round(0.03 * im.shape[0]):])  # the camera writes the time at the top
        real = [q for q in P.find(models, "plate", P.grey(im), 0.4)]
        number = f"TN 00 {'ABCDEFGHJKLMNPRSTVWXYZ'[i % 22]}{'MRTVXZHN'[i % 8]} {(2741 + i * 1373) % 9000 + 1000}"
        main_one = max(real, key=lambda q: q[4], default=None)
        for q in real:
            if q is main_one:
                im = paint(im, q, number)
            else:
                x1, y1, x2, y2 = (int(max(v, 0)) for v in q[:4])
                im[y1:y2, x1:x2] = cv2.GaussianBlur(im[y1:y2, x1:x2], (0, 0), 8)
        cv2.imwrite(str(OUT / f"{name}.jpg"), im, [cv2.IMWRITE_JPEG_QUALITY, 88])
        bikes, _ = P.check(models, cv2.imread(str(OUT / f"{name}.jpg")))
        bike = max(bikes, key=lambda b: len(P.violations(b)), default=None)
        found = [dict(type=k, sure=round(min(s, 0.99), 2), count=int(n.split()[0]) if k != "phone_use" else 1) for k, s, n in P.violations(bike)] if bike else []
        read = bike["plate"]["text"] if bike and bike["plate"] else None
        number = number if main_one is not None else None
        if number and read == number:
            x1, y1, x2, y2 = (int(max(v, 0)) for v in bike["plate"]["box"])
            cv2.imwrite(str(OUT / f"{name}-plate.webp"), cv2.resize(im[y1:y2, x1:x2], None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC), [cv2.IMWRITE_WEBP_QUALITY, 85])
        rows.append(dict(name=name, kind=kind, plate=number if read == number else None, found=found, heads=len(bike["heads"]) if bike else 0, box=wide(im, name, bike)))
        right = (kind in [f["type"] for f in found]) if kind != "ok" else not found
        print("ok   " if right else "WRONG", f"{name:13} {[(f['type'], f['sure']) for f in found]} plate {number} read {read} three {bike and round(bike['three'], 2)}")
    (ROOT / "web/src/content/samples.json").write_text(json.dumps(rows, indent=1) + "\n")
    page_pictures()


if __name__ == "__main__":
    main()
