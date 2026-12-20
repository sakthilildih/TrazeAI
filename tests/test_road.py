"""The second look at near bikes, and following them, in my road test (engine/closeup.py, engine/street.py)."""
import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "engine"))
import closeup  # noqa: E402
import street  # noqa: E402


def head(x, bare, tall=100):
    return dict(box=np.array([x, 0, x + 80, tall], float), bare=bare, helmet=bare < 0.5, sure=0.9)


def look(heads, three=0.0, phone=None, text=None):
    reads = [dict(text=text, valid=True, sure=0.95, box=np.zeros(4), found=0.9)] if text else []
    return dict(heads=heads, three=three, phone=phone, plate=reads[0] if reads else None, reads=reads)


class CloseUps(unittest.TestCase):
    def test_half_of_the_pictures_must_agree(self):
        self.assertTrue(closeup.decide([look([head(0, 0.9)])] * 3 + [look([head(0, 0.1)])] * 3)["no_helmet"][1])
        self.assertFalse(closeup.decide([look([head(0, 0.9)])] * 3 + [look([head(0, 0.1)])] * 4)["no_helmet"][1])

    def test_two_pictures_are_never_enough(self):
        self.assertFalse(closeup.decide([look([head(0, 0.9)])] * 2)["no_helmet"][1])

    def test_head_of_the_next_bike_is_no_third_rider(self):
        heads = [head(0, 0.1), head(90, 0.1), head(180, 0.1)]
        self.assertFalse(closeup.decide([look(heads)] * 6)["triple_riding"][1])
        self.assertTrue(closeup.decide([look(heads, three=0.3)] * 6)["triple_riding"][1])

    def test_small_head_far_behind_is_left_out(self):
        self.assertEqual(len(closeup.near_heads([head(0, 0.1), head(90, 0.9, tall=50)])), 1)

    def test_phone_in_a_holder_is_allowed(self):
        self.assertFalse(closeup.agrees(look([head(300, 0.9)], phone=np.array([100, 120, 150, 200, 0.9, 0])), "phone_use"))
        self.assertTrue(closeup.agrees(look([head(300, 0.9)], phone=np.array([280, 60, 310, 110, 0.9, 0])), "phone_use"))

    def test_plate_needs_three_equal_readings(self):
        self.assertIsNone(closeup.decide([look([], text="TN 01 AB 1234")] * 2)["plate"])
        self.assertEqual(closeup.decide([look([], text="TN 01 AB 1234")] * 3)["plate"]["text"], "TN 01 AB 1234")


class Following(unittest.TestCase):
    def test_a_lost_bike_gets_its_number_back(self):
        def at(t, x):
            return dict(t=t, box=np.array([x, 0, x + 100, 200], float))
        seen = {1: [at(0, 0), at(1, 10)], 2: [at(1.3, 14), at(2, 20)], 3: [at(1.3, 600)]}
        street.rejoin(seen, {1: "two_wheeler", 2: "two_wheeler", 3: "two_wheeler"})
        self.assertEqual({k: len(v) for k, v in seen.items()}, {1: 4, 3: 1})


if __name__ == "__main__":
    unittest.main()
