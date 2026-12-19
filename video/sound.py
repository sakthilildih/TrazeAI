"""Music and effects for the film, made from scratch with numpy. Writes assets/bed.wav."""
import json
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt
S = json.load(open('timing.json'))
def knots(n, start, lines, end, extra=()):
    s = S[n]; return sorted([(s['from'], start), *zip([l[0] for l in s['lines']], lines), *[(s['lines'][l][0] + a, o) for l, a, o in extra], (s['to'], end)])
# the same moments as in src/film.ts: the old scenes' own clocks against the film's time
WARPS = [knots('deaths', 0, [.15, 6.05], 8.1), knots('cost', 8.1, [8.3, 11.45, 14.6, 16.3, 18.05], 20.35), knots('proof', 28.6, [28.75, 30.6, 39.5], 42.5, [(2, -.551, 34.65), (2, -.55, 38.95)]),
         knots('name', 42.45, [42.6, 44.85, 49.9], 51.2, [(1, 1.0, 45.9)]), knots('board', 51.2, [51.35, 53.45, 54.65, 56.1, 57.3, 58.6], 61.85), knots('home', 66.1, [66.7, 67.85], 69.6)]
def real(t):
    for w in WARPS:
        if w[0][1] <= t < w[-1][1]:
            for (a, x), (b, y) in zip(w, w[1:]):
                if x <= t < y: return None if (x, y) == (34.65, 38.95) else a + (t - x) / (y - x) * (b - a)
EVEN = False  # True: times are already video times, so the beat stays steady
R = 48000; N = int(S['home']['to'] * R); L = np.zeros((N, 2)); rng = np.random.default_rng(7)
def put(x, t, g=1.0, pan=0.0):
    t = t if EVEN else real(t)
    if t is None: return
    i = int(t * R)
    if i < 0: x = x[-i:]; i = 0
    x = x[: N - i]; L[i:i+len(x), 0] += x * g * (1 - max(0, pan)); L[i:i+len(x), 1] += x * g * (1 + min(0, pan))
def T(d): return np.arange(int(d * R)) / R
def filt(x, f, kind): return sosfilt(butter(2, f, kind, fs=R, output='sos'), x)
def pad(notes, t, d, g, a=1.2, rel=1.5, bright=900):
    x = T(d + rel); env = np.minimum(1, x / a) * np.clip((d + rel - x) / rel, 0, 1)
    for ch, det in ((-0.6, 0.997), (0.6, 1.003)):
        s = sum(sum(np.sin(2*np.pi*f*det*h*x + h + k) / h**1.6 for h in range(1, 6)) for k, f in enumerate(notes))
        put(filt(s, bright, 'low') * env * (1 + .12*np.sin(2*np.pi*.17*x)), t, g, ch)
def whoosh(t, d=0.7, g=.16, up=True):
    d *= 1.35; x = T(d); n = rng.normal(size=len(x)); e = np.sin(np.pi * np.linspace(0, 1, len(x)) ** (1.8 if up else .6)) ** 2
    put(filt(n, [300, 3200], 'band') * e, t, g, -.3); put(filt(rng.normal(size=len(x)), [200, 2200], 'band') * e, t, g, .3)
def boom(t, g=.5, f=52): x = T(1.4); put(np.sin(2*np.pi*(f*x + 18*(1-np.exp(-x*18)))) * np.exp(-x*3.4), t, g)
def tick(t, f=1900, g=.06): x = T(.07); put(np.sin(2*np.pi*f*x) * np.exp(-x*70), t, g, rng.uniform(-.4, .4))
def bell(t, f, g=.1, d=1.8): x = T(d); put((np.sin(2*np.pi*f*x) + .35*np.sin(2*np.pi*2.01*f*x) + .12*np.sin(2*np.pi*3.02*f*x)) * np.exp(-x*3) * np.minimum(1, x*300), t, g)
def heart(t, g=.5):
    for o, k in ((0, 1), (.2, .7)):
        x = T(.28); put(np.sin(2*np.pi*(46*x + 1.6*(1-np.exp(-x*40)))) * np.exp(-x*15), t + o, g * k)
A, C, D, E, F, G, B = 110., 130.81, 146.83, 164.81, 174.61, 196., 123.47
EVEN = True
at = lambda n: S[n]['from']
AM, FM, DM, EM = [A/2, A, E], [F/2, A, C*2], [D/2, A, F], [E/2, B, G]
CC, FF, AA, GG = [C/2, G, C*2, E*2], [F/2, C*2, F*2, A*2], [A/2, E, A*2, C*2], [G/2, D*2, G*2]
def chords(a, b, every, seq, g, bright):
    n = max(1, round((b - a) / every)); d = (b - a) / n
    for i in range(n): pad(seq[i % len(seq)], a + i * d, d, g, .5, 1.3, bright)
# low and uneasy, proud for the news, steady for the checks, quiet for the story, warm at the end
chords(0, at('proof'), 5, [AM, FM, DM, EM], .03, 900); chords(at('proof'), at('name'), 3.2, [CC, GG, FF], .028, 1600)
chords(at('name'), at('papers'), 4, [CC, AA, FF, GG], .026, 1600)
p = at('papers'); w = S['papers']['lines'][7][0] - .2
chords(p, w, 4.6, [AM, DM, FM, EM], .032, 620); chords(w, S['papers']['to'], 4, [CC], .03, 1700)
chords(at('board'), at('home'), 4.9, [FF, AA], .026, 1200); chords(at('home'), N / R - 1, 2, [FF, CC], .032, 1900)
for i, t in enumerate(np.arange(at('idea'), p - .3, .25)): bell(t, [C, G, C*2, E*2, G*2, E*2, C*2, G][i % 8] * 2, .014, .7)
for t in np.arange(at('idea'), p - .3, .5): boom(t, .1, 60)
for n in ('idea', 'helmet', 'three', 'phone', 'wrong', 'speed', 'plate', 'crash'): whoosh(at(n) - .25, .6, .09)
q = [l[0] for l in S['real']['lines']]; boom(q[0], .5, 55); boom(q[1], .4, 60); whoosh(q[2] - .4, .6, .1)
for t, n in ((q[2], C*4), (q[2] + 1.15, E*4)): tick(t + .05, 700, .13); bell(t + .12, n, .08, 1.2)
boom(q[3], .45, 60); bell(q[3] + .3, G*4, .07)
a, z = S['parts']['lines'][0][0], S['parts']['lines'][1][0]
for i, o in enumerate((37.2, 38.25, 39.5, 40.4)): t = a + (o - 37.2) / 3.95 * (z - a); whoosh(t - .25, .5, .09); bell(t + .15, [C, D, E, G][i]*4, .055, 1.2)
boom(z, .4, 60); bell(z + .1, C*8, .05)
f = at('idea')
for i, t in enumerate((S['idea']['lines'][0][0], S['idea']['lines'][0][0] + 1.9, S['idea']['lines'][1][0], S['idea']['lines'][1][0] + 1.2, S['idea']['lines'][1][0] + 2, S['idea']['lines'][2][0])): tick(t + .1, 900 + 90 * i, .08)
for n, hit in (('helmet', 1.75), ('three', 1.25), ('phone', 1.25), ('speed', 1.1), ('plate', 1.0)): tick(at(n) + hit - .3, 700, .14); bell(at(n) + hit, E*4, .06, 1.2); bell(at(n) + hit + .09, G*4, .05, 1.2)
tick(S['helmet']['lines'][2][0] + .75, 700, .14); bell(S['helmet']['lines'][2][0] + .85, C*4, .07)
c = S['crash']['lines'][2][0]; boom(c + .9, .5, 50); bell(c + 1.0, 311, .1, .6); bell(c + 1.2, 311, .1, .7)
for i in range(4): bell(c + 2.4 + i * .32, (440, 554)[i % 2], .06, .5)
L7 = [l[0] for l in S['papers']['lines']]
for t in (p + .5, L7[1] + .2, L7[3] + .2, L7[3] + 1.6): heart(t, .42)
whoosh(L7[1] - .1, .7, .1); boom(L7[2] + .6, .5, 55); whoosh(L7[4] - .3, .6, .1)
for i in range(22): tick(L7[4] + .1 + i * .04, 800, .03)
whoosh(L7[5] - .3, .7, .1); boom(L7[5] + 1.45, .5, 55); boom(L7[6], .42, 46); whoosh(w - .2, .6, .12); bell(w + .4, C*4, .08); bell(w + .5, G*4, .06)
EVEN = False
for t in (.25, 1.17): heart(t, .4)
whoosh(.9, 2.4, .12); whoosh(3.2, 1.7, .12, False); boom(5.0, .4); boom(6.2, .5); whoosh(7.4, 2.3, .15)
boom(9.95, .35, 70); tick(9.95, 900, .08); boom(10.3, .4, 60); whoosh(11.2, .5, .1); whoosh(11.7, .5, .07); tick(12.2, 1500, .07); whoosh(12.6, .5, .08)
bell(12.8, 233, .09, .7); bell(13.0, 220, .08, .9)
for t in (14.97, 15.27): boom(t, .28, 70); tick(t, 900, .07)
whoosh(16.0, 1.2, .12)
for t in (16.5, 16.57, 16.64, 16.85, 16.92, 16.99, 17.2, 17.27, 17.34): tick(t, 900, .06)
whoosh(17.4, .5, .1); tick(17.85, 1500, .07); whoosh(18.0, .7, .09)
for t in np.arange(17.75, 18.7, .05): tick(t, 2300, .025)
boom(18.7, .5); tick(18.75, 1600, .08)
boom(28.65, .5); boom(30.6, .5, 58); whoosh(30.4, .5, .09)
for i in range(8): whoosh(32.75 + i*.17, .5, .12); tick(33.3 + i*.17, 420, .1); boom(33.3 + i*.17, .13, 90)
bell(34.2, G*4, .07); whoosh(34.75, .5, .13); boom(35.15, .3, 80)
for t in np.arange(35.2, 35.8, .1): tick(t, 700, .04)
whoosh(36.9, .6, .12); boom(37.4, .3, 80)
for t in np.linspace(37.5, 38.3, 10): tick(t, 1500, .05)
bell(38.4, C*8, .06); whoosh(38.95, .9, .16); boom(39.5, .5, 60); bell(39.95, F*4, .08); bell(40.05, A*8, .06); whoosh(42.0, .6, .1)
boom(42.75, .35, 46); whoosh(44.4, .6, .12); boom(44.9, .55, 65); bell(44.9, C*4, .09); bell(44.95, G*4, .06); whoosh(46.0, .6, .1); bell(46.6, E*4, .06)
for i in range(3): tick(48.4 + i*.28, 1000 + 150*i, .07)
for i in range(9): tick(50.2 + i*.05, 1100 + 110*i, .05)
for i, t in enumerate((51.75, 52.75, 53.9, 54.75)): whoosh(t - .25, .5, .09); bell(t + .25, [C, D, E, G][i]*4, .055, 1.2)
bell(55.6, C*8, .05); whoosh(55.85, .5, .1)
for t, f in ((56.1, 1200), (56.2, 1400), (56.3, 1600)): tick(t, f, .06)
bell(57.1, 311, .09, .5); bell(57.3, 311, .12, .7); whoosh(58.1, .6, .1); tick(59.35, 1000, .12); bell(59.45, C*4, .08); bell(59.52, E*4, .06); whoosh(60.1, 1.5, .13)
# evening street: soft air and a passing engine
x = T(9.6); air = filt(rng.normal(size=len(x)), 420, 'low') * np.minimum(1, x/1.2) * np.clip((9.6-x)/1.5, 0, 1); put(air, 51.2, .11)
x = T(6.4); sp = np.clip(1 - x/6.4, 0, 1)**.8; ph = 2*np.pi*np.cumsum(52 + 46*sp)/R; eng = filt(np.sign(np.sin(ph))*.5 + np.sin(ph*.5), 420, 'low') * (.35 + sp*.65) * np.minimum(1, x/.6); put(eng, 51.4, .035)
bell(56.15, 392, .1, .9); bell(56.3, 392, .08, .9)
for t in (55.0, 56.0, 57.0, 58.0, 58.95): heart(t, .42)
x = T(.12); put(filt(rng.normal(size=len(x)), [500, 2600], 'band') * np.exp(-x*45), 60.28, .5); tick(60.33, 700, .18)
for i, f in enumerate((C, E, G, C*2)): bell(60.5 + i*.1, f*4, .085, 2)
whoosh(61.4, .7, .08); whoosh(62.8, 1.6, .12, False); boom(64.3, .42); whoosh(66.0, .9, .12); bell(66.85, C*4, .08); bell(67.0, G*4, .07); bell(68.6, E*4, .06, 1.6)
# a little room, then gentle limiting
wet = np.zeros_like(L)
for d, g in ((.061, .24), (.097, .2), (.151, .15), (.223, .11), (.331, .07)):
    k = int(d*R); wet[k:] += L[:-k][:, ::-1] * g
L = L + wet; L = np.tanh(L * 1.15); L *= .8 / np.abs(L).max()
fade = int(.5*R); L[-fade:] *= np.linspace(1, 0, fade)[:, None]
wavfile.write('assets/bed.wav', R, (L * 32767).astype(np.int16))
