"""Rain, fog, night and camera-quality effects for training and testing.

Every effect takes a BGR uint8 image and returns a new one of the same size, so boxes stay correct.
Only OpenCV and NumPy are used. The effects are synthetic: report them separately from real rain or night.

Preview:  .venv/bin/python training/weather.py            (writes runs/weather_preview.jpg)
"""
import random

import cv2
import numpy as np


def _scale(im):
    """Effects are sized for a 640 px image and grow with it."""
    return max(im.shape[:2]) / 640


def _line_kernel(length, angle):
    length = max(3, int(length))
    k = np.zeros((length, length), np.float32)
    k[length // 2] = 1
    m = cv2.getRotationMatrix2D(((length - 1) / 2, (length - 1) / 2), angle, 1)
    k = cv2.warpAffine(k, m, (length, length))
    return k / max(k.sum(), 1e-6)


def _smooth_noise(h, w, cells, rng):
    """Slowly varying noise in 0..1."""
    return cv2.resize(rng.random((cells, cells), dtype=np.float32), (w, h), interpolation=cv2.INTER_CUBIC).clip(0, 1)


def _out(x):
    return np.clip(x, 0, 255).astype(np.uint8)


def rain(im, rng):
    """Faded distance, a wet shiny road, fine and near streaks, and sometimes drops on the lens."""
    h, w = im.shape[:2]
    s, power = _scale(im), rng.uniform(0.3, 1)
    x = im.astype(np.float32)
    grey = x.mean(2, keepdims=True)
    x += (grey - x) * rng.uniform(0.15, 0.6) * power

    down = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]  # 0 at the top of the image, 1 at the bottom
    mirror = cv2.blur(cv2.flip(x, 0), (max(3, int(5 * s)), max(3, int(45 * s))))
    x += (mirror - x) * np.clip(down * 2 - 0.9, 0, 1) * rng.uniform(0, 0.35) * power
    veil = rng.uniform(0.15, 0.55) * power * (1.1 - 0.8 * down)
    x = (x * (1 - veil) + rng.uniform(140, 200) * veil) * rng.uniform(0.7, 1)

    angle = 90 + rng.uniform(-25, 25)
    # (drops per pixel, length, how much the layer is enlarged, strength): mist, middle, near
    for density, length, zoom, strength in ((0.05, 9, 1, 0.3), (0.01, 16, 1, 0.4), (0.002, 30, 2, 0.6)):
        lh, lw = int(h / zoom) + 1, int(w / zoom) + 1
        drops = (rng.random((lh, lw), dtype=np.float32) < density * power / s).astype(np.float32)
        streaks = cv2.filter2D(drops, -1, _line_kernel(length * s / zoom, angle + rng.uniform(-4, 4)))
        streaks = cv2.resize(streaks, (w, h), interpolation=cv2.INTER_LINEAR)
        a = np.clip(streaks * length * s / zoom, 0, 1)[..., None] * strength * rng.uniform(0.3, 1)
        x += (rng.uniform(180, 230) - x) * a
    x = _out(x)
    if rng.random() < 0.35:
        x = lens_drops(x, rng)
    return x


def lens_drops(im, rng):
    """Soft blobs where water on the lens blurs and shifts the picture."""
    h, w = im.shape[:2]
    s = _scale(im)
    mask = np.zeros((h, w), np.float32)
    for _ in range(int(rng.integers(6, 28))):
        r = rng.uniform(5, 22) * s
        c = (int(rng.integers(0, w)), int(rng.integers(0, h)))
        cv2.ellipse(mask, c, (int(r), int(r * rng.uniform(0.8, 1.5))), rng.uniform(-20, 20), 0, 360, 1, -1)
    mask = cv2.GaussianBlur(mask, (0, 0), 2 * s)[..., None] * rng.uniform(0.6, 0.95)
    shift = int(12 * s)
    wet = np.roll(im, (shift, -shift), (0, 1))
    wet = cv2.GaussianBlur(wet, (0, 0), rng.uniform(4, 8) * s).astype(np.float32) * 1.08
    return _out(im * (1 - mask) + wet * mask)


def fog(im, rng):
    """Fog, smog or heavy haze. Thicker near the top, where the road is farther from a CCTV camera."""
    h, w = im.shape[:2]
    depth = np.linspace(1, rng.uniform(0.15, 0.5), h, dtype=np.float32)[:, None]
    depth = depth * (0.75 + 0.5 * _smooth_noise(h, w, 4, rng))
    clear = np.exp(-rng.uniform(0.6, 2.4) * depth)[..., None]
    air = rng.uniform(165, 235) * np.array([rng.uniform(0.94, 1.04), 1, rng.uniform(0.96, 1.04)], np.float32)
    return _out(im * clear + air * (1 - clear))


def night(im, rng, gamma=(1.4, 2.6), gain=(0.45, 0.95)):
    """Low light with sensor noise and lamp glare: street-lamp orange, white LED, or infra-red grey."""
    h, w = im.shape[:2]
    s = _scale(im)
    x = (im.astype(np.float32) / 255) ** rng.uniform(*gamma) * rng.uniform(*gain)
    mode = rng.choice(["lamp", "led", "infrared"], p=[0.45, 0.35, 0.2])
    if mode == "infrared":
        x = np.repeat(x.mean(2, keepdims=True), 3, 2) * 1.3
        glow = np.array([1, 1, 1], np.float32)
    else:
        tint = [0.55, 0.82, 1.1] if mode == "lamp" else [1.05, 1, 0.92]
        x = x * np.array(tint, np.float32)
        glow = np.array([0.75, 0.92, 1] if mode == "lamp" else [1, 1, 0.95], np.float32)
    lights = np.zeros((h, w), np.float32)
    for _ in range(int(rng.integers(0, 6))):
        c = (int(rng.integers(0, w)), int(rng.uniform(0.15, 0.95) * h))
        cv2.circle(lights, c, max(1, int(rng.uniform(2, 6) * s)), 1, -1)
    if lights.any():
        bloom = lights + 3 * cv2.GaussianBlur(lights, (0, 0), 7 * s) + 9 * cv2.GaussianBlur(lights, (0, 0), 24 * s)
        x += bloom[..., None] * glow
    x += 0.12 * np.sqrt(np.clip(x, 0, 1)) * rng.uniform(0.2, 1) * rng.standard_normal((h, w, 1), dtype=np.float32)
    x += rng.uniform(0.01, 0.05) * rng.standard_normal((h, w, 3), dtype=np.float32)
    return _out(x * 255)


def motion_blur(im, rng):
    return cv2.filter2D(im, -1, _line_kernel(rng.uniform(5, 13) * _scale(im), rng.uniform(0, 180)))


def low_res(im, rng):
    """A small, far-away crop from a CCTV frame, enlarged again."""
    h, w = im.shape[:2]
    k = rng.uniform(0.15, 0.55)
    small = cv2.resize(im, (max(8, int(w * k)), max(8, int(h * k))), interpolation=cv2.INTER_AREA)
    how = cv2.INTER_CUBIC if rng.random() < 0.5 else cv2.INTER_LINEAR
    return cv2.resize(small, (w, h), interpolation=how)


def compression(im, rng):
    ok, data = cv2.imencode(".jpg", im, [cv2.IMWRITE_JPEG_QUALITY, int(rng.integers(12, 50))])
    return cv2.imdecode(data, cv2.IMREAD_COLOR) if ok else im


def rainy_night(im, rng):
    return night(rain(im, rng), rng, gamma=(1.2, 1.9), gain=(0.6, 1.1))  # rain has already darkened it


EFFECTS = {f.__name__: f for f in (rain, fog, night, rainy_night, motion_blur, low_res, compression)}


class Weather:
    """Random mix for training: most images stay clean, so daytime accuracy is not given up."""

    def __init__(self, weather=0.35, camera=0.35):
        self.weather, self.camera = weather, camera

    def __call__(self, im):
        rng = np.random.default_rng(random.getrandbits(32))  # `random` is seeded per loader worker
        if rng.random() < self.weather:
            im = rng.choice([rain, fog, night, rainy_night], p=[0.45, 0.15, 0.28, 0.12])(im, rng)
        if rng.random() < self.camera:
            for f in rng.choice([low_res, motion_blur, compression], int(rng.integers(1, 3)), False, [0.45, 0.2, 0.35]):
                im = f(im, rng)
        return im


def preview():
    """One row per dataset, one column per effect, with the labelled boxes drawn on top."""
    from pathlib import Path
    root = Path(__file__).resolve().parent.parent
    colours = [(60, 60, 255), (60, 220, 60), (255, 200, 0)]
    cols, rows = ["clean", *EFFECTS], []
    for name in ("helmet", "triple_riding", "plate", "phone"):
        labels = [f for f in sorted((root / f"data/processed/{name}/labels/val").glob("*.txt")) if f.stat().st_size]
        f = random.Random(4).choice(labels)
        im = cv2.imread(str(f).replace("/labels/", "/images/")[:-3] + "jpg")
        k = 640 / max(im.shape[:2])
        im = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
        cells = []
        for j, c in enumerate(cols):
            x = im.copy() if c == "clean" else EFFECTS[c](im, np.random.default_rng(j))
            h, w = x.shape[:2]
            for line in f.read_text().splitlines():
                k, cx, cy, bw, bh = map(float, line.split())
                p, q = (int((cx - bw/2) * w), int((cy - bh/2) * h)), (int((cx + bw/2) * w), int((cy + bh/2) * h))
                cv2.rectangle(x, p, q, colours[int(k)], 2)
            x = cv2.resize(x, None, fx=360 / max(h, w), fy=360 / max(h, w), interpolation=cv2.INTER_AREA)
            cell = np.full((390, 360, 3), 30, np.uint8)
            cell[30:30 + x.shape[0], :x.shape[1]] = x
            cv2.putText(cell, c, (6, 21), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 1, cv2.LINE_AA)
            cells.append(cell)
        rows.append(np.hstack(cells))
    out = root / "runs/weather_preview.jpg"
    out.parent.mkdir(exist_ok=True)
    cv2.imwrite(str(out), np.vstack(rows))
    print(out)


if __name__ == "__main__":
    preview()
