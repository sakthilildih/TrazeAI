"""The rules of the engine, on made-up rides where the right answer is known."""
import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "engine"))
import rules  # noqa: E402
import see  # noqa: E402


def ride(n=20, start=(500, 100), way=(0, 200), tall=100, **more):
    """A bike seen 10 times a second. `way` is its movement in pixels a second."""
    out = []
    for i in range(n):
        x, y = start[0] + way[0] * i / 10, start[1] + way[1] * i / 10
        out.append(dict(t=i / 10, foot=np.array([x, y], float), box=np.array([x - 25, y - tall, x + 25, y], float), hidden=[False] * 4,
                        **{k: v(i) if callable(v) else v for k, v in more.items()}))
    return out


def heads(*bare, sure=0.9):
    """One row for each head: box, how sure, class, how sure that it is bare."""
    return np.array([[480 + 20 * i, 100, 495 + 20 * i, 115, sure, 1, b] for i, b in enumerate(bare)], np.float32).reshape(-1, 7)


def people(*sure):
    return np.array([[480, 100, 520, 160, s, 0] for s in sure], np.float32).reshape(-1, 6)


class Vote(unittest.TestCase):
    def test_one_picture_never_decides(self):
        self.assertIsNone(rules.vote([True]))
        self.assertIsNone(rules.vote([False] * 9 + [True] + [False] * 9))

    def test_eight_of_ten_is_enough(self):
        self.assertEqual(rules.vote([True] * 8 + [False] * 2), (9, 10, 8))

    def test_seven_of_ten_is_not(self):
        self.assertIsNone(rules.vote([True] * 7 + [False] * 3))

    def test_longest_look_ignores_one_lucky_picture(self):
        self.assertLess(rules.longest_look([0] * 14 + [1] + [0] * 14), 0.1)
        self.assertEqual(rules.longest_look([]), 0.0)


class Helmet(unittest.TestCase):
    def test_bare_head_is_found(self):
        e = rules.no_helmet(ride(heads=heads(0.9), people=people(0.9)))
        self.assertEqual(e["details"]["helmet_state"], "no_helmet")
        self.assertEqual(e["details"]["seat"], "rider")
        self.assertGreaterEqual(e["votes"][1], 8)

    def test_helmet_gives_no_alert(self):
        self.assertIsNone(rules.no_helmet(ride(heads=heads(0.1), people=people(0.9))))

    def test_pillion_without_helmet(self):
        # the bike drives to the right, so the head on the left sits behind
        e = rules.no_helmet(ride(way=(200, 0), heads=heads(0.9, 0.0), people=people(0.9, 0.9)))
        self.assertEqual(e["details"]["seat"], "pillion1")

    def test_seen_for_a_moment_only(self):
        self.assertIsNone(rules.no_helmet(ride(heads=lambda i: heads(0.9 if i < 4 else 0.0), people=people(0.9))))


class Three(unittest.TestCase):
    def test_three_people(self):
        e = rules.triple_riding(ride(heads=heads(0, 0, 0), people=people(0.9, 0.9, 0.9), three=0.95))
        self.assertEqual(e["details"]["riders"], 3)

    def test_two_people(self):
        self.assertIsNone(rules.triple_riding(ride(heads=heads(0, 0), people=people(0.9, 0.9), three=0.1)))

    def test_too_short(self):
        self.assertIsNone(rules.triple_riding(ride(n=5, heads=heads(0, 0, 0), people=people(0.9, 0.9, 0.9), three=0.95)))


class Phone(unittest.TestCase):
    def test_phone_is_marked_experimental(self):
        self.assertTrue(rules.phone_use(ride(phone=0.8))["details"]["experimental"])

    def test_no_phone(self):
        self.assertIsNone(rules.phone_use(ride(phone=0.1)))


class WrongSide(unittest.TestCase):
    def traffic(self, n=8):
        return {i: ride(n=30, start=(500 + 4 * i, 100), way=(0, 200)) for i in range(n)}

    def test_finds_the_one_against_the_traffic(self):
        users = self.traffic() | {"wrong": ride(n=30, start=(510, 680), way=(0, -200))}
        _, found = rules.wrong_way(users, (1920, 1080))
        self.assertEqual(list(found), ["wrong"])
        self.assertGreater(found["wrong"]["details"]["heading_error_deg"], 170)

    def test_normal_traffic_gives_no_alarm(self):
        self.assertEqual(rules.wrong_way(self.traffic(), (1920, 1080))[1], {})

    def test_says_nothing_where_too_few_passed(self):
        users = self.traffic(2) | {"wrong": ride(n=30, start=(510, 680), way=(0, -200))}
        self.assertEqual(rules.wrong_way(users, (1920, 1080))[1], {})

    def test_a_standing_bike_is_not_judged(self):
        users = self.traffic() | {"parked": ride(n=30, start=(510, 400), way=(0, 0))}
        self.assertEqual(rules.wrong_way(users, (1920, 1080))[1], {})


class Speed(unittest.TestCase):
    ROAD = dict(h=np.diag([0.05, 0.05, 1.0]), area=[[0, 0], [1920, 0], [1920, 1080], [0, 1080]])  # 20 pixels are one metre

    def test_ten_metres_a_second_is_36(self):
        kmh = rules.speeds(ride(way=(0, 200)), self.ROAD)
        self.assertTrue(kmh)
        for v in kmh.values():
            self.assertAlmostEqual(v, 36, delta=0.1)

    def test_over_the_limit(self):
        s = ride(way=(0, 300))
        self.assertEqual(rules.overspeed(s, rules.speeds(s, self.ROAD), 40)["details"]["led_message"], "YOUR SPEED 54, SLOW DOWN")

    def test_a_little_over_is_left_alone(self):
        s = ride(way=(0, 244))  # 44 km/h
        self.assertIsNone(rules.overspeed(s, rules.speeds(s, self.ROAD), 40))

    def test_outside_the_measured_road(self):
        road = dict(self.ROAD, area=[[0, 0], [10, 0], [10, 10], [0, 10]])
        self.assertEqual(rules.speeds(ride(), road), {})


class Boxes(unittest.TestCase):
    def test_share(self):
        a = np.array([0, 0, 10, 10.0])
        np.testing.assert_allclose(see.share(a, np.array([[0, 0, 10, 10], [20, 20, 30, 30], [0, 0, 10, 5.0]])), [1, 0, 0.5], atol=1e-6)

    def test_within(self):
        area = [[0, 0], [10, 0], [10, 10], [0, 10]]
        self.assertTrue(rules.within(area, (5, 5)))
        self.assertFalse(rules.within(area, (15, 5)))

    def test_a_head_belongs_to_one_bike_only(self):
        a, b = ride(n=1, start=(500, 200), heads=heads(0.9), people=people()), ride(n=1, start=(530, 200), heads=heads(0.9), people=people())
        rules.one_owner({1: a, 2: b}, {1: "two_wheeler", 2: "two_wheeler"})
        self.assertEqual(len(a[0]["heads"]) + len(b[0]["heads"]), 1)


if __name__ == "__main__":
    unittest.main()
