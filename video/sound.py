"""Music and effects for the film, made from scratch with numpy. Writes assets/bed.wav."""
import json
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt
SLOW = json.load(open('timing.json'))
def real(t):
    k = [(x, min(1, max(0, (t - a) / (b - a)))) for a, b, x in SLOW]
    return t + sum(x * q * q * (3 - 2 * q) for x, q in k)
EVEN = False  # True: times are already video times, so the beat stays steady
R = 48000; PART = 62.0; OFF = 0.0; N = int(real(PART + 18.4) * R); L = np.zeros((N, 2)); rng = np.random.default_rng(7)
def put(x, t, g=1.0, pan=0.0):
    i = int((t if EVEN else real(t + OFF)) * R)
    if i < 0: x = x[-i:]; i = 0
    x = x[: N - i]; L[i:i+len(x), 0] += x * g * (1 - max(0, pan)); L[i:i+len(x), 1] += x * g * (1 + min(0, pan))
def T(d): return np.arange(int(d * R)) / R
def filt(x, f, kind): return sosfilt(butter(2, f, kind, fs=R, output='sos'), x)
def pad(notes, t, d, g, a=1.2, rel=1.5, bright=900):
    d = real(t + OFF + d) - real(t + OFF); x = T(d + rel); env = np.minimum(1, x / a) * np.clip((d + rel - x) / rel, 0, 1)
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
# part one: low and uneasy, open for the idea, proud for the news, bright at the name
pad([A/2, A, E], 0, 8, .03, 1.5); pad([F/2, A, C*2], 8, 6, .027); pad([D/2, A, F], 14.3, 6, .031); pad([E/2, B, G], 20.4, 4, .034)
pad([F/2, C, A*2], 24.8, 3.7, .028, .6, 1.2, 1400); pad([C/2, G, C*2, E*2], 28.6, 4.3, .028, .6, 1.2, 1500); pad([G/2, D*2, G*2], 32.9, 4, .028, .5, 1.2, 1700); pad([A/2, E, A*2, C*2], 37, 2.4, .028, .5, 1, 1700); pad([F/2, C*2, F*2, A*2], 39.4, 2.9, .032, .5, .8, 1700)
pad([A/2, E], 42.5, 2, .026, .4, .6); pad([C/2, G, C*2, E*2], 44.7, 7, .032, .4, 1.5, 1900); pad([A/2, E, A*2, C*2], 51.8, 4.3, .028, .6, 1.5, 1500); pad([F/2, C*2, F*2, A*2], 56.1, 5.4, .028, .6, .5, 1500)
EVEN = True
for t in np.arange(real(29), real(42), .5): boom(t, .13, 60)
for i, t in enumerate(np.arange(real(45.25), real(61.6), .25)): bell(t, [C, G, C*2, E*2, G*2, E*2, C*2, G][i % 8] * 2 * (.841 if real(51.8) <= t < real(56.1) else 1), .016, .7)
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
boom(18.7, .5); tick(18.75, 1600, .08); whoosh(20.3, 1.0, .13)
for t in np.linspace(20.6, 21.9, 30): tick(t, 1300, .035)
boom(21.95, .4); whoosh(22.3, .6, .09); boom(22.8, .4, 46); whoosh(22.9, .5, .07)
whoosh(24.7, 1.3, .17); boom(26.05, .42, 60); bell(26.8, 311, .09, .5); bell(26.98, 311, .11, .7); whoosh(27.9, .8, .14)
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
# part two keeps its own clock
OFF = PART - 51.2
pad([F/2, C, F, A*2], 51.3, 4.7, .026, 1.2, 1.5, 1100); pad([D/2, A, D*2, F*2], 56, 3, .026, .8, 1.2, 1000); pad([C/2, G, C*2, E*2, G*2], 59, 3.2, .03, .8, 1.5, 1700)
pad([A/2, E, A*2, C*2], 61.8, 4.6, .027, .6, 1.2, 1300); pad([F/2, C*2, F*2, A*2], 66.2, 1.2, .03, .5, 1, 1600); pad([C/2, G, C*2, E*2, G*2], 67.4, 1.2, .034, .4, 1, 2000)
# evening street: soft air and a passing engine
x = T(10.4); air = filt(rng.normal(size=len(x)), 420, 'low') * np.minimum(1, x/1.2) * np.clip((10.4-x)/1.5, 0, 1); put(air, 51.2, .11)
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
