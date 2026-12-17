"""Music and effects for the film, made from scratch with numpy. Writes assets/bed.wav."""
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt
R = 48000; N = int(69.6 * R); L = np.zeros((N, 2)); rng = np.random.default_rng(7)
def put(x, t, g=1.0, pan=0.0):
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
    x = T(d); n = rng.normal(size=len(x)); e = np.sin(np.pi * np.linspace(0, 1, len(x)) ** (1.8 if up else .6)) ** 2
    put(filt(n, [300, 3200], 'band') * e, t, g, -.3); put(filt(rng.normal(size=len(x)), [200, 2200], 'band') * e, t, g, .3)
def boom(t, g=.5, f=52): x = T(1.4); put(np.sin(2*np.pi*(f*x + 18*(1-np.exp(-x*18)))) * np.exp(-x*3.4), t, g)
def tick(t, f=1900, g=.06): x = T(.07); put(np.sin(2*np.pi*f*x) * np.exp(-x*70), t, g, rng.uniform(-.4, .4))
def bell(t, f, g=.1, d=1.8): x = T(d); put((np.sin(2*np.pi*f*x) + .35*np.sin(2*np.pi*2.01*f*x) + .12*np.sin(2*np.pi*3.02*f*x)) * np.exp(-x*3) * np.minimum(1, x*300), t, g)
def heart(t, g=.5):
    for o, k in ((0, 1), (.2, .7)):
        x = T(.28); put(np.sin(2*np.pi*(46*x + 1.6*(1-np.exp(-x*40)))) * np.exp(-x*15), t + o, g * k)
A, C, D, E, F, G, B = 110., 130.81, 146.83, 164.81, 174.61, 196., 123.47
# part one: low and uneasy, then open at the name
pad([A/2, A, E], 0, 8, .03, 1.5); pad([F/2, A, C*2], 8, 7.4, .026); pad([D/2, A, F], 15.4, 5.6, .03); pad([F/2, C, A*2], 21, 5.6, .028); pad([E/2, B, G], 26.6, 6.4, .034)
pad([C/2, G, C*2, E*2], 34.9, 8.6, .03, .5, 1.5, 1800); pad([A/2, E, A*2, C*2], 43.5, 4, .028, .6, 1.5, 1500); pad([F/2, C*2, F*2, A*2], 47.4, 3.8, .028, .6, .5, 1500)
for i, t in enumerate(np.arange(35.5, 50.8, .25)): bell(t, [C, G, C*2, E*2, G*2, E*2, C*2, G][i % 8] * 2 * (.841 if 43.5 <= t < 47.4 else 1), .016, .7)
# part two: warm and still
pad([F/2, C, F, A*2], 51.3, 4.7, .026, 1.2, 1.5, 1100); pad([D/2, A, D*2, F*2], 56, 3, .026, .8, 1.2, 1000); pad([C/2, G, C*2, E*2, G*2], 59, 3.2, .03, .8, 1.5, 1700)
pad([A/2, E, A*2, C*2], 61.8, 4.6, .027, .6, 1.2, 1300); pad([F/2, C*2, F*2, A*2], 66.2, 1.2, .03, .5, 1, 1600); pad([C/2, G, C*2, E*2, G*2], 67.4, 1.2, .034, .4, 1, 2000)
for t in (.25, .62+.55): heart(t, .4)
whoosh(.9, 2.4, .12); whoosh(3.2, 1.7, .12, False); boom(5.0, .4); boom(6.2, .5); whoosh(7.4, .8, .14)
for t in (8.2, 9.9, 12.5, 15.2): whoosh(t, .6, .1)
for t in np.arange(13.05, 13.8, .13): tick(t, 700, .04)
whoosh(15.5, 1.2, .08); whoosh(17.3, 1.4, .13)
for t in np.linspace(18.2, 20.5, 29): tick(t, 1500 + 500*(t-18), .035)
whoosh(20.9, 1.1, .14)
for t in (22.0, 22.3, 22.6): boom(t + .22, .28, 70); tick(t + .22, 900, .07)
for t in (23.15, 23.22, 23.29, 23.45, 23.52, 23.59, 23.75, 23.82, 23.89): tick(t + .2, 900, .06)
whoosh(23.2, .5, .08)
for t in np.arange(25.0, 25.9, .05): tick(t, 2300, .03)
boom(25.95, .42); whoosh(26.6, 1.3, .14)
for t in np.linspace(26.95, 28.5, 30): tick(t, 1300, .035)
boom(28.5, .4); whoosh(29.0, .8, .09); boom(29.9, .45, 46); tick(30.5, 800, .06); whoosh(31.2, .5, .07)
for k in range(14): tick(33.8 + k*.1, 2600, .012)
boom(35.1, .5, 65); bell(35.1, C*4, .09); bell(35.1, G*4, .06); whoosh(34.6, .6, .12); whoosh(35.6, .6, .08)
for i in range(9): tick(35.95 + i*.045, 1100 + 110*i, .05)
for i, t in enumerate((37.2, 38.95, 40.7, 41.72)): whoosh(t - .25, .5, .1); bell(t + .25, [C, D, E, G][i]*4, .06, 1.2)
whoosh(42.3, .8, .1); bell(43.05, C*8, .05); whoosh(43.3, .6, .1)
for t, f in ((43.75, 1200), (43.95, 1400), (44.1, 1600)): tick(t, f, .06)
for t in (45.4, 45.5): tick(t, 2200, .05)
bell(45.75, 311, .09, .5); bell(45.97, 311, .12, .7); whoosh(46.7, .6, .1); tick(48.45, 1000, .12); bell(48.55, C*4, .08); bell(48.62, E*4, .06); whoosh(49.3, 1.5, .13)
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
