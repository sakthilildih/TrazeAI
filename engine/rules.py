"""The rules: from what the cameras saw to a violation.

Nothing is decided on one picture. The last pictures (about one second) vote, and most of them must agree. Then an
event is made, and it still waits for an officer. Every rule is a few lines that anyone can read.

The settings were chosen on 48 street clips with training/test_rules.py, and tested on 36 others.
"""
import numpy as np

from see import NEAR, middle, move, share

WINDOW, AGREE = 10, 0.75
BARE_SURE = 0.60  # how sure the helmet model must be that a head is bare
PEOPLE_SURE = 0.30  # the same for a person, or a head, when counting people on a bike
THREE_SURE = 0.35  # how sure the rider model and the two counts together must be of a third person, over 1.5 seconds

SURE = 0.65  # alerts below this go to an officer, but not on the picture of the live view and not on the LED board
# How often such alerts were right on all 84 clips: (least score, share that was right), the surest first.
# This share is the "confidence" of an event. The LED board only shows the surest ones.
HELMET_RIGHT = ((0.78, 0.70), (0.0, 0.47))
TRIPLE_RIGHT = ((0.40, 0.86), (0.0, 0.57))

PHONE_SURE = 0.30
CELLS = (32, 18)  # the picture is cut into this many parts to learn the direction of the traffic
OTHERS = 5  # so many other vehicles must have passed a place before anyone is judged there
SAME_WAY = 0.6  # how much they must agree: 1 means all go one way, 0 means as many go one way as the other
MOVES = 0.25  # a vehicle moves when it covers this part of its own height in a second
REACH = 2.2  # how far a vote reaches, in parts of the picture
AROUND = [(x, y, float(np.exp(-(x * x + y * y) / (2 * REACH ** 2)))) for x in range(-4, 5) for y in range(-4, 5) if x * x + y * y <= 16]
SPEED_MARGIN = 5  # km/h over the limit before the board says anything. The speed is an estimate.


def vote(yes, window=WINDOW, agree=AGREE):
    """The first moment when enough of the last pictures agree: (place in the list, pictures, how many agreed)."""
    yes = np.asarray(yes, float)
    for i in range(window, len(yes) + 1):
        n = yes[i - window:i].sum()
        if n >= agree * window:
            return i - 1, window, int(n)
    return None


def longest_look(x, n=15):
    """The highest average over n pictures in a row: one lucky picture does not make an alert sure."""
    x = np.asarray(x, float)
    return float(max((x[i:i + n].mean() for i in range(max(1, len(x) - n + 1))), default=0.0)) if len(x) else 0.0


def how_often_right(table, score):
    return next(right for least, right in table if score >= least)


def one_owner(seen, names):
    """In dense traffic the cut-out of one bike also shows the people on the next one. Every head and every person
    is given to one bike only: the one it fits best, by place and by size."""
    moments = {}
    for i, sights in seen.items():
        if names[i] in ("two_wheeler", "bicycle"):
            for s in sights:
                moments.setdefault(round(s["t"], 3), []).append(s)
    for bikes in moments.values():
        boxes = np.stack([s["box"] for s in bikes])
        size = boxes[:, 2:] - boxes[:, :2]
        for key, up, tall in (("heads", 0.10, 0.17), ("people", 0.36, 0.62)):
            rows = [(k, q) for k, s in enumerate(bikes) for q in s.get(key, [])]
            rows.sort(key=lambda r: -r[1][4])
            groups = []  # the same head, seen in the cut-outs of several bikes
            for k, q in rows:
                g = next((g for g in groups if share(q, g[0][1][None])[0] > 0.45), None)
                if g is None:
                    groups.append([(k, q)])
                else:
                    g.append((k, q))
            mine = [[] for _ in bikes]
            for g in groups:
                q = g[0][1]
                at = (middle(q[None])[0] - boxes[:, :2]) / size
                misfit = np.abs(at[:, 0] - 0.5) + np.abs(at[:, 1] - up) + 0.6 * np.abs(np.log((q[3] - q[1]) / size[:, 1] / tall))
                misfit[(at[:, 0] < -0.02) | (at[:, 0] > 1.02)] = 9
                best = int(np.argmin(misfit))
                for k, row in g:
                    if k == best:
                        mine[k].append(row)
                        break
            for s, m in zip(bikes, mine):
                if key in s:
                    s[key] = np.array(m, np.float32).reshape(-1, s[key].shape[1])


def judged(sights):
    """The sightings of a bike that were near enough to judge the people on it."""
    return [s for s in sights if "heads" in s and s["box"][3] - s["box"][1] >= NEAR]


def bare(s):
    """How sure the model is that somebody on this bike has no helmet."""
    return float(s["heads"][:, 6].max(initial=0))


def count(s):
    """People on the bike: plain YOLO counts people, the helmet model counts heads. The larger number is used,
    because people who sit close together hide each other."""
    return max(int((s["people"][:, 4] >= PEOPLE_SURE).sum()), int((s["heads"][:, 4] >= PEOPLE_SURE).sum()))


def third(s):
    """How sure the two models are, on average, that there is a third person on the bike."""
    return float(np.mean([np.sort(s[k][:, 4])[-3] if len(s[k]) >= 3 else 0.0 for k in ("people", "heads")]))


def direction(sights, i, span=0.5):
    """Movement on the picture around one sighting, in pixels a second."""
    near = [(s["t"], *s["foot"]) for s in sights if abs(s["t"] - sights[i]["t"]) <= span]
    if len(near) < 4:
        return np.zeros(2)
    a = np.array(near)
    line = np.polyfit(a[:, 0], a[:, 1:], 1)
    off = np.abs(a[:, 1:] - a[:, :1] * line[0] - line[1]).max()
    steady = off < 0.35 * (sights[i]["box"][3] - sights[i]["box"][1])  # a box that jumps about is not a vehicle that moves
    return line[0] if steady else np.zeros(2)


def no_helmet(bike):
    v = vote([bare(s) >= BARE_SURE for s in bike])
    if not v:
        return None
    i, n, yes = v
    part = [s for s in bike[i - n + 1:i + 1] if bare(s) >= BARE_SURE]
    best = max(part, key=lambda s: bare(s) * (s["box"][3] - s["box"][1]))
    h = best["heads"][best["heads"][:, 4] >= 0.3]
    middle = np.stack([(h[:, 0] + h[:, 2]) / 2, (h[:, 1] + h[:, 3]) / 2], 1)
    way = direction(bike, next(k for k, s in enumerate(bike) if s is best))  # the rider sits in front
    order = list(np.argsort(-(middle @ way)))
    seat = order.index(int(np.argmax(h[:, 6])))
    return dict(t=bike[i]["t"], best=best, votes=(n, yes), confidence=how_often_right(HELMET_RIGHT, longest_look([bare(s) for s in bike])),
                details=dict(seat=("rider", "pillion1", "pillion2")[min(seat, 2)], helmet_state="no_helmet", riders_on_vehicle=max(len(h), count(best))))


def triple_riding(bike, n=15):
    """Half of the score is the rider model, which looks at the whole bike. The other half is the third person
    that plain YOLO and the helmet model count."""
    if len(bike) < WINDOW:
        return None
    score = (longest_look([s["three"] for s in bike], n) + longest_look([third(s) for s in bike], n)) / 2
    if score < THREE_SURE:
        return None
    sure = np.array([(s["three"] + third(s)) / 2 for s in bike])
    first = max(range(max(1, len(bike) - n + 1)), key=lambda i: sure[i:i + n].mean())
    part = bike[first:first + n]
    best = max(part, key=lambda s: (s["three"] + third(s)) * (s["box"][3] - s["box"][1]))
    return dict(t=part[-1]["t"], best=best, votes=(len(part), int((sure[first:first + n] >= THREE_SURE).sum())), confidence=how_often_right(TRIPLE_RIGHT, score),
                details=dict(riders=max(3, int(np.median([count(s) for s in part]))), min_frames=len(part)))


def phone_use(bike):
    v = vote([s["phone"] >= PHONE_SURE for s in bike], agree=0.5)
    if not v:
        return None
    i, n, yes = v
    part = [s for s in bike[i - n + 1:i + 1] if s["phone"] >= PHONE_SURE]
    return dict(t=bike[i]["t"], best=max(part, key=lambda s: s["phone"]), votes=(n, yes), confidence=np.mean([s["phone"] for s in part]),
                details=dict(experimental=True, cues=dict(phone_near_head_or_hand=True, pose_hand_at_ear=False, pose_head_tilt=False)))


def within(area, p):
    """Is the point inside the area (a list of corners)?"""
    a, b = np.float32(area), np.roll(np.float32(area), -1, 0)
    cross = ((a[:, 1] > p[1]) != (b[:, 1] > p[1])) & (p[0] < (b[:, 0] - a[:, 0]) * (p[1] - a[:, 1]) / (b[:, 1] - a[:, 1] + 1e-9) + a[:, 0])
    return bool(cross.sum() % 2)


class Flow:
    """Which way the traffic goes in each part of the picture, learned from the vehicles themselves. Nobody has to
    draw an arrow. A vehicle is always compared with the others, never with itself."""

    def __init__(self, size):
        self.step, self.votes, self.all = np.array(size, float) / CELLS, {}, {}

    def place(self, foot):
        x, y = np.clip(np.asarray(foot) / self.step, 0, np.subtract(CELLS, 1)).astype(int)
        return int(x), int(y)

    def learn(self, who, sights):
        """Every vehicle votes once in each part of the picture that it drives through. Its vote also counts close by,
        but less: somebody who rides against the traffic often keeps to the edge, where few others pass."""
        mine = {}
        for i, s in enumerate(sights):
            way = direction(sights, i)
            pace = np.linalg.norm(way)
            if pace > MOVES * (s["box"][3] - s["box"][1]):
                mine.setdefault(self.place(s["foot"]), []).append(way / pace)
        near = {}
        for (x, y), ways in mine.items():
            way = np.mean(ways, 0)
            same = np.linalg.norm(way)
            if same > 0.7:
                for a, b, less in AROUND:
                    near.setdefault((x + a, y + b), []).append((less, way / same))
        for at, some in near.items():
            vote = np.sum([k * w for k, w in some], 0) / sum(k for k, _ in some) * max(k for k, _ in some)
            self.votes.setdefault(at, {})[who] = (vote, max(k for k, _ in some))
            old = self.all.get(at, (0, 0))
            self.all[at] = (old[0] + vote, old[1] + max(k for k, _ in some))

    def forget(self, who):
        """Somebody who drives the wrong way does not teach the direction."""
        for at, votes in self.votes.items():
            if who in votes:
                way, weight = votes.pop(who)
                self.all[at] = (self.all[at][0] - way, self.all[at][1] - weight)

    def arrow(self, foot, without=None):
        """(direction here, how many vehicles showed it), or None where too few passed or they go both ways."""
        at = self.place(foot)
        votes = self.votes.get(at, {})
        way, weight = self.all.get(at, (0, 0))
        mine = votes.get(without, (0, 0))
        way, weight, n = way - mine[0], weight - mine[1], len(votes) - (without in votes)
        if weight < OTHERS:
            return None
        same = np.linalg.norm(way) / weight
        return (way / np.linalg.norm(way), n) if same >= SAME_WAY else None


def wrong_side(sights, flow, who=None):
    """Moves against the direction of all the others for a full second, and by more than its own height."""
    yes, angle, taught = [], [], []
    for i, s in enumerate(sights):
        known, way = flow.arrow(s["foot"], who), direction(sights, i)
        pace, tall = np.linalg.norm(way), s["box"][3] - s["box"][1]
        if known is None or pace < MOVES * tall:
            yes.append(False), angle.append(0), taught.append(0)
            continue
        cos = float(way @ known[0]) / pace
        back = max((float((q["foot"] - s["foot"]) @ known[0]) for q in sights[max(i - 25, 0):i]), default=0)
        yes.append(cos < -0.7 and back > tall), taught.append(known[1])
        angle.append(np.degrees(np.arccos(np.clip(cos, -1, 1))))
    v = vote(yes)
    if not v:
        return None
    i, n, agreed = v
    first = max(sights[max(i - 25, 0):i], key=lambda q: np.linalg.norm(q["foot"] - sights[i]["foot"]))
    # a person on a two-wheeler is about 1.7 m from the road to the top of the head: that gives the distance
    metres = np.linalg.norm(sights[i]["foot"] - first["foot"]) * 1.7 / np.mean([s["box"][3] - s["box"][1] for s in sights])
    part = [k for k in range(i - n + 1, i + 1) if yes[k]]
    best = max((s for s, y in zip(sights, yes) if y), key=lambda s: s["box"][3] - s["box"][1])
    return dict(t=sights[i]["t"], best=best, votes=(n, agreed), confidence=agreed / n,
                details=dict(distance_m=round(float(metres), 1), zone_id="learned", learned_from=int(np.median([taught[k] for k in part])),
                             heading_error_deg=round(float(np.median([angle[k] for k in part])))))


def wrong_way(users, size):
    """Learns the direction from everybody, finds who goes against it, and looks again without them, until nobody new
    is found. Returns (what was learned, {who: event})."""
    flow, found = Flow(size), {}
    for who, sights in users.items():
        flow.learn(who, sights)
    while True:
        new = {who: e for who, s in users.items() if who not in found and (e := wrong_side(s, flow, who))}
        if not new:
            return flow, found
        for who in new:
            flow.forget(who)
        found |= new


def speeds(sights, ground, span=0.6):
    """Speed in km/h for each sighting, or None. Lane lines give the size of the road on the picture."""
    h = np.float32(ground["h"])
    use = [s for s in sights if not s["hidden"][3] and within(ground["area"], s["foot"])]
    if len(use) < 5:
        return {}
    t, p = np.array([s["t"] for s in use]), move(h, [s["foot"] for s in use])
    out = {}
    for i, s in enumerate(use):
        near = np.abs(t - t[i]) <= span
        if near.sum() >= 6 and np.ptp(t[near]) >= span:
            out[round(s["t"], 3)] = float(np.linalg.norm(np.polyfit(t[near], p[near], 1)[0]) * 3.6)
    return out


def overspeed(sights, kmh, limit):
    got = [s for s in sights if round(s["t"], 3) in kmh]
    v = vote([kmh[round(s["t"], 3)] > limit + SPEED_MARGIN for s in got])
    if not v:
        return None
    i, n, yes = v
    part = got[i - n + 1:i + 1]
    speed = round(float(np.median([kmh[round(s["t"], 3)] for s in part])))
    return dict(t=got[i]["t"], best=max(part, key=lambda s: s["box"][3] - s["box"][1]), votes=(n, yes), confidence=yes / n,
                speed=speed, details=dict(speed_kmh=speed, limit_kmh=limit, led_message=f"YOUR SPEED {speed}, SLOW DOWN"))
