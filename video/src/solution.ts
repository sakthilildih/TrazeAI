/** The solution part: nine checks, one after another. Left: a recording of the real website. Right: how it was built. */
import timing from '../timing.json'
import marks from '../assets/rec/marks.json'
import { clamp, lerp, smooth, span } from './scene3d/math.ts'
import { H, INK, W, at0, back, col, font, g, img, io, logo, out, panel, rise, sign, text, warp, word } from './film.ts'

const PALE = '#f3f5f8', LINE = '#dce0e6', SOFT = '#4a515e', WHITE = '#ffffff', NIGHT = '#14171c', ALARM = '#ff4d57', LILA = '#6a3fb5'
type Id = keyof typeof timing

/* ---------------------------------------------------------- recordings */
const FPS = 30, cache = new Map<string, HTMLImageElement>()
/** Pictures that are needed and not loaded yet. */
export const want = new Set<string>()
export async function recordings() {
  await Promise.all([...want].map(async (k) => { const i = new Image(); i.src = `.tmp/rec/${k}.jpg`; await i.decode(); cache.set(k, i) }))
  while (cache.size > 14) cache.delete(cache.keys().next().value!)
}
function picture(name: keyof typeof marks, t: number) {
  const n = Math.min(Math.floor(marks[name].length * FPS) - 2, Math.max(1, Math.round(t * FPS) + 1)), k = `${name}/${String(n).padStart(4, '0')}`, i = cache.get(k)
  if (!i) want.add(k); return i
}
type View = [x: number, y: number, zoom: number]
const FULL: View = [640, 400, 1]
/** The browser window. `v` says which part of the page to look at, in page pixels. */
function browser(name: keyof typeof marks, t: number, v: View, url: string, x = 40, y = 124, w = 1180, a = 1) {
  const h = (w * 800) / 1280, bar = 42
  g.save(); g.globalAlpha = a; g.shadowColor = 'rgba(20,24,32,.28)'; g.shadowBlur = 34; g.shadowOffsetY = 10; panel(x, y, w, h + bar, 14, INK); g.shadowColor = 'transparent'
  ;['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(x + 24 + i * 22, y + bar / 2, 6.5, 0, 7); g.fill() })
  panel(x + 100, y + 8, 440, bar - 16, 13, '#3a4049'); g.restore()
  text('localhost:5173' + url, x + 118, y + 28, { s: 18, w: 560, c: '#e6e9ee', a })
  const blink = 0.55 + 0.45 * Math.cos(t * 5); g.fillStyle = col('#ff4040', a * blink); g.beginPath(); g.arc(x + w - 232, y + bar / 2, 6.5, 0, 7); g.fill(); text('Real screen recording', x + w - 18, y + 28, { s: 18, w: 660, al: 'right', c: WHITE, a })
  const i = picture(name, t); g.save(); g.globalAlpha = a; g.beginPath(); g.roundRect(x + 3, y + bar, w - 6, h - 3, [0, 0, 11, 11]); g.clip(); g.fillStyle = PALE; g.fillRect(x, y + bar, w, h)
  if (i) { const sw = 1280 / v[2], sh = 800 / v[2], sx = clamp(v[0] - sw / 2, 0, 1280 - sw) , sy = clamp(v[1] - sh / 2, 0, 800 - sh), k = i.naturalWidth / 1280; g.imageSmoothingQuality = 'high'; g.drawImage(i, sx * k, sy * k, sw * k, sh * k, x, y + bar, w, h) }
  g.restore()
}
const look = (a: View, b: View, k: number): View => { const q = io(k); return [lerp(a[0], b[0], q), lerp(a[1], b[1], q), lerp(a[2], b[2], q)] }

/* ------------------------------------------------------------- top bar */
const NAV: [sign: string, name: string, id: Id, w: number][] = [['helmet', 'Helmet', 'helmet', 0], ['triple', 'Three on a bike', 'three', 0], ['phone', 'Phone', 'phone', 0], ['wrong-side', 'Wrong side', 'wrong', 0], ['speed', 'Speed', 'speed', 0], ['plate', 'Plate', 'plate', 0], ['crash', 'Crash', 'crash', 0], ['documents', 'Insurance, FC', 'papers', 0], ['board', 'LED board', 'board', 0]]
/** Always on top while the solution runs. The check on screen is lit, and a line shows how far it is. */
export function navBar(r: number) {
  const from = at0('parts').to - 0.45, to = at0('board').to; if (r < from || r > to) return
  const k = out(span(r, from, from + 0.6)) * (1 - io(span(r, to - 0.55, to - 0.1))), y = -104 * (1 - k)
  panel(0, y, W, 100, 0, WHITE); g.fillStyle = LINE; g.fillRect(0, y + 100, W, 2)
  logo(36, y + 25, 50, 1); word(100, y + 62, 33, 9, INK)
  font(23, 660); if (!NAV[0][3]) NAV.forEach((n) => (n[3] = 64 + g.measureText(n[1]).width))
  let x = W - 28 - NAV.reduce((a, n) => a + n[3] + 5, 0)
  // the dark pill slides from one check to the next
  const now = NAV.findIndex((n) => r >= at0(n[2]).from && r < at0(n[2]).to), xs = NAV.map((n) => { const q = x; x += n[3] + 5; return q })
  if (now >= 0) {
    const s = at0(NAV[now][2]), q = io(span(r, s.from, s.from + 0.4)), p = Math.max(0, now - 1), pillX = lerp(xs[p], xs[now], now ? q : 1), pillW = lerp(NAV[p][3], NAV[now][3], now ? q : 1)
    panel(pillX, y + 18, pillW, 64, 12, col(INK, now ? 1 : q)); panel(pillX, y + 92, pillW * span(r, s.from, s.to), 8, 4, INK)
  }
  NAV.forEach(([n, name, id, w], i) => { const s = at0(id), on = now === i ? smooth(span(r, s.from + (i ? 0.15 : 0), s.from + 0.35)) : now === i + 1 ? 1 - smooth(span(r, at0(NAV[i + 1][2]).from, at0(NAV[i + 1][2]).from + 0.15)) : 0, c = on > 0.5 ? WHITE : SOFT
    sign(n, xs[i] + 29, y + 50, n === 'plate' ? 40 : 38); text(name, xs[i] + 54, y + 58, { s: 22.5, w: 660, c, a: 1 }); void w })
}

/* ------------------------------------------------------------ the frame */
type Card = [label: string, main: string, sub?: string, big?: number, tone?: string]
function ground() { g.fillStyle = PALE; g.fillRect(0, 0, W, H) }
/** Four steps on the right. `big` is a score that counts up. */
function cards(list: Card[], r: number, times: number[]) {
  const x = 1250, w = 630, top = 124, all = 779, gap = 13, weight = list.map((c) => (c[3] ? 1.55 : 1)), u = (all - gap * (list.length - 1)) / weight.reduce((a, b) => a + b, 0)
  let y = top
  list.forEach(([label, main, sub, big, tone], i) => {
    const h = u * weight[i], k = out(span(r, times[i], times[i] + 0.45)), X = x + (1 - k) * 70, m = y + h / 2; y += h + gap; if (k <= 0) return
    g.save(); g.globalAlpha = k; panel(X, m - h / 2, w, h, 16, WHITE, LINE); g.fillStyle = INK; g.beginPath(); g.arc(X + 52, m, 28, 0, 7); g.fill(); g.restore()
    text(String(i + 1), X + 52, m + 10, { s: 29, w: 800, al: 'center', a: k })
    const t = X + 102
    if (big) {
      const n = Math.round(big * out(span(r, times[i] + 0.1, times[i] + 0.85))); text(label, t, m - 66, { s: 23, w: 660, c: '#626a78', a: k })
      const ww = text(main.replace('#', String(n)), t - 3, m + 36, { s: 116, w: 840, st: 88, c: INK, a: k }); void ww; if (sub) text(sub, t, m + 78, { s: 24, w: 560, c: SOFT, a: k })
    } else { const b = sub ? 0 : 12; text(label, t, m - 30 + b, { s: 22, w: 660, c: '#626a78', a: k }); text(main, t, m + 8 + b, { s: 32, w: 740, c: INK, a: k }); if (sub) text(sub, t, m + 42, { s: 23, w: tone ? 680 : 540, c: tone ?? SOFT, a: k }) }
  })
}
/** The dark strip below: why it matters, with its source and a cutting. */
function strip(r: number, t0: number, num: string, line: string, src: string, news?: [head: string, paper: string]) {
  const k = out(span(r, t0, t0 + 0.5)), y = 922 + (1 - k) * 170; if (k <= 0) return
  panel(40, y, 1840, 134, 16, INK); font(98, 840, 80); const nw = g.measureText(num).width; text(num, 74, y + 101, { s: 98, w: 840, st: 80, a: k })
  text(line, 74 + nw + 34, y + 62, { s: 38, w: 720, a: k }); text(src, 74 + nw + 34, y + 102, { s: 23, w: 520, c: '#c9cfd9', a: k })
  if (news) { const q = back(span(r, t0 + 0.25, t0 + 0.75)); if (q > 0) { g.save(); g.globalAlpha = clamp(q); g.translate(1610, y + 67 + (1 - q) * 120); g.rotate(-0.018); panel(-230, -56, 460, 112, 4, '#fbfaf6'); g.fillStyle = INK; g.textAlign = 'left'; let fs = 27; do g.font = `800 ${fs}px Georgia`; while (g.measureText(news[0]).width > 418 && fs-- > 16); g.fillText(news[0], -208, -8); g.fillStyle = '#626a78'; g.font = '600 20px Georgia'; g.fillText(news[1], -208, 28); g.restore() } }
}
const ready = (id: Id) => { const s = at0(id), l = s.lines; return { s, l, f: s.from, L: (i: number) => l[i][0] } }
const MIN = 'Ministry of Road Transport, Road Accidents in India 2025'

/* ------------------------------------------------------------- the idea */
const STEPS: [string, string][] = [['Live camera', 'frame-1'], ['10 pictures a second', 'frame-3'], ['Finds every vehicle', 'found'], ['Follows it', 'follow'], ['Zooms in', 'cut'], ['My models look closer', 'heads']]
const MODELS: [string, number][] = [['Helmet', 1880], ['Rider count', 17227], ['Phone', 18765], ['Number plate', 7550], ['Crash', 4804]]
export function idea(r: number) {
  const { f, L } = ready('idea'); ground()
  const on = [L(0), L(0) + 1.9, L(1), L(1) + 1.2, L(1) + 2.0, L(2)], w = 284, gap = 27
  STEPS.forEach(([name, p], i) => {
    const k = back(span(r, on[i], on[i] + 0.5)), x = 40 + i * (w + gap), y = 132 + (1 - k) * 50, h = 178; if (k <= 0) return
    g.save(); g.globalAlpha = clamp(k); panel(x - 3, y - 3, w + 6, h + 6, 14, INK); g.beginPath(); g.roundRect(x, y, w, h, 12); g.clip(); g.drawImage(img['flow-' + p], x, y, w, (w * 450) / 720); g.restore()
    text(`${i + 1}. ${name}`, x, y + h + 40, { s: 26, w: 740, c: INK, a: k })
    const q = out(span(r, on[i] - 0.1, on[i] + 0.2)); if (i) { g.strokeStyle = col(INK, q); g.lineWidth = 5; const X = x - gap + 4, Y = 221; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + 17 * q, Y); g.moveTo(X + 9, Y - 8); g.lineTo(X + 17, Y); g.lineTo(X + 9, Y + 8); g.stroke() }
  })
  const k = out(span(r, f + 0.5, f + 1.1)), m = out(span(r, L(2) - 0.15, L(2) + 0.35))
  if (k > 0) { const z = look(FULL, [760, 330, 1.35], span(r, L(1) - 0.3, L(1) + 0.8)); browser('live', 0.2 + (r - f) * 0.65, z, '/app/live', lerp(425, 40, m), 398 + (1 - k) * 80, 945, k) }
  if (m > 0) {
    const x = 1025 + (1 - m) * 300; g.save(); g.globalAlpha = m; panel(x, 398, 855, 633, 18, INK); g.restore()
    text(Math.round(50226 * out(span(r, L(2), L(2) + 1.3))).toLocaleString('en-US'), x + 44, 548, { s: 150, w: 840, st: 88, a: m }); text('pictures used to train', x + 46, 606, { s: 36, w: 700, a: m }); text('5 models of my own', x + 46, 650, { s: 36, w: 700, a: m })
    MODELS.forEach(([n, c], i) => { const q = out(span(r, L(2) + 0.6 + i * 0.16, L(2) + 1.0 + i * 0.16)), y = 688 + i * 64; g.save(); g.globalAlpha = q; panel(x + 44, y, 767, 54, 10, WHITE); g.restore(); text(n, x + 66, y + 37, { s: 28, w: 740, c: INK, a: q }); text(c.toLocaleString('en-US') + ' pictures', x + 789, y + 37, { s: 26, w: 600, al: 'right', c: SOFT, a: q }) })
  }
}

/* ------------------------------------------------------- the nine checks */
const ANSWER: View = [768, 372, 1.25]
/** The photo test page: click, models at work, answer. `hit` is when the answer should be on screen. */
function test(name: 'helmet' | 'three' | 'phone', r: number, f: number, hit: number) {
  const m = marks[name], t = warp(r, [[f, 0.35], [hit, m.result], [hit + 4.2, m.result + 4.2]]); browser(name, t, look(FULL, ANSWER, span(r, hit - 0.15, hit + 0.7)), '/app/test')
}
export function helmet(r: number) {
  const { f, L } = ready('helmet'); ground()
  const cut = L(2) - 0.25
  if (r < cut) test('helmet', r, f, f + 1.75); else browser('officer', warp(r, [[cut, 0.6], [L(2) + 0.75, marks.officer.click], [L(2) + 4, marks.officer.click + 3.1]]), [768, 470, 1.25], '/app/violations')
  cards([['I trained it on', '1,880 Indian road photos'], ['My model', 'YOLO11s', 'Looks at every head: helmet or bare'], ['F1 score, on 253 photos it never saw', '#%', '88% of alerts right, 83% found', 85], ['Then', 'An officer decides the fine', '₹1,000, section 194D']], r, [f + 0.6, f + 1.5, L(1) + 1.6, L(2)])
  strip(r, f + 0.3, '59,161', 'killed without a helmet in 2025', MIN, ['One death every nine minutes', 'The Statesman, 14 December 2026'])
}
export function three(r: number) {
  const { f, L } = ready('three'); ground(); test('three', r, f, f + 1.25)
  cards([['I trained it on', '17,227 bike pictures'], ['My model', 'YOLO11s classifier', 'Looks at the whole bike'], ['On street video it never saw', '# of 14', 'alerts right', 10], ['Then', 'An officer decides the fine', '₹1,000, section 194C']], r, [f + 0.3, f + 0.7, L(1) + 0.2, L(1) + 1.1])
  strip(r, f + 0.2, '3', 'people on one bike, killed when it hit a tree', 'Coimbatore, January 2025', ['Three killed as bike rams into tree', 'DT Next, January 2025'])
}
export function phone(r: number) {
  const { f, L } = ready('phone'); ground(); test('phone', r, f, f + 1.25)
  cards([['I trained it on', '18,765 photos'], ['My model', 'YOLO11s', 'Finds a phone in the hand or at the ear'], ['F1 score, on 2,349 photos it never saw', '#%', '91% of alerts right, 86% found', 88], ['Then', 'An officer decides the fine', 'Section 184']], r, [f + 0.3, f + 0.7, L(1), L(1) + 1.1])
  strip(r, f + 0.2, '1,772', 'killed in 2025 because a driver used a phone', MIN)
}
export function wrong(r: number) {
  const { f, L } = ready('wrong'); ground(); browser('wrong', warp(r, [[f, 0.2], [L(1), 2.6], [L(1) + 4, 6.6]]), look(FULL, [750, 400, 1.22], span(r, f + 0.5, f + 1.4)), '/app/violations')
  cards([['Training', 'None needed', 'It learns from the traffic itself'], ['Rule', 'Against the flow: caught', 'In 8 of 10 pictures, so one mistake is no alarm'], ['F1 score, 448 riders, 20 minutes', '#%', '18 of 26 found, no false alarm', 82], ['Then', 'Board warns, officer decides']], r, [f + 0.4, f + 1.0, L(1) + 1.2, L(1) + 2.3])
  strip(r, f + 0.2, '8,751', 'killed by driving on the wrong side in 2025', MIN)
}
export function speed(r: number) {
  const { f, L } = ready('speed'); ground(); browser('speed', warp(r, [[f, marks.speed.found - 1.1], [f + 1.1, marks.speed.found], [f + 5, marks.speed.found + 3.9]]), look(FULL, [768, 440, 1.25], span(r, f + 0.2, f + 1.1)), '/app/live')
  cards([['The ruler', 'Lane lines on the road', 'Their length is known'], ['The sum', 'Pixels become metres', 'Metres in a second give the speed'], ['Found here', '# km/h', 'in a 40 zone. An estimate, not a radar', 53], ['Then', 'The board says: slow down']], r, [f + 0.3, f + 0.7, f + 1.2, L(1) + 0.9])
  strip(r, f + 0.2, '1,30,134', 'killed by over-speeding in 2025', MIN, ['506 road deaths daily in 2025', 'Free Press Journal, 12 December 2026'])
}
export function plate(r: number) {
  const { f, L } = ready('plate'); ground(); const m = marks.plate
  browser('plate', warp(r, [[f, 0.3], [f + 1.0, m.result], [f + 5, m.result + 4]]), look(FULL, [840, 480, 1.55], span(r, f + 0.9, f + 1.7)), '/app/documents')
  cards([['I trained it on', '7,550 Indian number plates'], ['My model finds it', 'YOLO11s'], ['F1 score, on 187 photos it never saw', '#%', '94% right, 97% found', 96], ['OCR reads it', 'TN 74 AR 6600', 'PaddleOCR, ready made']], r, [f + 0.3, f + 0.7, L(1), f + 1.5])
  strip(r, f + 0.2, '1 number', 'opens the owner, the insurance and the FC', 'The number goes to Vahan, the government vehicle database')
}
export function crash(r: number) {
  const { f, s, L } = ready('crash'), m = marks.crash, see = L(2) + 0.9, call = L(2) + 2.35; ground()
  const t = r < call ? warp(r, [[f, 0.4], [f + 1.2, m.click + 0.2], [see, m.found], [call, m.found + 1.4]]) : warp(r, [[call, m.map - 0.85], [call + 0.7, m.map - 0.1], [s.to + 0.6, m.map + 4.6]])
  browser('crash', t, r < call ? look(FULL, [768, 470, 1.25], span(r, f + 1.1, f + 2)) : [768, 400, 1.25], '/app/crash')
  cards([['I trained it on', '4,804 vehicle pictures', 'From accidents and normal traffic'], ['My model sees it', '6 of 8 test crashes found', 'Experimental', 0, LILA], ['Alert on the dashboard', '1 second'], ['TRAZEAI calls by itself', 'The nearest ambulance', 'With the place on a map. Simulated call', 0, LILA]], r, [f + 1.4, see, call - 0.5, call + 0.2])
  strip(r, L(1) - 0.1, '10 min', 'is the new limit for a highway ambulance', 'But the time starts only when someone calls', ['10-minute ambulance deadline', 'Deccan Chronicle, 13 August 2026'])
}

/* ----------------------------------------------- insurance and FC, a story */
const BIKE = new Path2D('M0 0H112L78-132M112 0 216-112M86-112H212M86-112 0 0M204-156 262 0M204-156l-10-26h44M78-104H-64M-40-104 0 0')
const MAN = new Path2D('M-66-232q0-44 44-44h44q44 0 44 44v100q0 13-13 13t-13-13v-92M-66-232v100q0 13 13 13t13-13v-92M40-120V-14q0 14-18 14T4-14V-112h-8V-14q0 14-18 14T-40-14V-120M40-330a40 40 0 1 1-80 0a40 40 0 1 1 80 0')
const MUM = new Path2D('M38-326a38 38 0 1 1-76 0a38 38 0 1 1 76 0M-12-352a20 20 0 1 1-40 0a20 20 0 1 1 40 0M-26-278h52q34 0 42 40l34 238H-102l34-238q8-40 42-40Z')
const GIRL = new Path2D('M32-212a32 32 0 1 1-64 0a32 32 0 1 1 64 0M-23-226a13 13 0 1 1-26 0a13 13 0 1 1 26 0M49-226a13 13 0 1 1-26 0a13 13 0 1 1 26 0M-20-172h40q18 0 24 22l30 92H-74l30-92q6-22 24-22ZM-26-62h20V0h-20ZM6-62h20V0H6Z')
const BOY = new Path2D('M30-178a30 30 0 1 1-60 0a30 30 0 1 1 60 0M-40-112q0-30 30-30h20q30 0 30 30v52q0 9-9 9t-9-9V0H4v-52h-8V0h-18v-60q0 9-9 9t-9-9Z')
const CARS = ['M2 20V12l5-8h15l6 8 8 2v6H2Z', 'M2 20V4h22v5h7l5 6v5H2Z', 'M9 20a5 5 0 1 1-8 0a5 5 0 1 1 8 0M34 20a5 5 0 1 1-8 0a5 5 0 1 1 8 0M5 15l8-7h8l8 7M21 8V3h4'].map((d) => new Path2D(d))
const RED = [...Array(100).keys()].sort((a, b) => ((a * 37) % 101) - ((b * 37) % 101)).slice(0, 22)
function at(x: number, y: number, s: number, draw: () => void, a = 1) { g.save(); g.globalAlpha *= a; g.translate(x, y); g.scale(s, s); draw(); g.restore() }
function night(kerb = true, drift = 0) {
  const v = g.createLinearGradient(0, 100, 0, H); v.addColorStop(0, '#0f1217'); v.addColorStop(1, '#232a36'); g.fillStyle = v; g.fillRect(0, 0, W, H)
  if (!kerb) { g.fillStyle = '#1b2029'; g.fillRect(0, 930, W, 150); return }
  g.fillStyle = '#2b313c'; g.fillRect(0, 900, W, 180); for (let i = -1; i < 17; i++) { g.fillStyle = i % 2 ? '#1a1d23' : '#e9ebef'; g.fillRect(i * 120 - drift, 882, 120, 22) } for (let i = 0; i < 9; i++) panel(60 + i * 250 - drift, 994, 130, 9, 4, '#8c95a5')
}
function lamp(x: number, k: number) {
  g.strokeStyle = '#4a5467'; g.lineWidth = 14; g.lineCap = 'butt'; g.beginPath(); g.moveTo(x + 155, 900); g.lineTo(x + 155, 270); g.quadraticCurveTo(x + 155, 226, x + 111, 226); g.lineTo(x + 20, 226); g.stroke()
  const c = g.createLinearGradient(0, 238, 0, 900); c.addColorStop(0, `rgba(255,233,196,${0.5 * k})`); c.addColorStop(1, `rgba(255,233,196,${0.05 * k})`); g.fillStyle = c; g.beginPath(); g.moveTo(x - 20, 238); g.lineTo(x - 270, 900); g.lineTo(x + 290, 900); g.closePath(); g.fill(); panel(x - 54, 218, 84, 20, 8, '#ffe9c4')
}
function bicycle(x: number, y: number, s = 1) {
  at(x, y, s, () => { g.strokeStyle = WHITE; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 9; g.stroke(BIKE); for (const cx of [0, 262]) { g.lineWidth = 10; g.beginPath(); g.arc(cx, 0, 92, 0, 7); g.stroke(); g.lineWidth = 2; g.globalAlpha *= 0.5; for (let a = 0; a < 6; a++) { const c = Math.cos((a * Math.PI) / 6) * 88, d = Math.sin((a * Math.PI) / 6) * 88; g.beginPath(); g.moveTo(cx - c, -d); g.lineTo(cx + c, d); g.stroke() } g.globalAlpha *= 2 } g.lineWidth = 18; g.beginPath(); g.moveTo(50, -142); g.lineTo(108, -142); g.stroke(); g.fillStyle = WHITE; g.beginPath(); g.arc(112, 0, 15, 0, 7); g.fill() })
}
function cutting(x: number, y: number, w: number, rot: number, k: number, from: string, when: string, a: string, mark: string, b: string, hl: number) {
  if (k <= 0) return
  g.save(); g.translate(x + w / 2, y + 150 + (1 - k) * 700); g.rotate(rot + (1 - k) * 0.15); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 50; panel(-w / 2, -150, w, 340, 5, '#fbfaf6'); g.shadowColor = 'transparent'; const X = -w / 2 + 40; g.textAlign = 'left'
  g.fillStyle = INK; g.font = '800 34px Georgia'; g.fillText(from, X, -92); g.fillStyle = '#626a78'; g.font = '500 23px Georgia'; g.fillText(when, X, -56); g.font = '800 49px Georgia'; g.fillStyle = INK; g.fillText(a, X, 14)
  const m = g.measureText(mark).width; g.fillStyle = '#ffd0cc'; g.fillRect(X - 6, 36, (m + 12) * hl, 56); g.fillStyle = hl > 0.5 ? '#b3151f' : INK; g.fillText(mark, X, 78); g.fillStyle = INK; g.fillText(b, X + m + 14, 78); g.fillStyle = '#ddd9ce'; for (const [i, q] of [1, 0.9].entries()) g.fillRect(X, 124 + i * 24, (w - 80) * q, 10); g.restore()
}
function stamp(s: string, x: number, y: number, k: number) { if (k <= 0) return; const q = lerp(2.2, 1, out(k)); g.save(); g.globalAlpha = clamp(k * 2); g.translate(x, y); g.rotate(-0.13); g.scale(q, q); font(70, 860, 88); const w = g.measureText(s).width; panel(-w / 2 - 30, -58, w + 60, 92, 12, 'rgba(20,23,28,.88)'); g.strokeStyle = '#e5353f'; g.lineWidth = 8; g.beginPath(); g.roundRect(-w / 2 - 30, -58, w + 60, 92, 12); g.stroke(); text(s, 0, 12, { s: 70, w: 860, st: 88, al: 'center', c: '#ff4450', a: clamp(k * 2) }); g.restore() }
const note = (s: string, a = 1) => text(s, 60, 1050, { s: 25, w: 540, c: '#c9cfd9', a })
export function papers(r: number) {
  const { f, s, L } = ready('papers'), cut = [f, L(1) - 0.2, L(3) - 0.2, L(4) - 0.2, L(5) - 0.2, L(7) - 0.25, s.to]
  const n = cut.findIndex((c, i) => r < (cut[i + 1] ?? 1e9) || i === 5), a = n ? smooth(span(r, cut[n], cut[n] + 0.35)) : 1
  const scene = (i: number) => {
    if (i < 2) { // the same road: the bicycle stays, the story moves on
      const m = io(span(r, cut[1] - 0.1, cut[1] + 0.7)), x = lerp(1440, 590, m); night(true, m * 60); at(lerp(150, -420, m), 884, 1.2, () => { g.fillStyle = '#1b2029'; g.strokeStyle = '#3a4353'; g.lineWidth = 5; const p = new Path2D('M0 0V-190L130-280 260-190V0Z'); g.fill(p); g.stroke(p); g.fillStyle = '#ffdfa6'; g.fillRect(40, -150, 78, 66); g.fillStyle = '#1b2029'; g.fillRect(76, -150, 6, 66); g.fillRect(40, -120, 78, 6); g.fillStyle = '#2a313e'; g.fillRect(158, -128, 62, 128) })
      lamp(x, 0.9 + 0.1 * Math.sin(r * 3)); bicycle(x - 120, 812)
      const h = 1 - m; rise('After a death,', 96, 290, r - L(0), { s: 84, w: 800, a: h }); rise('insurance helps the family.', 96, 386, r - L(0) - 0.6, { s: 84, w: 800, a: h })
      text('A true story from New Delhi', 90, 178, { s: 36, w: 720, a: m }); cutting(970, 200, 850, 0.028, r < cut[1] + 0.1 ? 0 : back(span(r, cut[1] + 0.1, cut[1] + 0.75)), 'ANI news report', '3 February 2026, New Delhi', 'family of cyclist killed in', 'uninsured vehicle', 'accident', smooth(span(r, L(2) - 0.3, L(2) + 0.2))); stamp('NO INSURANCE', 1380, 730, span(r, L(2) + 0.55, L(2) + 0.85))
    } else if (i === 2) {
      night(false); const v = g.createRadialGradient(960, 930, 20, 960, 930, 720); v.addColorStop(0, 'rgba(255,233,196,.3)'); v.addColorStop(1, 'rgba(255,233,196,0)'); g.save(); g.translate(0, 820); g.scale(1, 0.12); g.translate(0, -15); g.fillStyle = v; g.fillRect(0, 0, W, 2000); g.restore()
      const gone = smooth(span(r, cut[2] + 0.5, cut[2] + 1.5)); at(610, 930, 1.42, () => { g.fillStyle = col(WHITE, 1 - gone); if (gone < 1) { g.globalAlpha *= 1 - gone; g.lineWidth = 14; g.strokeStyle = WHITE; g.lineCap = 'round'; panel(-66, -276, 132, 170, 40, WHITE); panel(-40, -150, 36, 150, 14, WHITE); panel(4, -150, 36, 150, 14, WHITE); panel(-66, -240, 26, 120, 13, WHITE); panel(40, -240, 26, 120, 13, WHITE); g.beginPath(); g.arc(0, -330, 40, 0, 7); g.fill() } }); at(610, 930, 1.42, () => { g.globalAlpha *= gone; g.setLineDash([14, 11]); g.lineCap = 'round'; g.lineWidth = 5.5; g.strokeStyle = '#aeb6c4'; g.stroke(MAN); g.setLineDash([]) })
      at(905, 930, 1.34, () => { g.fillStyle = WHITE; g.fill(MUM); g.strokeStyle = WHITE; g.lineCap = 'round'; g.lineWidth = 24; g.beginPath(); g.moveTo(60, -232); g.lineTo(104, -138); g.stroke(); g.strokeStyle = NIGHT; g.lineWidth = 7; g.stroke(new Path2D('M-44-272Q6-176 76-160')); g.lineWidth = 5; g.stroke(new Path2D('M-84-40H86')) })
      at(1130, 930, 1.26, () => { g.fillStyle = WHITE; g.fill(GIRL); g.strokeStyle = WHITE; g.lineCap = 'round'; g.lineWidth = 20; g.beginPath(); g.moveTo(-30, -150); g.lineTo(-72, -196); g.stroke() }); at(1300, 930, 1.12, () => { g.fillStyle = WHITE; g.fill(BOY) })
      rise('Almost nothing to pay them.', W / 2, 240, r - L(3) - 0.5, { s: 84, w: 800, al: 'center' }); text('Claims court, New Delhi, 31 January 2026', W / 2, 296, { s: 29, w: 560, al: 'center', c: '#b9c0cc', a: span(r, L(3) + 0.9, L(3) + 1.3) })
    } else if (i === 3) {
      g.fillStyle = NIGHT; g.fillRect(0, 0, W, H); const k = out(span(r, cut[3] + 0.15, cut[3] + 1.2)); text(Math.round(22 * k) + '%', 84, 480, { s: 370, w: 840, st: 80, c: ALARM })
      ;['of road accidents', 'involve a vehicle', 'with no insurance'].forEach((q, j) => rise(q, 880, 262 + j * 86, r - cut[3] - 0.25 - j * 0.15, { s: 76, w: 800 })); text('56% of all vehicles on the road have none.', 884, 512, { s: 37, w: 680, a: span(r, cut[3] + 1.1, cut[3] + 1.4) })
      for (let j = 0; j < 100; j++) { const red = RED.indexOf(j), on = red >= 0 && r > cut[3] + 0.3 + red * 0.04, c = on ? ALARM : '#58627a', kind = j % 3; at(96 + (j % 20) * 87, 600 + Math.floor(j / 20) * 80, 1.8, () => { if (kind === 2) { g.strokeStyle = c; g.lineWidth = 3.2; g.stroke(CARS[2]) } else { g.fillStyle = c; g.fill(CARS[kind]); for (const x of [10, 28]) { g.beginPath(); g.arc(x, 21, 4.4, 0, 7); g.fill(); g.strokeStyle = NIGHT; g.lineWidth = 2; g.stroke() } } }) }
      note('Supreme Court judgment, 4 August 2026. Data: Ministry of Road Transport (22%), Parliament committee (56%)')
    } else if (i === 4) {
      const roll = out(span(r, cut[4], cut[4] + 1)); night(true, 0); at(lerp(-900, 120, roll), 900, 1, () => { panel(0, -330, 820, 290, 34, WHITE); panel(36, -290, 650, 112, 12, NIGHT); g.fillStyle = WHITE; for (let j = 1; j < 5; j++) g.fillRect(30 + j * 130, -290, 12, 112); panel(712, -290, 80, 204, 10, NIGHT); g.fillStyle = '#8c95a5'; g.fillRect(0, -120, 690, 18); for (const x of [170, 620]) { g.fillStyle = NIGHT; g.strokeStyle = WHITE; g.lineWidth = 14; g.beginPath(); g.arc(x, -34, 56, 0, 7); g.fill(); g.stroke() } })
      const d = out(span(r, L(6), L(6) + 0.5)); text('13', 96, 480, { s: 340, w: 840, st: 80, a: d }); rise('people', 520, 350, r - L(6) - 0.1, { s: 78, w: 800 }); rise('died', 520, 436, r - L(6) - 0.25, { s: 78, w: 800 })
      cutting(1070, 215, 740, -0.025, r < cut[4] + 0.1 ? 0 : back(span(r, cut[4] + 0.1, cut[4] + 0.7)), 'PTI news report', '28 December 2023, Guna, Madhya Pradesh', 'The bus had no valid', 'fitness certificate', '', smooth(span(r, L(5) + 0.8, L(5) + 1.3))); stamp('NO FC', 1400, 745, span(r, L(5) + 1.4, L(5) + 1.7))
    } else {
      ground(); const p = cut[5]; browser('papers', warp(r, [[p, 0.2], [p + 1.3, marks.papers.fc], [p + 5, marks.papers.fc + 3.7]]), look([560, 400, 1.5], [535, 345, 1.95], span(r, p, p + 1)), '/app/documents')
      cards([['My model finds the plate. F1 score', '#%', 'OCR reads the number', 96], ['Vahan answers', 'Insurance? Fitness?', 'Simulated until the government gives access', 0, LILA], ['Ends soon', 'Message to renew'], ['No insurance or FC', 'Fine, after an officer says yes']], r, [p + 0.1, p + 0.5, p + 1.0, p + 1.5])
      strip(r, p + 0.4, '4 Aug', 'The Supreme Court ordered number plate cameras to check insurance', 'TRAZEAI is built for this. Judgment of 4 August 2026, direction 23.1')
    }
  }
  if (a < 1 && n !== 1) { scene(n - 1); melt(a, () => scene(n)) } else scene(n)
}
let sheet: CanvasRenderingContext2D
/** Draws a scene over the one before it, half see-through. */
function melt(a: number, draw: () => void) {
  sheet ??= Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d')!
  sheet.clearRect(0, 0, W, H); sheet.drawImage(g.canvas, 0, 0); draw(); g.save(); g.globalAlpha = 1 - a; g.drawImage(sheet.canvas, 0, 0); g.restore()
}
