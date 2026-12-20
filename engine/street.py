"""My own road test: near video from a phone, filmed in Chennai. Every vehicle gets a speed, and every near bike is cut
out of the phone camera picture, made clearer, and checked by all models.

    .venv/bin/python engine/street.py                 all clips in clips.json with "near"
    .venv/bin/python engine/street.py --sum           only the totals
    .venv/bin/python engine/street.py market --again  only the rules again, with what the models saw last time

Results: web/public/footage/<clip>/ for the Live page, and web/src/content/street.json with the totals.
The clips are shown as they were filmed. With BLUR = True, faces and plates are covered in everything that is written
here. No plate is looked up.
"""
import json
import pickle
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np

import closeup
import rules as R
import run as E
import ruler
from see import PERSON, ROOT, Eyes, faces, follow, look_at, share, video

CLIPS = json.loads((ROOT / "engine/clips.json").read_text())
NEAR = [k for k, c in CLIPS.items() if c.get("near")]

BLUR = False


def hidden_number(text):
    """"TN 05 BM 0826" -> "TN 05 •• ••26": the state and the district, and enough to see that it was read."""
    part = text.split()
    return f"{part[0]} {part[1]} •• ••{part[-1][-2:]}"


def rejoin(seen, names):
    """A bike that was lost for a moment comes back under a new number. If it starts where and when another one ended, and
    is as large, it is the same bike."""
    for k in sorted(seen, key=lambda k: seen[k][0]["t"]):
        if names[k] == "person":
            continue
        for j in seen:
            if j == k or names[j] != names[k] or not 0 < seen[k][0]["t"] - seen[j][-1]["t"] < 0.7:
                continue
            a, b = seen[k][0]["box"], seen[j][-1]["box"]
            inside = np.prod((np.minimum(a[2:], b[2:]) - np.maximum(a[:2], b[:2])).clip(0)) / min(np.prod(a[2:] - a[:2]), np.prod(b[2:] - b[:2]))
            if share(a, b[None])[0] > 0.5 or (inside > 0.8 and 0.7 < (a[3] - a[1]) / (b[3] - b[1]) < 1.4):
                seen[j] += seen.pop(k)
                break


def see(key, clip):
    """The slow part: all models on ten pictures a second, the movement of the hand, and the close-ups at full size."""
    path = ROOT / clip["video"]
    pictures = look_at(path, Eyes(), say=lambda *a, **b: None, near_camera=True)
    ruler.hold_still(pictures, video(path))
    return pictures, find_private(path, pictures)


def find_private(path, pictures):
    """All faces and all number plates in every picture, only to blur them: on each vehicle, and once more everywhere."""
    eyes, plates = Eyes(), {}
    for p, (t, im) in zip(pictures, video(path)):
        grey, v = cv2.cvtColor(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY), cv2.COLOR_GRAY2BGR), p["det"]
        cars = [j for j in range(len(v)) if v[j, 5] != PERSON and v[j, 3] - v[j, 1] > 60]
        boxes, rows = v[cars, :4].astype(int).clip(0), [eyes("plates", [grey], 1920, 0.1)[0][:, :4]]
        for j, b, r in zip(cars, boxes, eyes.closeups("plates", [grey[b[1]:b[3], b[0]:b[2]] for b in boxes], 512, 0.08)):
            r = r[:, :4] + np.array([b[0], b[1], b[0], b[1]], np.float32)
            p["close"].setdefault(j, {})["plates"] = r
            rows.append(r)
        r = np.concatenate(rows)
        w, h = r[:, 2] - r[:, 0], r[:, 3] - r[:, 1]
        plates[p["t"]] = r[(w < 0.2 * im.shape[1]) & (h < 0.12 * im.shape[0])]
    return dict(faces=faces(path, 0.25), plates=plates)


def away(sights):
    """A vehicle that drives away gets smaller: we see the people on it from behind."""
    tall = [s["box"][3] - s["box"][1] for s in sights if not s["hidden"][1] and not s["hidden"][3]]
    n = max(1, len(tall) // 4)
    return len(tall) >= 4 and np.median(tall[-n:]) < 0.93 * np.median(tall[:n])


def private(seen, names, found, t):
    """What must be blurred at this moment. From behind, only the front of a head is covered: that hides a face seen from
    the side, and the missing helmet can still be seen."""
    out = []
    for k, sights in seen.items():
        box, s = E.at(sights, t)
        if box is None:
            continue
        (w, h), was = box[2:] - box[:2], s["box"]
        if names[k] == "person":  # somebody near the camera is cut off below, so the head is a larger part of the box
            tall = 0.2 * h if not s["hidden"][3] else max(0.2 * h, min(0.75 * w, 0.5 * h))
            out.append((np.array([box[0] + 0.1 * w, box[1] - 0.02 * h, box[2] - 0.1 * w, box[1] + tall]), "head"))
        elif names[k] in ("two_wheeler", "bicycle"):
            scale = np.tile((box[2:] - box[:2]) / (was[2:] - was[:2]), 2)
            heads = [(q[:4] - np.tile(was[:2], 2)) * scale + np.tile(box[:2], 2) for q in s.get("heads", [])]
            heads = heads or [np.array([box[0] + 0.1 * w, box[1], box[2] - 0.1 * w, box[1] + 0.3 * h])]
            x = R.direction(sights, min(range(len(sights)), key=lambda i: abs(sights[i]["t"] - t)))[0]
            for q in heads:
                if away(sights):
                    if abs(x) < 0.25:
                        continue
                    half = (q[2] - q[0]) * 0.45
                    q = np.array([q[0], q[1], q[0] + half, q[3]] if x < 0 else [q[2] - half, q[1], q[2], q[3]])
                out.append((q, "head"))
        if names[k] != "person":
            near = sorted((q for q in sights if len(q.get("plates", [])) and abs(q["t"] - t) < 1.0), key=lambda q: abs(q["t"] - t))
            for q in near[:2]:
                p = E.plate_of(q)
                if p is not None:
                    out.append((p * np.tile([w, h], 2) + np.tile(box[:2], 2), "plate"))
    for kind, rows, gap in (("head", found["faces"], 0.15), ("plate", found["plates"], 0.12)):
        out += [(b, kind) for q in rows if abs(q - t) < gap for b in rows[q]]
    return out


def judge(key, clip, pictures, looks=None):
    """Follows everybody, and decides. Speed and direction come from the video, everything else from the close-ups."""
    if "cars" in clip:
        clip = dict(clip, ground=ruler.ground(clip["cars"], pictures))
    seen, names = follow(pictures)
    R.one_owner(seen, names)
    rejoin(seen, names)
    everyone, seen = seen, E.real_users(seen, names)
    looks = closeup.closeups(ROOT / clip["original"], seen, names, E.at, known=looks)
    events, kmh = E.decide(clip, seen, names, pictures[0]["size"])
    lost = np.array([p["t"] for p in pictures if p.get("lost")])
    kmh = {k: {t: v for t, v in rows.items() if not (np.abs(lost - t) < 0.6).any()} for k, rows in kmh.items()}
    events = [e for e in events if e["type"] in ("wrong_side", "overspeed")]
    looks = {k: sorted(v, key=lambda q: q["t"]) for k, v in looks.items() if k in seen}
    said = {k: closeup.decide(v) for k, v in looks.items()}
    for k, d in said.items():
        if names[k] != "two_wheeler":
            continue
        for kind in ("no_helmet", "triple_riding", "phone_use"):
            yes, sure = d[kind]
            if not sure:
                continue
            good = [q for q in looks[k] if closeup.agrees(q, kind)]
            best = max(good, key=lambda q: q["at"][3] - q["at"][1])
            details = dict(no_helmet=dict(seat=seat(seen[k], best), helmet_state="no_helmet", riders_on_vehicle=max(1, d["people"])),
                           triple_riding=dict(riders=max(3, d["people"]), min_frames=d["pictures"]),
                           phone_use=dict(experimental=True, cues=dict(phone_near_head_or_hand=True, pose_hand_at_ear=False, pose_head_tilt=False)))[kind]
            events.append(dict(type=kind, track_id=k, cls="two_wheeler", t=sorted(q["t"] for q in good)[min(2, len(good) - 1)],
                               best=dict(t=best["t"], box=best["at"]), votes=(d["pictures"], yes), confidence=yes / d["pictures"], details=details))
    return clip, everyone, seen, names, looks, said, sorted(events, key=lambda e: e["t"]), kmh


def seat(sights, q):
    """Who has no helmet? The rider sits in front, so his head is further along the way that the bike goes."""
    i = min(range(len(sights)), key=lambda i: abs(sights[i]["t"] - q["t"]))
    way = R.direction(sights, i)
    heads = [((h["box"][:2] + h["box"][2:]) / 2 @ way, h) for h in q["heads"]]
    order = [h for _, h in sorted(heads, key=lambda r: -r[0])]
    bare = max(range(len(order)), key=lambda i: order[i]["bare"] if not order[i]["helmet"] else 0)
    return ("rider", "pillion1", "pillion2")[min(bare, 2)]


def shown(seen, names, events, kmh, said):
    """The boxes for the website. What the close-ups decided is stronger than the first, smaller look."""
    out = E.frames(seen, names, events, kmh)
    safe = {k for k, d in said.items() if d["helmet"][1] and not any(e["track_id"] == k and e["type"] == "no_helmet" for e in events)}
    for f in out:
        for o in f["objects"]:
            o.pop("vote", None)
            if o["track_id"] in safe:
                o["riders"] = [dict(r, helmet="helmet") for r in o.get("riders", [])]
                if not o.get("flags"):
                    o["flags"] = ["compliant"]
            elif o.get("flags") == ["compliant"]:
                del o["flags"]
    return out


def write_blurred(folder, info, rate, everyone, names, found):
    i = 0
    pipe = E.ffmpeg(folder / "video.mp4", 1280, 720, round(rate, 3))

    def small(job):
        im, t = job
        return cv2.resize(E.blur(im, private(everyone, names, found, t)), (1280, 720), interpolation=cv2.INTER_AREA).tobytes()
    with ThreadPoolExecutor(3) as pool:
        ok, im = info.read()
        while ok:
            some = []
            while ok and len(some) < 12:
                some.append((im, i / rate))
                i += 1
                ok, im = info.read()
            for q in pool.map(small, some):
                pipe.stdin.write(q)
    pipe.stdin.close()
    if pipe.wait():
        raise SystemExit("ffmpeg could not write the video")


def write(key, clip, everyone, seen, names, found, looks, said, events, kmh):
    """The video, the pictures of every violation, and the file with all results."""
    folder = E.OUT / key
    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.glob("*.jpg"):
        old.unlink()
    for k, rows in looks.items():  # the plates that the close-ups found are blurred too
        for q in rows:
            plates = np.array([((r["box"] - np.tile(q["box"][:2], 2)) / 2 + np.tile(q["at"][:2], 2)) for r in q["reads"]], np.float32).reshape(-1, 4)
            if len(plates):
                i = min(range(len(everyone[k])), key=lambda i: abs(everyone[k][i]["t"] - q["t"]))
                everyone[k][i]["plates"] = plates

    info = cv2.VideoCapture(str(ROOT / clip["video"]))
    rate, total = info.get(cv2.CAP_PROP_FPS), info.get(cv2.CAP_PROP_FRAME_COUNT)
    if BLUR:
        write_blurred(folder, info, rate, everyone, names, found)
    else:
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(ROOT / clip["original"]), "-an", "-vf", "fps=30,scale=1280:720:flags=lanczos", "-c:v", "libx264",
                        "-preset", "medium", "-crf", "26", "-g", "30", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(folder / "video.mp4")], check=True)

    big, rows = cv2.VideoCapture(str(ROOT / clip["original"])), []
    for e in events:
        t, name = e["best"]["t"], f"{e['track_id']}-{e['type']}"
        big.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
        im = big.read()[1]
        if BLUR:
            im = E.no_plates(E.blur(im, [(b * 2, kind) for b, kind in private(everyone, names, found, t)]), e["best"]["box"] * 2)
        where = E.evidence(im, dict(best=dict(box=e["best"]["box"] * 2)), name, folder)
        rows.append(dict(id=f"{key}-{name}", type=e["type"], t=round(e["t"], 2), track_id=e["track_id"], cls=e["cls"], confidence=round(float(e["confidence"]), 2),
                         votes=dict(frames=e["votes"][0], agreeing=e["votes"][1]), details=e["details"],
                         picture=f"{name}.jpg", close_up=f"{name}-near.jpg", board=f"{name}-board.jpg", box=where))
    data = dict(schema="trazeai.detections/v1", camera_id=f"clip-{key}", simulated=False, made_at=time.strftime("%Y-%m-%dT%H:%M:%S%z"),
                source=dict(name=clip["title"], width=1920, height=1080, fps=round(rate, 2), duration_s=round(total / rate, 2), masked=BLUR, place=clip["place"],
                            credit=clip["credit"], page="", licence=clip["licence"], speed_limit_kmh=clip["speed_limit_kmh"]),
                events=rows, frames=shown(seen, names, events, kmh, said))
    (folder / "detections.json").write_text(json.dumps(data, separators=(",", ":")))
    return total / rate


def main(keys, again):
    E.KEEP.mkdir(exist_ok=True)
    for key in keys:
        clip, save, close, t0 = CLIPS[key], E.KEEP / f"{key}.pkl", E.KEEP / f"{key}-close.pkl", time.time()
        if again and save.exists():
            pictures, found = pickle.loads(save.read_bytes())
        else:
            pictures, found = see(key, clip)
            save.write_bytes(pickle.dumps((pictures, found)))
        if not isinstance(found, dict) or "plates" not in found:
            found = find_private(ROOT / clip["video"], pictures)
            save.write_bytes(pickle.dumps((pictures, found)))
        looks = pickle.loads(close.read_bytes()) if again and close.exists() else None
        clip, everyone, seen, names, looks, said, events, kmh = judge(key, clip, pictures, looks)
        close.write_bytes(pickle.dumps(looks))
        (E.KEEP / f"{key}-said.pkl").write_bytes(pickle.dumps((clip, seen, names, said, events, kmh)))
        seconds = write(key, clip, everyone, seen, names, found, looks, said, events, kmh)
        print(key, f"{seconds:.0f} s of video, {len(events)} alerts, {time.time() - t0:.0f} s", flush=True)


def summary():
    """All clips together, with what I saw by eye, for the website and the documents."""
    seen_by_eye = json.loads((ROOT / "engine/road_review.json").read_text())
    total = dict(clips=0, seconds=0.0, vehicles=0, bikes=0, speeds=0, looks=0, plates=0, alerts=0, no_helmet=0, triple_riding=0, overspeed=0, wrong_side=0, phone_use=0)
    cases = {}
    for key in NEAR:
        clip, seen, names, said, events, kmh = pickle.loads((E.KEEP / f"{key}-said.pkl").read_bytes())
        info = json.loads((E.OUT / key / "detections.json").read_text())
        vehicles = [k for k in seen if names[k] not in ("person", "bicycle")]
        total["clips"] += 1
        total["seconds"] += info["source"]["duration_s"]
        total["vehicles"] += len(vehicles)
        total["bikes"] += sum(names[k] == "two_wheeler" for k in vehicles)
        total["speeds"] += sum(len(kmh.get(k, {})) >= 8 for k in vehicles)
        total["looks"] += sum(d["pictures"] for d in said.values())
        total["plates"] += sum(d["plate"] is not None for d in said.values())
        total["alerts"] += len(events)
        for e in events:
            total[e["type"]] += 1
            v = list(kmh.get(e["track_id"], {}).values())
            speed = f"about {np.median(v):.0f} km/h" if v else ""
            says = dict(no_helmet="No helmet", triple_riding="Three on a bike", overspeed="Too fast").get(e["type"], e["type"])
            votes = f"{e['votes'][1]} of {e['votes'][0]} pictures agree"
            name = f"{e['track_id']}-{e['type']}"
            cases[f"{key}-{name}"] = dict(clip=key, t=round(e["t"], 1), picture=f"{name}-near.jpg", says=says,
                                          detail=f"{speed}, limit set to {clip['speed_limit_kmh']}".capitalize() if e["type"] == "overspeed" else ", ".join(filter(None, (votes, speed))))
    r = seen_by_eye
    total |= dict(seconds=round(total["seconds"], 1), judged=total["alerts"] - len(r["not_judged"]), right=total["alerts"] - len(r["not_judged"]) - len(r["wrong"]),
                  missed=len(r["missed_bare_head"]), missed_three=len(r["missed_three"]), too_short=len(r["too_short"]), cases=[cases[c] for c in r["cases"]])
    (ROOT / "web/src/content/street.json").write_text(json.dumps(total, indent=1) + "\n")
    print(json.dumps({k: v for k, v in total.items() if k != "cases"}))

if __name__ == "__main__":
    names = [a for a in sys.argv[1:] if not a.startswith("-")] or NEAR
    if "--sum" not in sys.argv:
        main(names, "--again" in sys.argv)
    if all((E.KEEP / f"{k}-said.pkl").exists() for k in NEAR):
        summary()
