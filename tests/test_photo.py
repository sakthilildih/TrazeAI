"""Number plates and the photo check. The last tests run the real models on real road pictures from this repository."""
import json
import sys
import unittest
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
import photo  # noqa: E402

PLATES = json.loads((ROOT / "tests/plates.json").read_text())


class Numbers(unittest.TestCase):
    def test_indian_numbers(self):
        for raw, want in PLATES["valid"].items():
            with self.subTest(raw):
                self.assertEqual(photo.number(raw)[0], want)

    def test_does_not_guess(self):
        for raw in PLATES["invalid"]:
            with self.subTest(raw):
                self.assertIsNone(photo.number(raw))


class Heads(unittest.TestCase):
    BIKE, HEAD = np.array([0, 0, 100, 200, 0.9, 0.0]), [40, 10, 60, 30]

    def rows(self, kind, sure):
        return np.array([[*self.HEAD, sure, kind]], float)

    def test_bare_only_when_both_looks_agree(self):
        (h,) = photo.heads_on(self.BIKE, self.rows(1, 0.9), self.rows(1, 0.8))
        self.assertFalse(h["helmet"])

    def test_black_helmet_that_looks_like_hair_once(self):
        (h,) = photo.heads_on(self.BIKE, self.rows(1, 0.9), self.rows(2, 0.8))
        self.assertTrue(h["helmet"])


class Violations(unittest.TestCase):
    def test_safe_ride(self):
        self.assertEqual(photo.violations(dict(heads=[dict(helmet=True, bare=0.0)], three=0.1, phone=None)), [])

    def test_three_without_helmets(self):
        kinds = [v[0] for v in photo.violations(dict(heads=[dict(helmet=False, bare=0.9)] * 3, three=0.9, phone=None))]
        self.assertEqual(kinds, ["no_helmet", "triple_riding"])


class RealModels(unittest.TestCase):
    """Every sample picture must still give the answer that is saved for it."""

    @classmethod
    def setUpClass(cls):
        cls.models = photo.Models()

    def test_sample_pictures(self):
        samples = json.loads((ROOT / "web/src/content/samples.json").read_text())
        self.assertGreater(len(samples), 10)
        for s in samples:
            with self.subTest(s["name"]):
                bikes, _ = photo.check(self.models, cv2.imread(str(ROOT / f"web/public/samples/{s['name']}.jpg")))
                found = {v[0] for b in bikes for v in photo.violations(b)}
                self.assertEqual(found, {f["type"] for f in s["found"]})

    def test_reads_a_real_plate(self):
        bikes, _ = photo.check(self.models, cv2.imread(str(ROOT / "web/public/samples/three-1.jpg")))
        self.assertIn("TN 74 AJ 9587", [b["plate"]["text"] for b in bikes if b["plate"]])


if __name__ == "__main__":
    unittest.main()
