"""Reads the number plates in our own test video, and finds their papers.

Only for a clip with "own": true in clips.json, where everyone agreed to be filmed. A number is used when several
pictures give the same one, and when it is in engine/register.json, a made-up list of papers that looks like this:

    {"TN 74 AB 3597": {"insurance": "2026-09-22", "registration_fitness": "2033-02-28", "puc": "2027-03-03"}}

Every other plate stays blurred and is not kept.
"""
import json
from collections import defaultdict
from pathlib import Path

import cv2

import photo

REGISTER = Path(__file__).with_name("register.json")
TALL, SURE, AGREE = 150, 0.8, 3  # pixels, how sure the reading must be, and how many pictures must give the same number


class Plates:
    def __init__(self, models):
        self.models, self.seen = models, defaultdict(list)
        self.register = json.loads(REGISTER.read_text()) if REGISTER.exists() else {}
        if not self.register:
            print("engine/register.json is missing, so no plate is shown")

    def look(self, im, t, vehicles):
        """vehicles: {number of the track: box}"""
        for i, box in vehicles.items():
            if box[3] - box[1] < TALL:
                continue
            part, start = photo.cut(im, box, 0.05)
            for p in photo.find(self.models, "plate", photo.grey(part), photo.PLATE_SURE)[:1]:
                r = photo.read_plate(self.models, part, p)
                if r and r["valid"] and r["sure"] >= SURE and r["text"] in self.register:
                    x1, y1, x2, y2 = (int(max(v, 0)) for v in p[:4])
                    self.seen[i].append(dict(t=t, text=r["text"], sure=r["sure"], box=box, crop=part[y1:y2, x1:x2].copy()))

    def found(self):
        """{track: the surest picture of its number}, when enough pictures agree."""
        out = {}
        for i, rows in self.seen.items():
            if len(rows) < AGREE:
                continue
            texts = [r["text"] for r in rows]
            text = max(set(texts), key=texts.count)
            same = [r for r in rows if r["text"] == text]
            if len(same) >= AGREE:
                best = max(same, key=lambda r: r["crop"].shape[0])
                out[i] = dict(best, t=same[AGREE - 1]["t"], at=best["t"], papers=self.register[text], votes=(len(rows), len(same)))
        # a vehicle that was lost and found again has two tracks: keep the one that was read most often
        surest = {}
        for i in sorted(out, key=lambda i: -out[i]["votes"][1]):
            surest.setdefault(out[i]["text"], i)
        return {i: out[i] for i in surest.values()}


def save(crop, file):
    k = max(1.0, 120 / crop.shape[0])
    cv2.imwrite(str(file), cv2.resize(crop, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC), [1, 90])
