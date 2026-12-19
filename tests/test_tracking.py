"""Following vehicles: each one must keep its number."""
import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "rules"))
import tracking as T  # noqa: E402

CAR, BIKE = 2, 3


def follow(paths, n=10, skip=()):
    """paths: (class, x, y, pixels a picture). Returns the numbers seen in each picture."""
    tracker, out = T.Tracker((1920, 1080)), []
    for i in range(n):
        if i in skip:
            continue
        det = np.array([[x + v * i, y, x + v * i + 100, y + 80, 0.9, c] for c, x, y, v in paths], np.float32)
        looks = np.stack([np.full(108, 40 + 60 * k, np.float32) for k in range(len(paths))])
        seen = tracker.update(i / T.FPS, det, looks)
        out.append({round(float(k.box[-1][1])): k.id for k in seen})
    return out


class Tracking(unittest.TestCase):
    def test_one_vehicle_keeps_its_number(self):
        self.assertEqual({r[300] for r in follow([(CAR, 100, 300, 30)])}, {1})

    def test_two_vehicles_passing_do_not_swap(self):
        rows = follow([(CAR, 100, 300, 30), (CAR, 700, 500, -30)])
        self.assertEqual(len({r[300] for r in rows}), 1)
        self.assertEqual(len({r[500] for r in rows}), 1)
        self.assertNotEqual(rows[0][300], rows[0][500])

    def test_hidden_for_a_moment(self):
        self.assertEqual({r[300] for r in follow([(CAR, 100, 300, 20)], skip=(5, 6))}, {1})

    def test_the_same_vehicle_found_twice_is_kept_once(self):
        d = np.array([[0, 0, 100, 80, 0.9, 2], [2, 1, 101, 82, 0.6, 7], [500, 0, 600, 80, 0.8, 2]], np.float32)  # car and truck
        self.assertEqual(sorted(T.singles(d)), [0, 2])

    def test_a_person_on_a_bike_stays_a_person(self):
        d = np.array([[0, 0, 100, 80, 0.9, BIKE], [0, 0, 100, 80, 0.8, 0]], np.float32)
        self.assertEqual(sorted(T.singles(d)), [0, 1])

    def test_overlap(self):
        a = np.array([[0, 0, 10, 10.0]])
        self.assertEqual(T.overlap(a, np.array([[5, 5, 15, 15.0]]))[0, 0], 25)


if __name__ == "__main__":
    unittest.main()
