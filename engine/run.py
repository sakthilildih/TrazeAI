"""Turns a road video into what the website shows: boxes, violations, evidence pictures, and a copy of the
video with faces and number plates blurred into the picture.

    .venv/bin/python engine/run.py mandalay        one clip from engine/clips.json
    .venv/bin/python engine/run.py --all
    .venv/bin/python engine/run.py mandalay --again   use what the models saw last time, only run the rules again

Results go to web/public/footage/.
"""
import argparse
import json
import pickle
import subprocess
import time

import cv2
import numpy as np

import photo
import plates
import rules as R
from see import HELMET, ROOT, Eyes, faces, follow, look_at

OUT, KEEP = ROOT / "web/public/footage", ROOT / "engine/cache"
PLATES = photo.Models()
RULES = ("no_helmet", "triple_riding", "wrong_side", "phone_use", "overspeed")


def moves(sights):
    """Did this vehicle go anywhere? Parked ones, and things that only look like a vehicle, are left out."""
    way = np.array([s["foot"] for s in sights])
    tall = np.median([s["box"][3] - s["box"][1] for s in sights])
    return np.linalg.norm(np.percentile(way, 90, axis=0) - np.percentile(way, 10, axis=0)) > 0.5 * tall


def real_users(seen, names):
    """Drops what was seen only for a moment, hardly recognised, or never moved."""
    return {i: s for i, s in seen.items() if len(s) >= 4
            and (names[i] == "person" or (np.mean([q["conf"] for q in s]) >= 0.33 and (len(s) < 15 or moves(s))))}


def wrong_way(clip, seen, names, size):
    """{vehicle: event}. The direction of the traffic is learned from the vehicles in the clip. After a cut the camera
    looks somewhere else, so it starts again."""
    out, ends = {}, (*clip.get("cuts", []), float("inf"))
    for start, end in zip((0.0, *ends), ends):
        out |= R.wrong_way({i: s for i, s in seen.items() if names[i] not in ("person", "bicycle") and start <= s[0]["t"] < end}, size)[1]
    return out


def decide(clip, seen, names, size):
    """Runs every rule on every road user. Returns the events and the speed of each vehicle at each moment."""
    events, kmh = [], {}
    if "ground" in clip:
        ground = dict(clip["ground"], h=cv2.getPerspectiveTransform(np.float32(clip["ground"]["image"]), np.float32(clip["ground"]["metres"])))
        kmh = {i: R.speeds(s, ground) for i, s in seen.items() if names[i] not in ("person", "bicycle")}
    against = wrong_way(clip, seen, names, size)
    for i, s in seen.items():
        found = {}
        if names[i] == "two_wheeler":
            bike = R.judged(s)
            found = dict(no_helmet=R.no_helmet(bike), triple_riding=R.triple_riding(bike), phone_use=R.phone_use(bike))
        if names[i] not in ("person", "bicycle"):
            found["wrong_side"] = against.get(i)
            found["overspeed"] = R.overspeed(s, kmh.get(i, {}), clip["speed_limit_kmh"])
        events += [dict(type=k, track_id=i, cls=names[i], **e) for k, e in found.items() if e]
    return sorted(events, key=lambda e: e["t"]), kmh


def at(sights, t, gap=0.35):
    """Where a road user is at any moment: between two sightings the box moves in a straight line."""
    ts = np.array([s["t"] for s in sights])
    k = int(np.searchsorted(ts, t + 1e-6))
    a, b = sights[max(k - 1, 0)], sights[min(k, len(sights) - 1)]
    if t < ts[0] - 1e-6 or t > ts[-1] + 0.12 or b["t"] - a["t"] > gap:
        return None, None
    f = 0 if b["t"] <= a["t"] else np.clip((t - a["t"]) / (b["t"] - a["t"]), 0, 1)
    return a["box"] * (1 - f) + b["box"] * f, (a if f < 0.5 else b)


def plate_of(s):
    """The best plate on a vehicle, as parts of its box. Whatever is too large or too high is not a plate."""
    size = s["box"][2:] - s["box"][:2]
    for p in (s["plates"] - np.tile(s["box"][:2], 2)) / np.tile(size, 2):  # the surest comes first
        w, h = (p[2:] - p[:2]) * size
        if p[2] - p[0] < 0.5 and p[3] - p[1] < 0.17 and (p[1] + p[3]) / 2 > 0.5 and 0.8 < w / h < 7:
            return p
    return None


def private(seen, names, found, t):
    """Heads and number plates at this moment, as boxes to blur."""
    out = []
    for i, sights in seen.items():
        box, s = at(sights, t)
        if box is None:
            continue
        size, was = np.tile(box[2:] - box[:2], 2), np.tile(s["box"][2:] - s["box"][:2], 2)

        def here(b):
            return (b - np.tile(s["box"][:2], 2)) / was * size + np.tile(box[:2], 2)
        w, h = size[:2]
        if names[i] == "person":
            out.append((np.array([box[0] + 0.15 * w, box[1] - 0.02 * h, box[2] - 0.15 * w, box[1] + 0.2 * h]), "head"))
        elif names[i] in ("two_wheeler", "bicycle"):
            heads = s.get("heads", [])
            out += [(here(q[:4]), "head") for q in heads]
            if not len(heads):
                out.append((np.array([box[0] + 0.1 * w, box[1], box[2] - 0.1 * w, box[1] + 0.3 * h]), "head"))
        if names[i] != "person":
            plates = [q for q in sights if len(q.get("plates", [])) and abs(q["t"] - t) < 1.0]
            for q in sorted(plates, key=lambda q: abs(q["t"] - t))[:2]:
                p = plate_of(q)
                if p is not None:
                    out.append((p * size + np.tile(box[:2], 2), "plate"))
    near = min(found, key=lambda q: abs(q - t), default=None)
    if near is not None and abs(near - t) < 0.15:
        out += [(b, "head") for b in found[near]]
    return out


def blur(im, regions):
    """Blurs each box: strongly where the face is, lightly above it, so an officer can still see hair or a helmet."""
    H, W = im.shape[:2]
    for b, kind in regions:
        w, h = b[2] - b[0], b[3] - b[1]
        g = 0.12 if kind == "head" else 0.25
        x1, y1, x2, y2 = (int(round(v)) for v in (max(b[0] - g * w, 0), max(b[1] - g * h, 0), min(b[2] + g * w, W), min(b[3] + g * h, H)))
        if x2 - x1 < 4 or y2 - y1 < 4:
            continue
        part = im[y1:y2, x1:x2]
        soft = cv2.GaussianBlur(part, (0, 0), max(2.0, 0.15 * min(w, h) if kind == "head" else 0.3 * min(w, h)))
        mask = np.zeros(part.shape[:2], np.float32)
        if kind == "head":  # the face is below the hair or the helmet, so the top keeps more of its shape
            cv2.ellipse(mask, ((x2 - x1) // 2, (y2 - y1) // 2), ((x2 - x1) // 2, (y2 - y1) // 2), 0, 0, 360, 1, -1)
            mask *= np.interp(np.linspace(0, 1, y2 - y1), [0.3, 0.48], [0, 1])[:, None].astype(np.float32)
            part = cv2.GaussianBlur(part, (0, 0), max(1.0, 0.035 * min(w, h)))
        else:
            mask[:] = 1
        mask = cv2.GaussianBlur(mask, (0, 0), 1.2)[..., None]
        im[y1:y2, x1:x2] = (soft * mask + part * (1 - mask)).astype(np.uint8)
    return im


def ffmpeg(path, w, h, fps):
    return subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{w}x{h}", "-r", str(fps), "-i", "-",
                             "-c:v", "libx264", "-preset", "medium", "-crf", "23", "-g", "30", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(path)],
                            stdin=subprocess.PIPE)


def evidence(im, e, name, folder):
    """Three pictures of an event, cut from the blurred frame: the scene, the vehicle close up, and one for the board."""
    H, W = im.shape[:2]
    b = e["best"]["box"]
    cx, cy, h = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2, b[3] - b[1]
    t = float(np.clip(h / 0.42, 360, H))
    w = t * 16 / 9
    x, y = np.clip(cx - w / 2, 0, W - w), np.clip(cy - t * 0.52, 0, H - t)
    wide = cv2.resize(im[int(y):int(y + t), int(x):int(x + w)], (1280, 720), interpolation=cv2.INTER_CUBIC)
    cv2.imwrite(str(folder / f"{name}.jpg"), wide, [1, 84])
    s = min(max(h * 0.86, (b[2] - b[0]) * 1.15), H)
    nx, ny = np.clip(cx - s / 2, 0, W - s), np.clip(b[1] - 0.06 * s, 0, H - s)
    near = cv2.resize(im[int(ny):int(ny + s), int(nx):int(nx + s)], (480, 480), interpolation=cv2.INTER_CUBIC)
    cv2.imwrite(str(folder / f"{name}-near.jpg"), near, [1, 84])
    # for the LED board, which has 46 x 46 dots for a picture: only the people, with more contrast
    k = max(0.62 * h, 0.9 * (b[2] - b[0]))
    bx, by = np.clip(cx - k / 2, 0, W - k), np.clip(b[1] - 0.03 * k, 0, H - k)
    small = cv2.resize(im[int(by):int(by + k), int(bx):int(bx + k)], (184, 184), interpolation=cv2.INTER_AREA)
    lab = cv2.cvtColor(small, cv2.COLOR_BGR2LAB)
    lab[..., 0] = cv2.createCLAHE(2.5, (3, 3)).apply(lab[..., 0])
    cv2.imwrite(str(folder / f"{name}-board.jpg"), cv2.cvtColor(lab, cv2.COLOR_LAB2BGR), [1, 88])
    return [round(float(v), 4) for v in ((b[0] - x) / w, (b[1] - y) / t, (b[2] - x) / w, (b[3] - y) / t)]


def no_plates(im, box, also=None):
    """The evidence pictures are enlarged, so the plates near this bike are looked for once more: around the whole bike,
    and closer in five parts of the picture where the wheels are. "also" is a plate that the model misses, seen by a person,
    as parts of the box of the bike."""
    (x1, y1, x2, y2), h = box, box[3] - box[1]
    found = []
    for a, b, c, d in [(x1 - 0.6 * h, y1 - 0.2 * h, x2 + 0.6 * h, y2 + 0.4 * h)] + [
            (cx - 0.3 * h, y1 + 0.4 * h, cx + 0.3 * h, y2 + 0.05 * h) for cx in np.linspace(x1 - 0.3 * h, x2 + 0.3 * h, 5)]:
        a, b = int(max(a, 0)), int(max(b, 0))
        part = im[b:int(d), a:int(c)]
        if min(part.shape[:2]) < 20:
            continue
        for look in (part, photo.grey(part)):
            found += [(p[:4] + np.array([a, b, a, b]), "plate") for p in photo.find(PLATES, "plate", look, 0.08)
                      if p[2] - p[0] < 0.45 * h and p[3] - p[1] < 0.3 * h]
    if also:
        size = np.array([x2 - x1, h, x2 - x1, h])
        found.append((np.array([x1, y1, x1, y1]) + np.array(also) * size, "plate"))
    return blur(im.copy(), found)


def frames(seen, names, events, kmh):
    """The overlay, ten times a second: every road user, and the votes while a decision is being made."""
    out, done = {}, {}
    for e in events:
        done.setdefault(e["track_id"], []).append(e)
    for i, sights in seen.items():
        bike = R.judged(sights) if names[i] == "two_wheeler" else []
        helmets = R.vote([len(s["heads"]) and R.bare(s) < 0.3 and s["heads"][:, 4].max() >= 0.5 for s in bike])
        past, last = [], None
        for s in sights:
            t = round(s["t"], 2)
            o = dict(track_id=i, cls=names[i], bbox=[int(round(v)) for v in s["box"]], conf=round(float(s["conf"]), 2))
            v = kmh.get(i, {}).get(round(s["t"], 3))
            last = v if v is not None and last is None else 0.8 * last + 0.2 * v if v is not None else last
            if v is not None:
                o["speed_kmh"] = round(last)
            found = [e for e in done.get(i, []) if s["t"] >= e["t"] - 1e-6]
            flags = [e["type"] for e in found if e["confidence"] >= R.SURE or e["type"] == "phone_use"]  # phone is marked experimental
            if "heads" in s and len(bike):
                heads = [h for h in s["heads"] if h[4] >= 0.3]
                o["riders"] = [dict(seat=("rider", "pillion1", "pillion2")[min(k, 2)], bbox=[int(round(v)) for v in h[:4]],
                                    helmet="no_helmet" if h[6] >= 0.5 else "helmet" if h[5] == HELMET and h[4] >= 0.4 else "unknown")
                               for k, h in enumerate(heads)]
                past = (past + [R.bare(s) >= R.BARE_SURE or R.count(s) >= 3])[-R.WINDOW:]
                if not found and sum(past) >= 2:
                    o["vote"] = dict(frames=len(past), agreeing=int(sum(past)), needed=R.WINDOW)
                if not found and helmets and s["t"] >= bike[helmets[0]]["t"]:
                    flags = ["compliant"]
            if flags:
                o["flags"] = flags
            out.setdefault(t, []).append(o)
    return [dict(t=t, objects=out[t]) for t in sorted(out)]


def main(key, again):
    clip = json.loads((ROOT / "engine/clips.json").read_text())[key]
    folder = OUT / key
    folder.mkdir(parents=True, exist_ok=True)
    KEEP.mkdir(exist_ok=True)
    save, t0 = KEEP / f"{key}.pkl", time.time()
    if again and save.exists():
        pictures, found = pickle.loads(save.read_bytes())
    else:
        print(f"{key}: looking at the road")
        pictures, found = look_at(ROOT / clip["video"], Eyes(), clip.get("steady_at")), faces(ROOT / clip["video"])
        save.write_bytes(pickle.dumps((pictures, found)))
    seen, names = follow(pictures, clip.get("cuts", []))
    R.one_owner(seen, names)
    everyone, seen = seen, real_users(seen, names)  # everyone is blurred, also a person on a parked bike
    events, kmh = decide(clip, seen, names, pictures[0]["size"])
    for old in folder.glob("*.jpg"):
        old.unlink()
    info = cv2.VideoCapture(str(ROOT / clip["video"]))
    W, H, rate, total = (info.get(k) for k in (cv2.CAP_PROP_FRAME_WIDTH, cv2.CAP_PROP_FRAME_HEIGHT, cv2.CAP_PROP_FPS, cv2.CAP_PROP_FRAME_COUNT))
    W, H = int(W), int(H)
    reader, held = plates.Plates(PLATES) if clip.get("own") else None, {}
    todo, rows, pipe, i = sorted(events, key=lambda e: e["best"]["t"]), [], ffmpeg(folder / "video.mp4", W, H, rate), 0
    while True:
        ok, im = info.read()
        if not ok:
            break
        t = i / rate
        now = {}
        if reader and i % max(1, round(rate / 6)) == 0:
            now = {k: b for k, s in seen.items() if names[k] not in ("person", "bicycle") and (b := at(s, t)[0]) is not None}
            reader.look(im, t, now)
        im = blur(im, private(everyone, names, found, t))
        pipe.stdin.write(im.tobytes())
        for k in now:  # the picture of the moment when the plate was seen best
            if reader.seen[k] and reader.seen[k][-1]["t"] == t and reader.seen[k][-1]["crop"].shape[0] >= max(r["crop"].shape[0] for r in reader.seen[k]):
                held[k] = im.copy()
        while todo and todo[0]["best"]["t"] <= t + 1e-6:
            e = todo.pop(0)
            e["name"] = f"{e['track_id']}-{e['type']}"
            e["where"] = evidence(no_plates(im, e["best"]["box"], clip.get("cover", {}).get(str(e["track_id"]))), e, e["name"], folder)
        i += 1
    pipe.stdin.close()
    if pipe.wait():
        raise SystemExit("ffmpeg could not write the video")
    for e in events:
        rows.append(dict(id=f"{key}-{e['name']}", type=e["type"], t=round(e["t"], 2), track_id=e["track_id"], cls=e["cls"],
                         confidence=round(float(e["confidence"]), 2), votes=dict(frames=e["votes"][0], agreeing=e["votes"][1]),
                         details=e["details"], picture=f"{e['name']}.jpg", close_up=f"{e['name']}-near.jpg", board=f"{e['name']}-board.jpg", box=e["where"]))
    numbers = []
    for k, p in (reader.found() if reader else {}).items():
        name = f"{k}-plate"
        where = evidence(held[k], dict(best=dict(box=p["box"])), name, folder)
        plates.save(p["crop"], folder / f"{name}-number.jpg")
        numbers.append(dict(id=f"{key}-{name}", t=round(p["t"], 2), track_id=k, cls=names[k], text=p["text"], confidence=p["sure"],
                            votes=dict(frames=p["votes"][0], agreeing=p["votes"][1]), picture=f"{name}.jpg", close_up=f"{name}-near.jpg",
                            board=f"{name}-board.jpg", plate_picture=f"{name}-number.jpg", box=where, papers=p["papers"]))
        print(f"  {p['t']:5.1f} s  plate {p['text']}  #{k}  {p['votes'][1]} of {p['votes'][0]} pictures agree")
    data = dict(schema="trazeai.detections/v1", camera_id=f"clip-{key}", simulated=False, made_at=time.strftime("%Y-%m-%dT%H:%M:%S%z"),
                source=dict(name=clip["title"], width=W, height=H, fps=round(rate, 2), duration_s=round(total / rate, 2), masked=True,
                            place=clip["place"], credit=clip["credit"], page=clip["page"], licence=clip["licence"], speed_limit_kmh=clip["speed_limit_kmh"]),
                events=rows, **(dict(plates=sorted(numbers, key=lambda p: p["t"])) if reader else {}), frames=frames(seen, names, events, kmh))
    (folder / "detections.json").write_text(json.dumps(data, separators=(",", ":")))
    print(f"{key}: {len(seen)} road users, {len(rows)} events, {time.time() - t0:.0f} s")
    for e in rows:
        print(f"  {e['t']:5.1f} s  {e['type']:14} #{e['track_id']:<4} sure {e['confidence']:.2f}  votes {e['votes']['agreeing']}/{e['votes']['frames']}  {e['details']}")


if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("clip", nargs="*")
    a.add_argument("--all", action="store_true")
    a.add_argument("--again", action="store_true")
    q = a.parse_args()
    for name in json.loads((ROOT / "engine/clips.json").read_text()) if q.all else q.clip:
        main(name, q.again)
