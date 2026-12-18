/**
 * The TRAZEAI story film. Everything on screen is worked out from one number, the time in seconds,
 * so every render is the same. Part one ends at PART seconds, then part two starts.
 * Some scenes keep their own clock; `warp` turns film time into scene time.
 */
import slow from '../timing.json'
import { project } from '../../web/src/lib/scene.ts'
import { clamp, lerp, lookAt, mix3, mul, place, rotation, scaling, smooth, span, translation, type M4, type V3 } from '../../web/src/scene3d/math.ts'
import { HEAD_Y, HEAD_Z } from '../../web/src/scene3d/models.ts'
import { DAYLIGHT } from '../../web/src/scene3d/renderer.ts'
// @ts-ignore helpers opened by build.mjs
import { Cast, personOf, personTint, paintOf, tint, AUTO, CAR, BUS, HELMET, SCOOTER, pick, carOf } from '../../web/src/scene3d/cast.ts'
import { COLS, ROWS, Stage, tileAt, type Face, type Glow, type Lamp, type Led, type Look, type Shot } from './gpu.ts'

const W = 1920, H = 1080
const INK = '#20242b', GOLD = '#ffc629', BLUE = '#0b57c4', RED = '#ff3a2c', GREEN = '#35f094', PAPER = '#f6f7f4'
const out = (t: number) => 1 - Math.pow(1 - clamp(t), 3)
const io = (t: number) => { const k = clamp(t); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2 }
const back = (t: number) => { const k = clamp(t) - 1; return 1 + 2.3 * k * k * k + 1.3 * k * k }
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s) }

/* ------------------------------------------------------------------- looks */
const DAY: Look = { ...DAYLIGHT, sun: [-0.52, -0.5, 0.78], night: 0, gray: 0 }
const PRINT: Look = { ...DAY, gray: 1 }
const DUSK: Look = { skyTop: [0.07, 0.1, 0.26], skyLow: [0.86, 0.36, 0.17], fogK: 0.0042, sunCol: [1.15, 0.5, 0.22], ambUp: [0.27, 0.25, 0.4], ambDn: [0.17, 0.12, 0.14], refl: [0.9, 0.5, 0.35], sun: [-0.62, 0.62, 0.4], night: 0.9, gray: 0 }
const NIGHT: Look = { skyTop: [0.004, 0.008, 0.026], skyLow: [0.028, 0.04, 0.09], fogK: 0.005, sunCol: [0.13, 0.17, 0.3], ambUp: [0.075, 0.095, 0.17], ambDn: [0.03, 0.033, 0.05], refl: [0.1, 0.14, 0.26], sun: [-0.4, -0.35, 0.8], night: 1, gray: 0 }
const STUDIO: Look = { skyTop: [0.008, 0.01, 0.016], skyLow: [0.02, 0.025, 0.036], fogK: 0.03, sunCol: [1.5, 1.4, 1.25], ambUp: [0.3, 0.34, 0.42], ambDn: [0.1, 0.11, 0.14], refl: [0.6, 0.7, 0.9], sun: [-0.5, -0.75, 0.85], night: 0, gray: 0 }
const mixLook = (a: Look, b: Look, t: number): Look => {
  const k = clamp(t), n = (x: number, y: number) => lerp(x, y, k)
  return { skyTop: mix3(a.skyTop, b.skyTop, k), skyLow: mix3(a.skyLow, b.skyLow, k), fogK: n(a.fogK, b.fogK), sunCol: mix3(a.sunCol, b.sunCol, k), ambUp: mix3(a.ambUp, b.ambUp, k), ambDn: mix3(a.ambDn, b.ambDn, k), refl: mix3(a.refl, b.refl, k), sun: mix3(a.sun, b.sun, k), night: n(a.night, b.night), gray: n(a.gray, b.gray) }
}

const warp = (t: number, k: [number, number][]) => { let i = 0; while (i < k.length - 2 && t >= k[i + 1][0]) i++; const [a, b] = [k[i], k[i + 1]]; return a[1] + ((t - a[0]) * (b[1] - a[1])) / (b[0] - a[0]) }

/* ------------------------------------------------------------------- state */
let stage: Stage
let g: CanvasRenderingContext2D
const img: Record<string, HTMLImageElement> = {}
const cast = new Cast() as any
let shot: Shot
function begin(t: number, look: Look, from: V3, to: V3, focal = 1500, world: Shot['world'] = 'town') {
  cast.clear()
  const high = from[2] > 60
  shot = { cam: lookAt(from, to, focal, W / 2, H / 2), look: high ? { ...look, fogK: Math.min(look.fogK, 0.35 / from[2]) } : look, time: t, focus: [to[0], to[1], 0], reach: clamp(from[2] * 1.05, 34, 620), world, actors: cast.actors, contacts: cast.contacts, lamps: [], glows: [], faces: [], leds: [], plates: [] }
}
const show = () => stage.draw(shot)
const at = (p: V3) => project(shot.cam, p[0], p[1], p[2])

/* ---------------------------------------------------------------- road users */
function bikeOf(id: number, x: number, y: number, h: number, helmets?: number[]) {
  const n = helmets?.length ?? (hash(id * 3.3) > 0.68 ? 2 : 1)
  cast.contact(x, y, h, 0.95, 2.0, 0.62)
  cast.bike(x, y, h, { paint: pick(SCOOTER, id, 2), seats: Array.from({ length: n }, (_, i) => ({ person: personOf(id * 7 + i, i), helmet: helmets?.[i] ?? (hash(id + i * 9.1) > 0.35 ? 1 : 0), helmetColour: pick(HELMET, id * 3 + i, 4), on: 1 })) })
}
interface Flow { c: V3; r: number; gap?: number; lod?: boolean; hold?: (x: number, y: number, dir: number) => boolean; lights?: number; v?: number }
/** Steady traffic on every road. Vehicles keep left, one speed per lane, so nobody overlaps. */
function traffic(t: number, f: Flow) {
  const gap = f.gap ?? 24, span0 = 1200, n = Math.floor(span0 / gap)
  for (let road = -3; road <= 4; road++) for (const vert of [true, false]) for (const dir of [1, -1]) for (let lane = 0; lane < 3; lane++) {
    const off = [2.1, 5.1, 8.1][lane], base = road * 150
    const across = base + (vert ? -dir : dir) * off
    if (Math.abs(across - (vert ? f.c[0] : f.c[1])) > f.r) continue
    const v = (f.v ?? 1) * [10.5, 8.6, 6.6][lane]
    for (let i = 0; i < n; i++) {
      const id = (road + 5) * 4001 + (vert ? 1 : 0) * 997 + (dir + 1) * 331 + lane * 131 + i
      let s = (i * gap + hash(id) * gap * 0.55 + v * t) % span0; if (s < 0) s += span0; s -= span0 / 2
      const along = dir * s
      const x = vert ? across : along, y = vert ? along : across
      if (Math.hypot(x - f.c[0], y - f.c[1]) > f.r) continue
      if (!vert && road === 0 && Math.abs(x) < 70) continue
      if (f.hold?.(x, y, vert ? dir : 0)) continue
      const h = vert ? (dir > 0 ? 0 : Math.PI) : dir > 0 ? Math.PI / 2 : -Math.PI / 2
      vehicle(id, x, y, h, f.lod, f.lights)
    }
  }
  // the crossing road waits for its light
  if (Math.hypot(f.c[0], f.c[1]) < f.r + 40) for (const dir of [1, -1]) for (let lane = 0; lane < 3; lane++) for (let i = 0; i < 4; i++) {
    const id = 70000 + (dir + 1) * 50 + lane * 10 + i
    vehicle(id, -dir * (18.4 + i * 6.4 + hash(id) * 1.2), dir * [2.1, 5.1, 8.1][lane], (dir * Math.PI) / 2, f.lod, f.lights)
  }
}
function vehicle(id: number, x: number, y: number, h: number, lod?: boolean, lights = 0) {
  const q = hash(id * 1.7), base = place(x, y, 0, h)
  const fx = Math.sin(h), fy = Math.cos(h)
  if (q < 0.64) { if (lod) { cast.add('scooter', base, paintOf(pick(SCOOTER, id, 2))); cast.add('rider', base, personTint(personOf(id, 0))) } else bikeOf(id, x, y, h) }
  else {
    const kind = q < 0.78 ? 'auto' : q < 0.95 ? 'car' : q < 0.975 ? 'bus' : 'truck', L = { auto: 2.8, car: 4, bus: 10, truck: 7 }[kind]!, w = { auto: 1.5, car: 1.9, bus: 2.6, truck: 2.4 }[kind]!
    if (!lod) cast.contact(x, y, h, w * 1.2, L * 1.05, 0.6)
    cast.add(kind, base, kind === 'auto' ? AUTO : kind === 'car' ? carOf(pick(CAR, id, 9)) : paintOf(pick(BUS, id, 7)))
  }
  if (lights) {
    const len = q < 0.64 ? 0.95 : 2
    shot.glows.push({ at: [x + fx * len, y + fy * len, 0.85], col: [1, 0.9, 0.7], size: 1.5, a: 0.75 * lights }, { at: [x - fx * len, y - fy * len, 0.75], col: [1, 0.1, 0.05], size: 0.75, a: 0.7 * lights })
  }
}

const DAD = { shirt: '#f4f1ea', trousers: '#2d3a55', skin: '#8d5a3b', hair: '#17120f', accent: '#0b57c4', long: false, kurta: false }
const GIRL = { shirt: '#ff5c8a', trousers: '#f4f1ea', skin: '#95613f', hair: '#17120f', accent: '#f5c542', long: true, kurta: true }
/** Father and daughter. `lid` 0 to 1 brings her helmet from the hook in front up to her head. */
function family(x: number, y: number, h: number, o: { lid?: number; dadTurn?: number; girlTurn?: number; girlUp?: number } = {}) {
  const base = place(x, y, 0, h), lid = o.lid ?? 0
  cast.contact(x, y, h, 0.95, 2.0, 0.62)
  cast.add('scooter', base, paintOf(['#0b57c4', '#f5f6f7']))
  shot.plates.push(base)
  const dt = personTint(DAD, ['#f7f8f9', '#0b57c4']), gt = personTint(GIRL, [GOLD, '#24272e'])
  cast.add('rider', base, dt)
  let hd = mul(base, translation(0, HEAD_Y[0], HEAD_Z[0])); if (o.dadTurn) hd = mul(hd, rotation('z', o.dadTurn)); cast.head(hd, DAD, 1, dt)
  const body = mul(base, mul(translation(0, -0.02, 0.11), scaling(0.85, 0.85, 0.85)))
  cast.add('pillionKurta', body, gt)
  let hg = mul(body, translation(0.05, HEAD_Y[1], HEAD_Z[1])); hg = mul(hg, rotation('z', o.girlTurn ?? 0.16)); if (o.girlUp) hg = mul(hg, rotation('x', o.girlUp)); cast.head(hg, GIRL, 0, gt)
  // the helmet travels in an arc from the scooter's hook, over her head and down
  const hook: V3 = [0.02, 0.5, 0.62]
  if (lid >= 1) cast.add('helmet', mul(hg, scaling(1.02, 1.02, 1.02)), gt)
  else {
    const top: V3 = [0.05, HEAD_Y[1] * 0.85 - 0.02, HEAD_Z[1] * 0.85 + 0.11]
    const a = smooth(span(lid, 0, 0.62)), b = smooth(span(lid, 0.6, 1)), s = lerp(0.92, 0.87, a)
    const side = Math.sin(a * Math.PI) * 0.62
    const p: V3 = [lerp(hook[0], top[0], a) + side, lerp(hook[1], top[1], a), lerp(hook[2], top[2] + 0.4, a) - b * 0.4]
    cast.add('helmet', mul(mul(base, translation(...p)), mul(rotation('z', lerp(0, o.girlTurn ?? 0.16, a)), scaling(s, s, s))), gt)
  }
}

/* ------------------------------------------------------------ board and kit */
const POLE: V3 = [-11.9, -9.9, 0]
const FACE: V3 = [-5.2, -10.32, 7.1]
const KIT = { cam: [-10.9, -10.5, 5.35] as V3, ir: [-10.15, -10.5, 5.4] as V3, box: [-11.9, -10.35, 2.7] as V3 }
type Msg = [lines: string[], tone: 'red' | 'amber' | 'green', kind: string]
const LED: Record<string, Msg> = {
  idle: [['RIDE', 'SAFE'], 'amber', 'ok'], none: [['NO', 'HELMET'], 'red', 'violation'],
  pillion: [['PILLION:', 'PLEASE WEAR', 'A HELMET'], 'amber', 'violation'], thanks: [['THANK YOU', 'RIDE SAFE'], 'green', 'ok'],
}
const toneCol = { red: [1, 0.14, 0.08], amber: [1, 0.62, 0.12], green: [0.14, 1, 0.5] } as Record<string, V3>
function board(msg: Msg, power = 1, dz = 0) {
  const POLE: V3 = [-11.9, -9.9, dz], FACE: V3 = [-5.2, -10.32, 7.1 + dz], KIT = { cam: [-10.9, -10.5, 5.35 + dz] as V3, ir: [-10.15, -10.5, 5.4 + dz] as V3, box: [-11.9, -10.35, 2.7 + dz] as V3 }
  cast.add('boardpole', place(...POLE), tint({})); cast.add('ledcase', mul(place(...FACE), rotation('x', 0.06)), tint({}))
  cast.add('camera', mul(place(...KIT.cam, Math.PI), mul(rotation('x', -0.22), scaling(1.5, 1.5, 1.5))), tint({}))
  cast.add('irlamp', mul(place(...KIT.ir, Math.PI), mul(rotation('x', -0.22), scaling(0.8, 0.8, 0.8))), tint({}))
  cast.add('box', mul(place(...KIT.box), scaling(0.8, 0.8, 0.8)), tint({}))
  if (power <= 0) return
  shot.leds.push({ m: mul(place(FACE[0], FACE[1] - 0.005, FACE[2]), rotation('x', 0.06)), content: { lines: msg[0], tone: msg[1], kind: msg[2] as any } })
  const c = toneCol[msg[1]]
  shot.glows.push({ at: [FACE[0], FACE[1] - 0.4, FACE[2]], col: c, size: 13, a: 0.16 * power })
}
const boardLight = (tone: string, k: number): Lamp => ({ at: [FACE[0], FACE[1] - 2.5, 5.2], col: toneCol[tone].map((v) => v * 2.4 * k) as any, r: 22 })
const lampsOn = (k: number) => {
  for (const [x, y] of [[-7.8, -32], [7.8, -32]]) { shot.lamps.push({ at: [x, y, 8.6], col: [1.25 * k, 0.86 * k, 0.5 * k], r: 24 }); shot.glows.push({ at: [x, y, 9.15], col: [1, 0.78, 0.45], size: 4.5, a: 0.75 * k }) }
  for (const [x, y] of [[-7.8, -58], [7.8, -58], [7.8, 32], [-7.8, 32]]) shot.glows.push({ at: [x, y, 9.15], col: [1, 0.78, 0.45], size: 4.5, a: 0.7 * k })
}

/* --------------------------------------------------------------- 2D drawing */
const col = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp(a)})` }
interface T { s?: number; w?: number; st?: number; c?: string; a?: number; al?: CanvasTextAlign; sh?: number }
function font(s: number, w = 600, st = 100) { g.font = `${w} ${s}px Archivo`; (g as any).fontStretch = st <= 75 ? 'condensed' : st <= 88 ? 'semi-condensed' : st <= 100 ? 'normal' : st <= 113 ? 'semi-expanded' : 'expanded' }
function text(s: string, x: number, y: number, o: T = {}) {
  if ((o.a ?? 1) <= 0.003) return 0
  font(o.s ?? 40, o.w ?? 600, o.st ?? 100); g.textAlign = o.al ?? 'left'; g.textBaseline = 'alphabetic'
  if (o.sh) { g.shadowColor = `rgba(0,0,0,${0.75 * clamp(o.a ?? 1)})`; g.shadowBlur = o.sh }
  g.fillStyle = col(o.c ?? PAPER, o.a ?? 1); g.fillText(s, x, y); g.shadowBlur = 0; g.shadowColor = 'transparent'
  return g.measureText(s).width
}
/** Words rise into place one after another. */
function rise(s: string, x: number, y: number, t: number, o: T & { gap?: number } = {}) {
  font(o.s ?? 40, o.w ?? 600, o.st ?? 100); const words = s.split(' '), sp = g.measureText(' ').width, ws = words.map((w) => g.measureText(w).width), tot = ws.reduce((a, b) => a + b, 0) + sp * (words.length - 1)
  let X = o.al === 'center' ? x - tot / 2 : o.al === 'right' ? x - tot : x
  words.forEach((w, i) => { const k = out(span(t, i * (o.gap ?? 0.07), i * (o.gap ?? 0.07) + 0.45)); text(w, X, y + (1 - k) * (o.s ?? 40) * 0.5, { ...o, al: 'left', a: (o.a ?? 1) * k }); X += ws[i] + sp })
}
function panel(x: number, y: number, w: number, h: number, r: number, fill: string, stroke?: string) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); if (stroke) { g.strokeStyle = stroke; g.lineWidth = 2; g.stroke() } }
function shade(a: number, c = '#000000') { if (a > 0) { g.fillStyle = col(c, a); g.fillRect(0, 0, W, H) } }
function vignette(a = 0.5) { const v = g.createRadialGradient(W / 2, H / 2, 520, W / 2, H / 2, 1180); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,0,${a})`); g.fillStyle = v; g.fillRect(0, 0, W, H) }
function side(a: number, right = false, w = 1000) { const v = g.createLinearGradient(right ? W : 0, 0, right ? W - w : w, 0); v.addColorStop(0, `rgba(8,10,14,${a})`); v.addColorStop(1, 'rgba(8,10,14,0)'); g.fillStyle = v; g.fillRect(0, 0, W, H) }
const source = (s: string, a = 1) => text(s, 60, 1044, { s: 24, w: 500, c: '#d6dae0', a: a * 0.92, sh: 8 })
function tag(s: string, x: number, y: number, a: number, fill = GOLD, ink = INK) { if (a <= 0) return; font(26, 720); const w = g.measureText(s).width; panel(x, y, w + 36, 46, 8, col(fill, a)); text(s, x + 18, y + 32, { s: 26, w: 720, c: ink, a }) }
const inr = (n: number, d = 1) => n.toFixed(d)
function pic(i: HTMLImageElement, x: number, y: number, w: number, h: number, crop?: [number, number, number, number]) { if (crop) g.drawImage(i, ...crop, x, y, w, h); else g.drawImage(i, x, y, w, h) }
const within = (t: number, a: number, b: number, fi = 0.3, fo = 0.3) => Math.min(smooth(span(t, a, a + fi)), 1 - smooth(span(t, b - fo, b)))

/* the logo, drawn from its own strokes */
const CORNERS = ['M5.5 10V7a1.5 1.5 0 0 1 1.5-1.5h3', 'M22 5.5h3A1.5 1.5 0 0 1 26.5 7v3', 'M26.5 22v3a1.5 1.5 0 0 1-1.5 1.5h-3', 'M10 26.5H7A1.5 1.5 0 0 1 5.5 25v-3'].map((d) => new Path2D(d))
const HELM = new Path2D('M9 19.2c-.6-6 2.6-9.4 7.5-9.4 4.2 0 6.9 2.9 6.9 6.9v2.1c0 .7-.5 1.2-1.2 1.2H17l-1.5 2H10.3c-.7 0-1.2-.5-1.3-1.2z')
const VISOR = new Path2D('M17.3 14.2h5.5c.4.8.6 1.6.6 2.6h-5.7c-1 0-1.7-.6-1.7-1.3s.5-1.3 1.3-1.3z')
function logo(x: number, y: number, size: number, k: number, a = 1) {
  g.save(); g.globalAlpha = a; g.translate(x, y); g.scale(size / 32, size / 32)
  const line = clamp(k / 0.5), fill = smooth(span(k, 0.42, 0.75)), helm = smooth(span(k, 0.6, 0.95))
  g.lineCap = 'round'; g.lineJoin = 'round'
  if (fill > 0) { g.save(); g.beginPath(); g.roundRect(0, 0, 32, 32, 7); g.clip(); g.fillStyle = GOLD; g.beginPath(); g.arc(16, 16, 24 * fill, 0, 7); g.fill(); g.restore() }
  CORNERS.forEach((p, i) => { const q = clamp(line * 1.6 - i * 0.15); if (q <= 0) return; g.setLineDash([9 * q, 20]); g.lineWidth = 2; g.strokeStyle = fill > 0.5 ? INK : GOLD; g.stroke(p) })
  g.setLineDash([46 * clamp(line * 1.5 - 0.5), 60]); g.lineWidth = 0.7; g.strokeStyle = fill > 0.5 ? INK : GOLD; if (line > 0.34) g.stroke(HELM); g.setLineDash([])
  if (helm > 0) { g.globalAlpha = a * helm; g.fillStyle = INK; g.fill(HELM); g.fillStyle = GOLD; g.fill(VISOR) }
  g.restore()
}
function word(x: number, y: number, s: number, t: number, c = PAPER, al: 'left' | 'center' = 'left') {
  font(s, 820, 112); const L = [...'TRAZEAI'], ws = L.map((l) => g.measureText(l).width + s * 0.012), tot = ws.reduce((a, b) => a + b, 0); let X = al === 'center' ? x - tot / 2 : x
  L.forEach((l, i) => { const k = out(span(t, i * 0.05, i * 0.05 + 0.5)); g.save(); g.beginPath(); g.rect(X - 4, y - s * 0.9, ws[i] + 8, s * 1.05); g.clip(); text(l, X, y + (1 - k) * s, { s, w: 820, st: 112, c }); g.restore(); X += ws[i] })
  return tot
}

/* ----------------------------------------------------------- 1. every person */
function s1(t: number) {
  stage.clear([0.028, 0.031, 0.038])
  const z = Math.exp(lerp(Math.log(420), Math.log(1), io(span(t, 0.75, 3.3))))
  const morph = span(t, 3.15, 5.0), gone = span(t, 7.45, 8.15)
  stage.drawDots('all', { uZoom: z * (1 + 0.04 * Math.sin(t * 5) * (1 - span(t, 0.7, 1))), uMorph: morph, uRed: span(t, 5.95, 7.1), uT: t, uSize: 3.1, uFade: smooth(span(t, 0, 0.35)), uSink: gone, uMode: 0 }, [0, -60])
  const a = 1 - smooth(span(t, 7.3, 7.6))
  text('One dot is one person.', W / 2, 700, { s: 44, w: 600, al: 'center', a: within(t, 0.45, 1.7, 0.3, 0.35) })
  rise('two-wheeler users killed in India in 2025', W / 2, 790, t - 4.2, { s: 52, w: 640, al: 'center', a })
  rise('59,161 had no helmet. That is 2 in 3.', W / 2, 866, t - 6.25, { s: 52, w: 760, al: 'center', a, c: '#ff5a4d' })
  source('Source: Ministry of Road Transport and Highways figures for 2025, as reported by Asia News Network. 59,161 / 88,070 = 67%', a * span(t, 4.4, 4.9))
}

const order = (() => { const l: [number, number][] = []; for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) l.push(tileAt(i, j)); return l.sort((a, b) => Math.hypot(a[0] + 1, a[1] + 2) - Math.hypot(b[0] + 1, b[1] + 2)) })()
function ring(c: [number, number], r: number, rgb: V3, a: number, z = 15) {
  const n = 40, w = Math.max(1.4, r * 0.14)
  for (let i = 0; i < n; i++) { const A = (i / n) * 6.2832, B = ((i + 1) / n) * 6.2832, P = (q: number, R: number): V3 => [c[0] + Math.cos(q) * R, c[1] + Math.sin(q) * R, z]; shot.faces.push({ p: [P(A, r), P(B, r), P(B, r + w), P(A, r + w)], c: Array(4).fill([...rgb, a]) as any }, { p: [[c[0], c[1], z], P(A, r), P(B, r)], c: [[...rgb, 0.1 * a], [...rgb, 0.42 * a], [...rgb, 0.42 * a]] as any }) }
}

/* ------------------------------------------------------- 4. the price of one */
const LX = [-8.1, -5.1, -2.1]
const spin = (p: V3, k: number): V3 => { let [x, y, z] = p; for (let i = 0; i < k; i++) [x, y] = [-y, x]; return [x, y, z] }
/** `away` 0 to 1 lifts every camera off the junction. */
function plateCams(t: number, start: number[], away = 0) {
  for (let k = 0; k < 4; k++) {
    const R = rotation('z', (k * Math.PI) / 2), up = back(span(t, start[k * 3] - 0.3, start[k * 3] + 0.1))
    const fly = (n: number) => { const a = span(away, n * 0.04, 0.5 + n * 0.04); return a * a * 75 }
    if (up <= 0 || away >= 1) continue
    cast.add('gantry', mul(R, mul(translation(-10.35, -24, fly(k + 3)), scaling(1, 1, Math.max(0.01, up)))), tint({}))
    for (let i = 0; i < 3; i++) {
      const q = back(span(t, start[k * 3 + i], start[k * 3 + i] + 0.32)); if (q <= 0) continue
      const z = 5.8 + (1 - q) * 7 + fly(k * 3 + i)
      cast.add('anpr', mul(R, mul(translation(LX[i], -23.7, z), mul(rotation('x', -0.42), scaling(1.35, 1.35, 1.35)))), tint({}))
      const a = smooth(span(t, start[k * 3 + i] + 0.2, start[k * 3 + i] + 0.45)) * (1 - span(away, 0, 0.12)); if (a <= 0) continue
      const ap = spin([LX[i], -23.4, z - 0.1], k), x0 = LX[i] - 1.42, x1 = LX[i] + 1.42, b = [[x0, -18], [x1, -18], [x1, -12], [x0, -12]].map(([x, y]) => spin([x, y, 0.05], k))
      for (let e = 0; e < 4; e++) shot.faces.push({ p: [ap, b[e], b[(e + 1) % 4]], c: [[1, 0.8, 0.2, 0.5 * a], [1, 0.8, 0.2, 0.05 * a], [1, 0.8, 0.2, 0.05 * a]] })
      shot.faces.push({ p: b, c: Array(4).fill([1, 0.8, 0.2, 0.36 * a]) as any })
    }
  }
}
const CAMS = [22.0, 22.3, 22.6, 23.15, 23.22, 23.29, 23.45, 23.52, 23.59, 23.75, 23.82, 23.89]
const ONE = [9.7, 14.75, 15.05, 16.3, 16.37, 16.44, 16.65, 16.72, 16.79, 17.0, 17.07, 17.14]
/** The tender news, zooming from its headline (z 0) into the amount (z 1). */
function article(x: number, y: number, w: number, h: number, z: number, mark: number, a: number) {
  if (a <= 0) return
  g.save(); g.globalAlpha = a; g.shadowColor = 'rgba(0,0,0,0.65)'; g.shadowBlur = 50; panel(x, y, w, h, 14, '#ffffff'); g.shadowColor = 'transparent'; g.beginPath(); g.roundRect(x, y, w, h, 14); g.clip()
  const vw = lerp(1400, 600, z), k = w / vw, cx = lerp(700, 484, z), cy = lerp(600, 2425, z)
  g.translate(x + w / 2, y + h / 2); g.scale(k, k); g.translate(-cx, -cy); g.drawImage(img.tender, 0, 0)
  g.globalCompositeOperation = 'multiply'; g.fillStyle = GOLD; g.fillRect(796, 360, 140 * smooth(span(z, 0, 0.02) + (1 - Math.min(1, z * 50)) * mark), 88); g.fillRect(352, 2376, 262 * (z > 0.5 ? mark : 0), 62)
  g.restore()
}
function s5(t: number) {
  const a = io(span(t, 8.1, 9.9)), n1 = io(span(t, 11.1, 12.4)), w1 = io(span(t, 14.5, 15.3)), b = io(span(t, 16.05, 17.3)), c = span(t, 16, 20.3)
  let from = mix3([0, -330, 250], [-5.6, -50, 14], a), to = mix3([0, -20, 0], [-5.2, -19, 0.5], a)
  from = mix3(from, [-2.6, -37.5, 5.6], n1); to = mix3(to, [-5.6, -20, 2.6], n1); from = mix3(from, [-4.2, -49, 14.5], w1); to = mix3(to, [-4.4, -18, 0.5], w1)
  from = mix3(from, [1.8, -74, 62], b); to = mix3(to, [9, 1, 0], b)
  begin(t, DAY, from, to, 1500)
  traffic(t, { c: [0, -10, 0], r: 95, gap: 26, lod: from[2] > 90, hold: (x, y, d) => d === 1 && x < 0 && y > -75 && y < 16 && t < 17.6 })
  // father and daughter ride in the next lane, outside the light
  const fyy = lerp(-44, 22, span(t, 11.6, 16.6)); if (t > 11.2 && t < 16.6) family(-4.6, fyy, 0, { dadTurn: 0 })
  plateCams(t, ONE); show(); vignette(0.45)
  const seen = within(t, 12.7, 14.7, 0.2, 0.25), fp = at([-4.6, fyy, 1.1])
  if (seen > 0 && fp) { const s = (1500 / fp.depth) * 1.25; g.strokeStyle = col(RED, seen); g.lineWidth = 6; g.setLineDash([18, 12]); g.strokeRect(fp.u - s * 0.8, fp.v - s, s * 1.6, s * 2); g.setLineDash([]); tag('Not seen', fp.u + s * 0.8 + 18, fp.v - 24, seen, RED, '#ffffff') }
  // widths measured on the road
  const ruler = (x0: number, x1: number, y: number, label: string, m: number, t0: number, s: number) => { if (m <= 0) return; const L = at([x0, y, 0.1]), R = at([x1, y, 0.1]); if (!L || !R) return; const k = out(span(t, t0, t0 + 0.4)), r = lerp(L.u, R.u, k); g.strokeStyle = col(PAPER, m); g.lineWidth = 5; g.beginPath(); g.moveTo(L.u, L.v); g.lineTo(r, L.v); for (const x of [L.u, r]) { g.moveTo(x, L.v - 15); g.lineTo(x, L.v + 15) } g.stroke(); text(label, (L.u + R.u) / 2, L.v + s * 1.15, { s, w: 800, al: 'center', a: m, sh: 14 }) }
  ruler(-9.6, -6.6, -22.5, '3 m', within(t, 12.6, 14.75, 0.2, 0.2), 12.6, 64)
  const m = within(t, 14.75, 16.3, 0.15, 0.25); ruler(-9.6, -0.6, -31, '9 m road', m, 14.75, 58)
  if (m > 0) for (let i = 0; i < 3; i++) { const p = at([LX[i], -27.5, 0.1])!; text('3 m', p.u, p.v, { s: 42, w: 760, al: 'center', a: m * span(t, [14.8, 15.0, 15.3][i], [14.9, 15.15, 15.45][i]), sh: 12 }) }
  // name, then the count and its cost
  const nm = within(t, 8.5, 11.45, 0.2, 0.3); side(0.75 * nm, false, 1200); rise('Number plate cameras', 80, 420, t - 8.9, { s: 88, w: 800, a: nm }); rise('ANPR', 80, 590, t - 10.1, { s: 176, w: 840, st: 112, a: nm, c: GOLD }); rise('automatic number plate recognition', 84, 650, t - 10.35, { s: 38, w: 580, a: nm, c: '#d6dae0' })
  const n = ONE.filter((x) => t >= x + 0.1).length, a2 = within(t, 11.45, 20.35, 0.25, 0.2), cost = n === 1 ? 2.2 : n < 4 ? 6.6 : lerp(6.6, 26.4, io(span(t, 17.7, 18.7)))
  if (a2 > 0) {
    side(0.8 * a2, false, 900); text(String(n), 80, 300, { s: 230, w: 840, a: a2, c: GOLD, st: 112 }); text(n === 1 ? 'ANPR camera' : 'ANPR cameras', 88, 370, { s: 54, w: 700, a: a2 })
    text(n === 1 ? 'sees 3 metres' : n < 4 ? '9 m ÷ 3 m = 3 for one road' : '4 roads × 3 = 12 for one junction', 88, 426, { s: 38, w: 600, a: a2, c: '#d6dae0' })
    const pk = a2 * span(t, 11.6, 11.9); text(`₹${inr(cost)} lakh`, 80, 590, { s: t > 17.7 ? lerp(104, 136, out(span(t, 17.7, 18.5))) : 104, w: 840, st: 112, a: pk, c: t > 17.7 ? '#ff5a4d' : PAPER })
    if (t > 17.7) { text('12 × ₹2.2 lakh, for one junction', 88, 650, { s: 38, w: 620, a: a2 * span(t, 17.8, 18.1) }) }
  }
  // the news article: first for the price of one, then again beside the total
  const q1 = within(t, 11.35, 13.0, 0.25, 0.3), x1 = 1130 + (1 - out(span(t, 11.35, 11.75))) * 800 + io(span(t, 12.65, 13.0)) * 800
  if (q1 > 0) { side(0.6 * q1, true, 1100); article(x1, 90, 730, 470, io(span(t, 11.7, 12.2)), span(t, 12.15, 12.35), q1); text('₹3.74 crore ÷ 170 cameras = ₹2.2 lakh each', x1 + 4, 620, { s: 34, w: 720, a: q1 * span(t, 11.9, 12.1), sh: 10 }) }
  const q2 = within(t, 17.45, 20.35, 0.25, 0.2), x2 = 1010 + (1 - out(span(t, 17.45, 17.9))) * 950
  if (q2 > 0) {
    side(0.94 * q2, true, 1250); const z = io(span(t, 18.0, 18.7)), big = 1 + 0.04 * span(t, 18.7, 20.3)
    article(x2 - 425 * (big - 1), 110 - 280 * (big - 1), 850 * big, 560 * big, z, z < 0.5 ? span(t, 17.8, 17.95) : span(t, 18.55, 18.85), q2)
    text('The News Minute, 31 August 2025', x2 + 4, 742, { s: 30, w: 600, a: q2, c: '#d6dae0' })
    text('₹3.74 crore ÷ 170 cameras', x2, 826, { s: 56, w: 760, a: q2 * span(t, 18.7, 18.95) }); text('= ₹2.2 lakh for each camera', x2, 896, { s: 56, w: 800, a: q2 * span(t, 18.95, 19.2), c: GOLD })
  }
  source('Example: one ANPR camera for each 3 m lane. ₹2.2 lakh is the whole tender price divided by its 170 cameras; the sum is ours.', within(t, 11.6, 20.35))
}

/* --------------------------------------------------- 5. the price of a town */
function s6(t: number) {
  const up = io(span(t, 26.6, 28.0)), n = t < 26.95 ? 1 : 1 + Math.floor(29 * smooth(span(t, 26.95, 28.5)))
  begin(t, DAY, mix3([1.8, -74, 62], [30, -190, 1080], up), mix3([9, 1, 0], [-110, 10, 0], up), 1500)
  if (up < 0.6) { traffic(t, { c: [0, -10, 0], r: 95, gap: 26, lod: up > 0.1 }); plateCams(t, CAMS) }
  if (up > 0.25) order.forEach(([x, y], i) => { if (i >= n) return; const k = smooth(span(up, 0.25, 0.6)); ring([x, y], 24, [1, 0.2, 0.12], k); for (let q = 0; q < 12; q++) { const s = spin([LX[q % 3] * 1.6, -30, 18], Math.floor(q / 3)); shot.glows.push({ at: [x + s[0], y + s[1], 18], col: [1, 0.85, 0.4], size: 15, a: k }) } })
  show(); vignette(0.5)
  const bar = io(span(t, 29.0, 29.7)), a = within(t, 27.0, 29.4, 0.3, 0.35), e = 1 - smooth(span(t, 33.05, 33.45))
  side(0.97 * a, false, 1500)
  text(String(n), 80, 330, { s: 250, w: 840, st: 112, a }); text('junctions', 88, 396, { s: 54, w: 700, a })
  text(`${n * 12} cameras × ₹2.2 lakh`, 88, 520, { s: 48, w: 640, a, c: '#d6dae0' }); text(`₹${inr(n * 0.264, 2)} crore`, 80, 668, { s: 150, w: 840, st: 112, a, c: '#ff5a4d' })
  // the same money next to what a district gets
  if (bar > 0) {
    shade(0.84 * bar, '#0a0c10')
    const base = 800, u = 72, x1 = 250, x2 = 610, h1 = 7.92 * u * out(span(t, 29.1, 29.9)), h2 = 3.42 * u * out(span(t, 29.9, 30.5))
    const col1 = g.createLinearGradient(0, base - 570, 0, base); col1.addColorStop(0, '#ff4a3c'); col1.addColorStop(1, '#a3201a')
    g.globalAlpha = bar * e; g.fillStyle = col1; g.beginPath(); g.roundRect(x1, base - h1, 260, h1, [10, 10, 0, 0]); g.fill(); g.fillStyle = GOLD; g.beginPath(); g.roundRect(x2, base - h2, 260, h2, [10, 10, 0, 0]); g.fill(); g.globalAlpha = 1
    text('₹7.92 crore', x1 + 130, base - h1 - 26, { s: 54, w: 820, al: 'center', a: e * bar }); text('cameras for', x1 + 130, base + 52, { s: 34, w: 620, al: 'center', a: e * bar }); text('30 junctions', x1 + 130, base + 94, { s: 34, w: 620, al: 'center', a: e * bar })
    const b2 = e * span(t, 29.95, 30.3); text('₹3.42 crore', x2 + 130, base - h2 - 26, { s: 54, w: 820, al: 'center', a: b2, c: GOLD }); text("one district's share of", x2 + 130, base + 52, { s: 34, w: 620, al: 'center', a: b2 }); text('the road safety fund', x2 + 130, base + 94, { s: 34, w: 620, al: 'center', a: b2 })
    const dash = out(span(t, 30.5, 30.9)); if (dash > 0) { g.setLineDash([14, 10]); g.strokeStyle = col(PAPER, 0.8 * e); g.lineWidth = 3; g.beginPath(); g.moveTo(x2 + 260, base - h2); g.lineTo(lerp(x2 + 260, x1 - 10, dash), base - h2); g.stroke(); g.setLineDash([]); text('2.3×', x2 + 130, base - 470, { s: 120, w: 840, st: 112, al: 'center', a: dash * e }) }
    const r = 1030, c1 = e * span(t, 29.9, 30.3), c2 = out(span(t, 30.1, 30.7)) * e
    text('Tamil Nadu Road Safety Fund 2026-27', r, 280, { s: 32, w: 600, a: c1, c: '#d6dae0' }); text('₹130 crore ÷ 38 districts', r, 342, { s: 52, w: 760, a: c1 }); text('= ₹3.42 crore each', r, 408, { s: 52, w: 820, a: e * span(t, 30.2, 30.6), c: GOLD })
    if (c2 > 0) { const y = 500 + (1 - c2) * 80; g.globalAlpha = c2; panel(r, y, 800, 296, 14, '#ffffff'); g.globalAlpha = 1; panel(r, y, 10, 296, 4, col('#d9303a', c2)); text('DT Next, 27 March 2025', r + 44, y + 58, { s: 28, w: 640, c: '#5b6470', a: c2 }); text('Tiruchy Corporation budget', r + 44, y + 122, { s: 46, w: 780, c: INK, a: c2 }); text('projects Rs 128 crore deficit', r + 44, y + 178, { s: 46, w: 780, c: INK, a: c2 }); text('Smaller cities are already short of money.', r + 44, y + 246, { s: 31, w: 600, c: '#b3202a', a: c2 }) }
    source('Sources: TN Budget Speech 2026-27, para 146; Transport policy note. The equal split between districts is our calculation.', bar * e)
  } else source('Same example: 12 cameras at each junction, ₹2.2 lakh each.', a)
  shade(smooth(span(t, 33.0, 33.5)), '#050608')
}

/* ------------------------------------------------------------ 6. the idea */
function idea(t: number) {
  const a = io(span(t, 25.5, 26.7)), zoom = io(span(t, 27.95, 28.65))
  let from = mix3([1.8, -70, 44], [1.2, -37, 3.6], a), to = mix3([2, -4, 2], [-5.4, -15, 3.8], a)
  from = mix3(from, [-5.2, -13.0, 7.0], zoom); to = mix3(to, [-5.2, -10.3, 7.1], zoom)
  begin(t, DAY, from, to, lerp(1500, 1250, a)); shot.reach = 46
  const ry = lerp(-46, -20.5, 1 - Math.pow(1 - span(t, 25.2, 28.0), 1.7)), bad = t > 26.75
  traffic(t, { c: [0, -20, 0], r: 85, gap: 30, hold: (x, y, d) => d === 1 && x < 0 && y > -78 && y < 14 })
  bikeOf(52, -5.1, ry, 0, [0]); bikeOf(41, -8.2, ry - 4, 0, [1]); bikeOf(77, -2.2, ry + 4, 0, [1, 1])
  plateCams(40, CAMS, span(t, 24.75, 26.0))
  const dz = (1 - back(span(t, 25.5, 26.2))) * 34; if (t > 25.5) board(bad ? LED.none : LED.idle, 1, dz)
  // one camera's light covers the whole road
  const k = smooth(span(t, 26.2, 26.5)) * (1 - zoom), ap: V3 = [KIT.cam[0], KIT.cam[1] - 0.2, KIT.cam[2]], b: V3[] = [[-9.6, -36, 0.05], [-0.6, -36, 0.05], [-0.6, -15, 0.05], [-9.6, -15, 0.05]]
  if (k > 0) { for (let e = 0; e < 4; e++) shot.faces.push({ p: [ap, b[e], b[(e + 1) % 4]], c: [[0.1, 0.8, 0.45, 0.3 * k], [0.1, 0.8, 0.45, 0.03 * k], [0.1, 0.8, 0.45, 0.03 * k]] }); shot.faces.push({ p: b, c: Array(4).fill([0.1, 0.85, 0.5, 0.26 * k]) as any }) }
  show(); vignette(0.45)
  const P = at([-5.1, ry + 0.13, 1.58]), h = within(t, 26.7, 27.95, 0.12, 0.2); if (P && h > 0) { const s = (1250 / P.depth) * 0.34; g.strokeStyle = col(RED, h); g.lineWidth = 7; g.strokeRect(P.u - s, P.v - s, s * 2, s * 2); tag('No helmet', P.u - s, P.v - s - 58, h, RED, '#ffffff') }
  const w = within(t, 24.85, 26.3, 0.25, 0.25); side(0.75 * w, false, 1100); rise('What I propose', 80, 480, t - 24.9, { s: 104, w: 820, a: w }); rise('one camera and one LED board for each road', 84, 548, t - 25.3, { s: 42, w: 620, a: w, c: GOLD })
  const l = within(t, 26.35, 28.0, 0.2, 0.2); side(0.7 * l, true, 1000); rise('Tell the rider', 1840, 830, t - 26.4, { s: 92, w: 820, a: l, al: 'right' }); rise('right there.', 1840, 924, t - 26.9, { s: 92, w: 820, a: l, al: 'right', c: GOLD })
  source('Animation of the idea.', 1 - zoom)
  shade(1 - smooth(span(t, 24.55, 24.95)), '#050608')
}

/* -------------------------------------------- 7. it already works: Kaaval AI */
const PRESS: [key: string, x: number, y: number, w: number, rot: number, head: string, from: string][] = [
  ['clip-1', 330, 330, 560, -0.07, 'Device that detects traffic violations introduced', 'Nagercoil, 9 June 2026'], ['clip-12', 1590, 560, 470, 0.06, 'One more automatic camera', 'Nagercoil, 14 June 2026'],
  ['clip-3', 1180, 250, 600, 0.05, 'Ride without a helmet and you cannot escape', 'Nagercoil, 10 June 2026'], ['clip-7', 420, 800, 620, 0.05, 'AI camera to watch traffic violations', 'Madhyamam, 10 June 2026'],
  ['clip-6', 1390, 700, 400, -0.06, 'AI camera will fine riders without helmets', 'Nagercoil, 10 June 2026'], ['clip-8', 700, 640, 330, -0.04, 'Kaaval AI project to prevent accidents', 'Dina Tamil, 10 June 2026'],
  ['clip-10', 1080, 690, 500, 0.03, 'Modern AI camera!', 'Nagercoil, 10 June 2026'], ['clip-9', 760, 430, 400, -0.03, 'Real-time traffic violations to be shown on LED screens', 'The Times of India, June 2026'],
]
/** One paper flies in from behind the viewer, turning, and lands on the desk. `go` blows it away. */
function paper(i: HTMLImageElement, x: number, y: number, w: number, rot: number, k: number, go: number, n: number, cap?: [string, string], maxH = 620) {
  if (k <= 0 || go >= 1) return
  const q = out(k), sx = hash(n * 3.7) - 0.5, sy = hash(n * 5.3) - 0.5, z = lerp(3.4, 1, q), h = Math.min(maxH, (w * i.height) / i.width), gg = go * go
  g.save(); g.globalAlpha = clamp(k * 12); g.translate(x + sx * 2600 * (1 - q) + gg * (x < W / 2 ? -1700 : 1700), y + (sy * 1500 - 500) * (1 - q) - gg * 500); g.rotate(rot + (1 - q) * (sx > 0 ? 1.5 : -1.5) + gg * sx * 3); g.scale(z * (0.25 + 0.75 * Math.abs(Math.cos((1 - q) * 4.2))), z)
  const capH = cap ? 78 : 0
  g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 26; g.shadowOffsetY = 14; g.fillStyle = '#f3efe4'; g.fillRect(-w / 2 - 12, -h / 2 - 12, w + 24, h + capH + 24); g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0
  g.drawImage(i, 0, 0, i.width, (h * i.width) / w, -w / 2, -h / 2, w, h)
  g.globalCompositeOperation = 'multiply'; g.fillStyle = '#f7f1e2'; g.fillRect(-w / 2, -h / 2, w, h); g.globalCompositeOperation = 'source-over'
  if (cap) { g.fillStyle = INK; g.fillRect(-w / 2 - 12, h / 2, w + 24, capH + 12); let s = 27; font(s, 740); while (s > 15 && g.measureText(cap[0]).width > w - 12) font(--s, 740); text(cap[0], -w / 2 + 2, h / 2 + 36, { s, w: 740 }); text(cap[1], -w / 2 + 2, h / 2 + 68, { s: 20, w: 600, c: GOLD }) }
  g.restore()
}
/** The award photo. `cx, cy` is the point in the photo to look at, `k` how far in. */
function photo(cx: number, cy: number, k: number) { const s = (W / 1382) * k, hw = W / 2 / s, hh = H / 2 / s; cx = clamp(cx, hw, 1382 - hw); cy = clamp(cy, hh, 1098 - hh); g.drawImage(img.award, cx - hw, cy - hh, hw * 2, hh * 2, 0, 0, W, H); return (x: number, y: number) => [(x - cx) * s + W / 2, (y - cy) * s + H / 2] }
function s2(t: number) {
  stage.clear([0.03, 0.034, 0.042])
  // our board becomes the real one, at the top of the photo
  const b = span(t, 28.55, 31.0)
  if (t < 33.2) {
    photo(lerp(590, 640, b), 40, lerp(3.1, 2.8, io(b))); shade(0.15); vignette(0.5)
    const a = within(t, 28.75, 30.55, 0.2, 0.2); side(0.6 * a, false, 1100); rise('Not just an idea.', 80, 880, t - 28.8, { s: 112, w: 820, a, sh: 20 }); rise('The real board, on a real road, June 2026', 84, 950, t - 29.4, { s: 42, w: 640, a, c: GOLD, sh: 14 })
    const c = span(t, 30.5, 30.9); if (c > 0) { shade(0.82 * c, '#07080a'); const z = 1 + 0.05 * span(t, 30.6, 33.2); g.save(); g.globalAlpha = c; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 50; g.beginPath(); g.roundRect(1010, 250, 830, 520, 14); g.fillStyle = '#111'; g.fill(); g.shadowColor = 'transparent'; g.clip(); g.translate(1425, 510); g.scale(z, z); g.drawImage(img.air, 22, 190, 1055, 515, -540, -264, 1080, 528); g.restore(); text('Photo: News On AIR, 31 July 2026', 1012, 812, { s: 26, w: 560, a: c, c: '#d6dae0' }) }
    const n = span(t, 30.6, 31); rise('KAAVAL AI', 80, 500, t - 30.65, { s: 146, w: 840, st: 108, a: n }); rise('with the Kanyakumari District Police', 88, 575, t - 31.6, { s: 46, w: 640, a: n, c: GOLD }); 
  } else {
    const desk = g.createRadialGradient(W / 2, 480, 100, W / 2, 540, 1250); desk.addColorStop(0, '#39414e'); desk.addColorStop(1, '#12151b'); g.fillStyle = desk; g.fillRect(0, 0, W, H)
  }
  // the papers
  const dim = smooth(span(t, 34.75, 35.1)), go = span(t, 39.0, 39.6)
  if (t > 32.85) { if (t < 33.2) shade(span(t, 32.85, 33.2), '#262c36')
    const push = 1 + 0.05 * span(t, 33, 39); g.save(); g.translate(W / 2, H / 2); g.scale(push, push); g.translate(-W / 2, -H / 2)
    PRESS.forEach(([key, x, y, w, rot, head, from], i) => paper(img[key], x, y, w, rot, span(t, 32.9 + i * 0.17, 33.55 + i * 0.17), span(t, 39.0 + i * 0.02, 39.6 + i * 0.02), i + 1, [head, from], 480)); g.restore() }
  shade(0.74 * dim * (1 - go), '#07080a')
  // the two counts
  const c = within(t, 33.0, 34.95, 0.2, 0.25)
  if (c > 0) { g.save(); g.globalAlpha = c; panel(60, 838, 1800, 176, 18, 'rgba(12,14,18,0.93)'); g.restore(); const k = out(span(t, 33.1, 34.2)); text(Math.round(13 * k) + '+', 120, 972, { s: 136, w: 840, st: 112, c: GOLD, a: c }); text('news features', 440, 950, { s: 62, w: 760, a: c }); text(Math.round(10 * k) + '+', 1000, 972, { s: 136, w: 840, st: 112, c: GOLD, a: c }); text('TV channels', 1340, 950, { s: 62, w: 760, a: c }) }
  // what the police said
  const pk = span(t, 34.85, 35.4), pgo = span(t, 36.95, 37.35)
  if (pk > 0 && pgo < 1) { const q = back(pk), pw = 860, ph = pw * 2.117; g.save(); g.translate(540 - pgo * pgo * 1600, lerp(1900, 1010, q)); g.rotate(lerp(0.3, -0.03, q)); const ox = -pw / 2, oy = -ph * 0.52; g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 50; g.fillStyle = '#f3efe4'; g.fillRect(ox, oy, pw, ph); g.shadowColor = 'transparent'; g.drawImage(img['clip-2'], ox, oy, pw, ph); g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgba(255,198,41,0.9)'
    for (let i = 0; i < 6; i++) { const k = smooth(span(t, 35.2 + i * 0.1, 35.4 + i * 0.1)); if (k > 0) { g.save(); g.translate(ox + pw * 0.515, oy + ph * (0.4135 + i * 0.0165)); g.rotate(0.035); g.fillRect(0, 0, pw * (i === 5 ? 0.14 : 0.465) * k, ph * 0.0155); g.restore() } }
    g.restore() }
  const q = within(t, 35.0, 37.2, 0.2, 0.25); rise('“The number wearing', 1050, 430, t - 35.05, { s: 70, w: 790, a: q }); rise('helmets has gone up.”', 1050, 512, t - 35.4, { s: 70, w: 790, a: q, c: GOLD }); rise('A police officer, local paper, 10 June 2026', 1050, 590, t - 35.7, { s: 34, w: 560, a: q, c: '#d6dae0' }); text('(translated from Tamil)', 1050, 636, { s: 28, w: 500, a: q * span(t, 35.9, 36.2), c: '#aab1bb' })
  // ten places
  const ak = back(span(t, 37.05, 37.6)) , r = within(t, 37.05, 39.35, 0.15, 0.3)
  if (r > 0) { g.save(); g.globalAlpha = r; g.translate(1330, lerp(1500, 540, ak)); g.rotate(lerp(-0.2, 0.02, ak)); const w = 1000, h = w * 0.9; g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 50; panel(-w / 2, -h / 2 - 40, w, h + 60, 12, '#f0f4fe'); g.shadowColor = 'transparent'; g.beginPath(); g.rect(-w / 2, -h / 2 - 20, w, h); g.clip(); g.drawImage(img.air, -w / 2, -h / 2 - 20, w, h); g.globalCompositeOperation = 'multiply'; g.fillStyle = GOLD; const hk = smooth(span(t, 37.9, 38.3)); g.fillRect(-w / 2 + 128 * (w / 1100), -h / 2 - 20 + 770 * (w / 1100), 172 * (w / 1100) * hk, 36 * (w / 1100)); g.restore()
    side(0.5 * r, false, 900); text(String(Math.round(10 * out(span(t, 37.5, 38.4)))), 90, 560, { s: 400, w: 840, st: 112, c: GOLD, a: r }); text('places by July', 108, 650, { s: 72, w: 780, a: r }); text('News On AIR (All India Radio), 31 July 2026', 110, 710, { s: 32, w: 560, a: r, c: '#d6dae0' }) }
  // this is me
  const me = smooth(span(t, 39.25, 39.65))
  if (me > 0) { g.save(); g.globalAlpha = me; const k = io(span(t, 39.3, 42.4)), P = photo(lerp(690, 650, k), lerp(480, 490, k), lerp(1.02, 1.36, k)); g.restore(); vignette(0.6 * me); side(0.85 * me, false, 900)
    const e = me, [u, v] = P(893, 330), ln = out(span(t, 39.75, 40.15)); g.strokeStyle = col(GOLD, e); g.lineWidth = 7; g.beginPath(); g.moveTo(u + 170, v - 150); g.lineTo(lerp(u + 170, u + 84, ln), lerp(v - 150, v - 66, ln)); g.stroke(); const tk = e * span(t, 39.9, 40.1); g.save(); g.translate(u + 120, v - 225); g.scale(1.9, 1.9); tag('This is me', 0, 0, tk); g.restore()
    rise('Sakthivel R', 80, 720, t - 39.75, { s: 116, w: 840, st: 108, a: me, sh: 20 }); rise('Recognised by Dr R. Stalin IPS', 84, 800, t - 40.5, { s: 50, w: 720, a: me, c: GOLD, sh: 14 }); rise('Superintendent of Police, Kanyakumari', 84, 862, t - 40.8, { s: 40, w: 600, a: me, sh: 14 }) }
  const sk = within(t, 30.9, 42.5, 0.3, 0.2) * (1 - c); g.fillStyle = col('#07080a', 0.8 * sk); g.fillRect(0, 1006, W, 74)
  source('Kaaval AI: earlier student team project with Kanyakumari District Police, June 2026. TRAZEAI is separate, new work.', sk)
  shade(smooth(span(t, 42.2, 42.5)), '#07080a')
}

/* ------------------------------------------------------------ 6. the name */
const SIGNS: [string, string][] = [['helmet', 'No helmet'], ['triple', 'Triple riding'], ['speed', 'Speeding'], ['wrong-side', 'Wrong side'], ['phone', 'Phone use'], ['crossing', 'Pedestrian safety'], ['crash', 'Crash'], ['documents', 'Documents'], ['board', 'LED board']]
const NOTE: Record<string, string> = { phone: 'experimental', documents: 'simulated' }
function s7(t: number) {
  stage.clear([0.012, 0.014, 0.018])
  const lv = io(span(t, 51.5, 51.9)), mine = io(span(t, 44.6, 45.2)), gone = io(span(t, 46.1, 46.7)), up = io(span(t, 49.9, 50.4))
  const wash = out(span(t, 44.7, 45.7)); if (wash > 0) { g.fillStyle = INK; g.beginPath(); g.arc(lerp(1400, W / 2, gone), 420, 2100 * wash, 0, 7); g.fill() }
  const gx = lerp(1400, W / 2, gone), gl = g.createRadialGradient(gx, 400, 0, gx, 400, 760); gl.addColorStop(0, col(GOLD, 0.2 * mine)); gl.addColorStop(1, col(GOLD, 0)); g.fillStyle = gl; g.fillRect(0, 0, W, H)
  // the earlier team project, in grey
  const ka = smooth(span(t, 42.45, 42.8)) * (1 - gone), kx = lerp(W / 2, 470, mine) - gone * 500
  if (ka > 0) { g.save(); g.globalAlpha = ka; panel(kx - 350, 210, 700, 640, 22, '#252a32', '#4a515d'); g.filter = 'grayscale(1)'; g.drawImage(img['sign-helmet'], kx - 100, 260, 200, 200); g.filter = 'none'; g.restore(); text('KAAVAL AI', kx, 560, { s: 84, w: 820, st: 108, al: 'center', a: ka, c: '#c3c9d2' }); rise('Team project', kx, 650, t - 43.0, { s: 50, w: 680, al: 'center', a: ka, c: '#c3c9d2' }); rise('June 2026', kx, 714, t - 43.2, { s: 42, w: 580, al: 'center', a: ka, c: '#9aa3af' }); rise('Started with helmets', kx, 776, t - 43.7, { s: 42, w: 580, al: 'center', a: ka, c: '#9aa3af' }) }
  const k = span(t, 44.65, 45.6), s = lerp(142, 200, gone), tot = s + 44 + 918, x = lerp(982, W / 2 - tot / 2, gone), y = lerp(lerp(330, 190, gone), 120, up) - lv * 60, sz = lerp(124, 176, gone)
  if (k > 0) { logo(x, y, s, k, 1 - lv); g.globalAlpha = 1 - lv; word(x + s + 44, y + s * 0.82, sz, t - 44.95); g.globalAlpha = 1 }
  rise('This one is mine.', 1400, 650, t - 45.3, { s: 64, w: 760, al: 'center', a: 1 - gone, c: GOLD })
  const by = y + s + 120, a = 1 - lv; rise('Designed and built alone by Sakthivel R', W / 2, by, t - 46.5, { s: 68, w: 800, al: 'center', a, c: GOLD })
  ;[['New code', 'started December 2026'], ['New AI models', 'helmet, number plate, phone: trained by me'], ['Public data only', 'no police data']].forEach(([h, d], i) => { const q = back(span(t, 48.2 + i * 0.28, 48.6 + i * 0.28)); if (q <= 0) return; const w = [440, 660, 440][i], px = [150, 630, 1330][i], py = by + 56 + (1 - q) * 60; g.save(); g.globalAlpha = clamp(q) * a; panel(px, py, w, 124, 14, '#2c323c', '#454c58'); g.restore(); text(h, px + w / 2, py + 54, { s: 42, w: 780, al: 'center', a: clamp(q) * a }); text(d, px + w / 2, py + 98, { s: 29, w: 560, al: 'center', a: clamp(q) * a, c: '#c3c9d2' }) })
  SIGNS.forEach(([n, name], i) => {
    const q = back(span(t, 50.1 + i * 0.05, 50.5 + i * 0.05)); if (q <= 0) return
    const cx = 152 + i * 202, cy = 780 + (1 - q) * 120 + lv * 60 * (1 + i * 0.1), z = 150 * q, al = clamp(q) * (1 - lv)
    g.globalAlpha = al; g.drawImage(img['sign-' + n], cx - z / 2, cy - z / 2, z, z); g.globalAlpha = 1
    text(name, cx, 905, { s: 25, w: 660, al: 'center', a: al }); if (NOTE[n]) text(NOTE[n], cx, 937, { s: 23, w: 560, al: 'center', a: al, c: GOLD })
  })
}

/* ----------------------------------------------------------- 7. the parts */
const PARTS = [
  { x: 0, on: 37.2, name: 'One CCTV camera', sub: '4K network camera', price: 17249 }, { x: 8, on: 38.25, name: 'A small AI computer', sub: 'RDK X3, 4 GB', price: 6216 },
  { x: 16, on: 39.5, name: 'A night light', sub: 'Infrared lamp, riders cannot see it', price: 1500 }, { x: 24, on: 40.4, name: 'An LED board', sub: '4 × 2 ft roadside board', price: 18871 },
]
function s8(t: number) {
  let cx = 0; for (let i = 1; i < 4; i++) cx = lerp(cx, PARTS[i].x, io(span(t, PARTS[i].on - 0.3, PARTS[i].on + 0.3)))
  const all = io(span(t, 41.15, 41.6)), bob = Math.sin(t * 1.4) * 0.1
  begin(t, STUDIO, mix3([cx - 1.5, -8.2, 2.9 + bob], [12, -25.5, 6.6], all), mix3([cx - 1.45, 0, 1.45], [12, 0, 2.3], all), 1620, 'none')
  shot.look = { ...STUDIO, fogK: lerp(0.03, 0.012, all) }; shot.reach = lerp(9, 24, all)
  cast.add('stage', place(12, 0, -0.01), tint({}))
  PARTS.forEach((p, i) => {
    cast.add('puck', place(p.x, 0, 0), tint({}))
    const q = back(span(t, p.on - 0.2, p.on + 0.45)), s = Math.max(0.001, q), turn = (1 - out(span(t, p.on - 0.2, p.on + 1.4))) * 4.6 + Math.sin(t * 0.9 + i) * 0.22, fl = 1.55 + Math.sin(t * 1.8 + i) * 0.05
    if (i === 0) cast.add('camera', mul(place(p.x, 0, fl, Math.PI + 0.55 + turn), mul(translation(0, 0.75 * s, 0), scaling(2.9 * s, 2.9 * s, 2.9 * s))), tint({}))
    if (i === 1) cast.add('computer', mul(place(p.x, 0, fl, turn * 0.8), mul(rotation('x', 0.95), scaling(2.15 * s, 2.15 * s, 2.15 * s))), tint({}))
    if (i === 2) { cast.add('irlamp', mul(place(p.x, 0, fl, Math.PI + 0.4 + turn), scaling(2.5 * s, 2.5 * s, 2.5 * s)), tint({})); shot.glows.push({ at: [p.x, -0.7, fl], col: [1, 0.12, 0.2], size: 4.2, a: 0.5 * smooth(span(t, p.on + 0.3, p.on + 0.6)) }); shot.lamps.push({ at: [p.x, -1.6, fl], col: [1.4, 0.15, 0.22], r: 5 }) }
    if (i === 3) { const m = mul(place(p.x, 0, 1.6, turn * 0.9), scaling(0.36 * s, 0.36 * s, 0.36 * s)); cast.add('ledcase', m, tint({})); const L = LED[t < 41.1 ? 'idle' : 'thanks']; shot.leds.push({ m: mul(m, translation(0, -0.012, 0)), content: { lines: L[0], tone: L[1], kind: L[2] as any } }); shot.lamps.push({ at: [p.x, -1.5, 1.4], col: L[1] === 'amber' ? [1.2, 0.7, 0.15] : [0.2, 1.2, 0.6], r: 5 }) }
    cast.contact(p.x, 0, 0, 2.1, 2.1, 0.55, 0.165)
  })
  show(); vignette(0.6)
  PARTS.forEach((p, i) => {
    const end = PARTS[i + 1]?.on ?? 41.2, a = within(t, p.on, end + (i === 3 ? 0 : -0.1), 0.2, 0.18)
    if (a > 0) { side(0.6 * a, false, 900); rise(p.name, 110, 480, t - p.on, { s: 84, w: 800, a, gap: 0.06 }); rise(p.sub, 112, 546, t - p.on - 0.15, { s: 38, w: 560, a, c: '#d6dae0' }); text('₹' + Math.round(p.price * out(span(t, p.on + 0.15, p.on + 0.75))).toLocaleString('en-IN'), 110, 662, { s: 92, w: 820, st: 112, a, c: GOLD }) }
    const b = span(t, 41.3 + i * 0.05, 41.5 + i * 0.05) * (1 - span(t, 43.35, 43.6)), q = at([p.x, 0, 0])!
    if (b > 0) { text(['Camera', 'AI computer', 'Night light', 'LED board'][i], q.u, q.v + 100, { s: 36, w: 680, al: 'center', a: b }); text('₹' + p.price.toLocaleString('en-IN'), q.u, q.v + 148, { s: 36, w: 760, al: 'center', a: b, c: GOLD }) }
  })
  const c = span(t, 41.2, 41.4) * (1 - span(t, 43.35, 43.6)); text(`About ₹${Math.round(44 * out(span(t, 41.2, 41.6)))},000 for one road`, W / 2, 190, { s: 92, w: 820, al: 'center', a: c })
  source('Online prices, December 2026. Parts only: pole, power, internet and fitting are extra.', within(t, 37.5, 43.6))
  shade(1 - span(t, 37.2, 37.5), '#0c0e12'); shade(span(t, 43.4, 43.62), '#04060a')
}

/* ------------------------------------------------------ 8. how it connects */
function wire(p: V3[], t: number, t0: number, rgb: V3) {
  const seg = p.slice(1).map((b, i) => Math.hypot(b[0] - p[i][0], b[1] - p[i][1], b[2] - p[i][2])), L = seg.reduce((a, b) => a + b, 0), grow = out(span(t, t0, t0 + 0.5)) * L
  const pos = (s: number): V3 => { for (let i = 0; i < seg.length; i++) { if (s <= seg[i]) return mix3(p[i], p[i + 1], s / seg[i]); s -= seg[i] } return p[p.length - 1] }
  for (let s = 0; s < grow; s += 0.09) shot.glows.push({ at: pos(s), col: rgb, size: 0.2, a: 0.5 })
  if (t > t0 + 0.3) for (let k = 0; k < 3; k++) shot.glows.push({ at: pos((((t - t0) * 0.9 + k / 3) % 1) * L), col: rgb, size: 0.85, a: 1 })
}
const RIDE9 = (t: number) => lerp(-44, -20.5, 1 - Math.pow(1 - span(t, 44.4, 47.2), 1.5))
function s9(t: number) {
  const a = t < 45.15
  const p = span(t, 43.6, 45.15), q = span(t, 45.15, 47.2)
  if (a) begin(t, NIGHT, [lerp(-15.2, -7.4, smooth(p)), lerp(-18.6, -20, p), lerp(3.2, 4.4, p)], [lerp(-11.3, -9.4, smooth(p)), -10.3, lerp(3.7, 5.4, smooth(p))], 1250)
  else begin(t, NIGHT, [lerp(1.6, 0.2, smooth(q)), lerp(-35, -32.5, q), lerp(3.1, 2.6, q)], [lerp(-6.4, -5.9, q), -16, lerp(2.7, 3.7, smooth(q))], 1120)
  shot.reach = 34; shot.focus = [-4, -20, 0]
  lampsOn(0.55)
  const ry = RIDE9(t), bad = t > 45.95
  traffic(t, { c: [0, -20, 0], r: 85, gap: 34, lights: 1, hold: (x, y, d) => d === 1 && x < 0 && y > -75 && y < 12 })
  for (const [id, x, y, hs] of [[41, -8.2, ry - 2.6, [1]], [77, -2.2, ry + 5, [1, 1]], [52, -5.2, ry, [0]]] as const) { bikeOf(id, x, y, 0, hs as any); shot.glows.push({ at: [x, y - 0.95, 0.75], col: [1, 0.1, 0.05], size: 0.8, a: 0.9 }, { at: [x, y + 1, 0.95], col: [1, 0.9, 0.7], size: 1.4, a: 0.6 }) }
  shot.lamps.push({ at: [-5.2, ry + 2.6, 0.9], col: [0.8, 0.7, 0.5], r: 7 })
  // the night light: shown in red here, invisible to people
  const ir = smooth(span(t, 44.5, 44.9)) * (0.85 + 0.15 * Math.sin(t * 9)), ap = KIT.ir, b: V3[] = [[-9.5, -40, 0.05], [-0.7, -40, 0.05], [-0.7, -17, 0.05], [-9.5, -17, 0.05]]
  for (let e = 0; e < 4; e++) shot.faces.push({ p: [ap, b[e], b[(e + 1) % 4]], c: [[1, 0.1, 0.22, 0.34 * ir], [1, 0.1, 0.22, 0.015 * ir], [1, 0.1, 0.22, 0.015 * ir]] })
  shot.faces.push({ p: b, c: [[1, 0.1, 0.22, 0.02 * ir], [1, 0.1, 0.22, 0.02 * ir], [1, 0.1, 0.22, 0.2 * ir], [1, 0.1, 0.22, 0.2 * ir]] })
  shot.glows.push({ at: [ap[0], ap[1] - 0.15, ap[2]], col: [1, 0.12, 0.2], size: 2.2, a: 0.9 * ir }); shot.lamps.push({ at: [-5.5, -22, 5], col: [0.55 * ir, 0.07 * ir, 0.12 * ir], r: 20 })
  const m = bad ? LED.none : LED.idle; board(m, smooth(span(t, 44.2, 44.5))); shot.lamps.push(boardLight(m[1], t > 44.3 ? 0.9 : 0))
  if (a) { const X = -11.62, Y = -10.5; wire([[KIT.cam[0], -10.2, 5.2], [X, Y + 0.2, 5.2], [X, Y, 3.2]], t, 43.65, [0.2, 0.65, 1]); wire([[KIT.ir[0], -10.2, 5.0], [X + 0.1, Y + 0.2, 4.9], [X + 0.1, Y, 3.2]], t, 43.8, [1, 0.2, 0.25]); wire([[X - 0.12, Y, 3.2], [X - 0.12, Y, 6.5], [-9, -10.35, 6.5]], t, 43.95, [1, 0.75, 0.15]) }
  show(); vignette(0.5)
  if (a) for (const [p3, s, dx, dy, t0] of [[KIT.cam, 'Camera', 120, -150, 43.75], [KIT.ir, 'Night light', 190, 60, 43.95], [KIT.box, 'AI computer', 170, 90, 44.1]] as const) {
    const k = out(span(t, t0, t0 + 0.3)) * (1 - span(t, 44.95, 45.1)), P = at(p3 as V3); if (!P || k <= 0) continue
    g.strokeStyle = col(PAPER, k); g.lineWidth = 3; g.beginPath(); g.moveTo(P.u, P.v); g.lineTo(P.u + dx * k, P.v + dy * k); g.stroke(); tag(s as string, P.u + dx, P.v + dy - 23, k, PAPER) }
  // boxes drawn by the AI around each head
  if (!a) for (const [x, y, ok, d] of [[-8.2, ry - 2.6, true, 0.15], [-2.2, ry + 5, true, 0.25], [-5.2, ry, false, 0.45]] as const) {
    const P = at([x, y + 0.13, 1.58]); if (!P) continue
    const k = back(span(t, 45.2 + d, 45.5 + d)), s = (1500 / P.depth) * 0.3 * (2 - k); if (k <= 0) continue
    const c = ok ? GREEN : RED, al = clamp(k) * (1 - span(t, 46.85, 47.1)); g.strokeStyle = col(c, al); g.lineWidth = ok ? 4 : 7; const q4 = s * 0.35
    g.beginPath(); for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(P.u + sx * s, P.v + sy * (s - q4)); g.lineTo(P.u + sx * s, P.v + sy * s); g.lineTo(P.u + sx * (s - q4), P.v + sy * s) } g.stroke()
    if (!ok) tag('No helmet', P.u - s - 10, P.v - s - 62, al, RED, '#ffffff'); else if (s > 14) tag('Helmet', P.u - s, P.v - s - 56, al * 0.95, GREEN) }
  const o = io(span(t, 46.75, 47.35)); if (o > 0) officer(t, o)
  source(a || t < 46.9 ? 'Animation of the planned setup. The night light is shown in red; people cannot see it.' : 'Animation of the planned setup.', t > 49.35 ? 0 : 1)
  shade(1 - span(t, 43.55, 43.85), '#04060a')
}
/** The police officer's screen. The picture in it is the live 3D scene. */
function officer(t: number, o: number) {
  const z = io(span(t, 49.35, 50.75)), s = lerp(lerp(0.5, 0.74, o), 1.02, z)
  shade(lerp(0, 0.72, o), '#05070b')
  g.save(); g.translate(W / 2, H / 2 + (1 - o) * 900 + lerp(10, 0, z)); g.scale(s, s); g.translate(-W / 2, -H / 2); g.globalAlpha = 1
  panel(-22, -22, W + 44, H + 44, 34, '#15181e', '#3a404b'); panel(0, 0, W, H, 16, '#f3f4f1')
  panel(0, 0, W, 104, [16, 16, 0, 0] as any, INK); logo(40, 22, 60, 1); text('TRAZEAI', 120, 68, { s: 42, w: 820, st: 112 }); text('Police review', 1870, 66, { s: 34, w: 600, al: 'right', c: '#d6dae0' })
  g.save(); g.beginPath(); g.roundRect(50, 154, 1090, 720, 12); g.clip(); { const P = at([-5.2, RIDE9(t), 1.9])!; g.drawImage(stage.canvas, clamp(P.u - 440, 0, W - 880), clamp(P.v - 300, 0, H - 581), 880, 581, 50, 154, 1090, 720) }; g.restore()
  text('No helmet', 1200, 226, { s: 72, w: 820, c: '#d9303a' }); text('South road, 19:42', 1200, 284, { s: 36, w: 560, c: '#5b6470' })
  const row = (y: number, a: string, b: string, k: number) => { text(a, 1200, y, { s: 34, w: 560, c: '#5b6470', a: k }); text(b, 1860, y, { s: 34, w: 720, c: INK, al: 'right', a: k }); g.fillStyle = col('#c9cdd2', k); g.fillRect(1200, y + 24, 660, 2) }
  row(378, 'Warning shown on board', 'Yes', span(t, 47.3, 47.5)); row(458, 'Number plate', 'TN 74 •• 3597', span(t, 47.45, 47.65)); row(538, 'Fine', t > 48.55 ? 'Decided by officer' : 'Waiting for officer', span(t, 47.6, 47.8))
  const hit = span(t, 48.4, 48.55), press = 1 - 0.05 * Math.sin(Math.PI * hit)
  g.save(); g.translate(1355, 700); g.scale(press, press); panel(-155, -50, 310, 100, 12, hit >= 1 ? '#12a065' : BLUE); text(hit >= 1 ? 'Approved ✓' : 'Approve', 0, 14, { s: 42, w: 760, al: 'center' }); g.restore()
  panel(1550, 650, 310, 100, 12, '#ffffff', '#aab1bb'); text('Reject', 1705, 714, { s: 42, w: 760, al: 'center', c: INK })
  text('No fine goes out unless an officer says yes.', 1200, 830, { s: 30, w: 600, c: INK })
  text('Sample data', 50, 960, { s: 30, w: 600, c: '#5b6470' })
  const cx = lerp(1700, 1400, io(span(t, 47.75, 48.35))), cy = lerp(980, 715, io(span(t, 47.75, 48.35))), ca = span(t, 47.6, 47.8) * (1 - z)
  if (ca > 0) { g.globalAlpha = ca; g.translate(cx, cy); g.scale(2.6, 2.6); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 19); g.lineTo(5, 14.6); g.lineTo(8.4, 22); g.lineTo(11.6, 20.6); g.lineTo(8.2, 13.4); g.lineTo(14.6, 13.4); g.closePath(); g.fillStyle = '#111'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#fff'; g.stroke() }
  g.restore()
}

/* ------------------------------------------------------ 9. the one moment */
const FX = -7.7
const fy = (t: number) => -19.4 - 34 * Math.pow(1 - span(t, 51.2, 57.7), 1.8)
function s11(t: number) {
  const y = fy(t), lid = span(t, 58.95, 60.35), msg = t < 56.15 ? LED.idle : t < 60.5 ? LED.pillion : LED.thanks
  const look = t < 60.5 ? DUSK : mixLook(DUSK, { ...DUSK, ambUp: [0.32, 0.31, 0.44] }, span(t, 60.5, 61))
  let close = true
  if (t < 53.22) { const k = smooth(span(t, 51.2, 53.22)); begin(t, look, [lerp(4.5, 1.5, k), lerp(-74, -64, k), lerp(17, 7.5, k)], [lerp(-3, -5.5, k), -10, lerp(3.5, 4.6, k)], 1350); close = false }
  else if (t < 54.48) { const k = span(t, 53.22, 54.48); begin(t, look, [FX + lerp(2.7, 2.2, k), y + lerp(2.5, 2.2, k), 1.75], [FX + 0.05, y + 0.1, 1.42], 1750) }
  else if (t < 56.03) { const k = smooth(span(t, 54.48, 56.0)); begin(t, look, [FX + lerp(2.2, 1.55, k), y + lerp(1.1, 0.62, k), lerp(1.75, 1.62, k)], [FX + 0.05, y - 0.28, lerp(1.35, 1.42, k)], 1750) }
  else if (t < 57.25) { const k = smooth(span(t, 56.03, 57.25)); begin(t, look, [FX + lerp(2.2, 1.7, k), y - lerp(5.2, 4.4, k), lerp(1.5, 1.6, k)], [FX + lerp(1.0, 1.3, k), -12, lerp(3.9, 4.3, k)], 1120) }
  else if (t < 58.35) { const k = span(t, 57.25, 58.35); begin(t, look, [FX + lerp(1.75, 1.6, k), y + lerp(2.75, 2.5, k), 1.62], [FX, y - 0.05, 1.36], 1650) }
  else if (t < 60.62) { const k = smooth(span(t, 58.35, 60.6)); begin(t, look, [FX + lerp(2.5, 1.75, k), y + lerp(1.15, 0.75, k), lerp(1.6, 1.68, k)], [FX + 0.04, y + lerp(0, -0.24, k), lerp(1.22, 1.42, k)], 1700) }
  else { const k = smooth(span(t, 60.62, 61.9)); begin(t, look, [FX + lerp(5.6, 7.2, k), y - lerp(9.5, 12.5, k), lerp(2.6, 4.2, k)], [lerp(-6.6, -5.6, k), -13, lerp(3.2, 3.7, k)], 1080); close = false }
  shot.focus = [FX, y, 0]; shot.reach = close ? 13 : 42
  lampsOn(0.5)
  traffic(t, { c: [0, -15, 0], r: 80, gap: 34, lights: 0.8, hold: (x, yy, d) => (d === 1 && x < 0 && yy > -75 && yy < 16) || (d === -1 && x > 0 && x < 4 && close) })
  family(FX, y, 0, { lid, dadTurn: -1.15 * smooth(span(t, 57.4, 57.95)) * (1 - smooth(span(t, 60.5, 60.9))), girlTurn: lerp(-0.45, 0.1, smooth(span(t, 55.9, 56.4))) - 0.2 * span(t, 58.4, 58.9), girlUp: 0.3 * smooth(span(t, 56.1, 56.5)) * (1 - span(t, 57.6, 58.2)) })
  // two riders behind them see it too
  const r = Math.pow(1 - span(t, 52, 59), 1.6) * 30
  bikeOf(12, -4.6, -22.6 - r, 0, [smooth(span(t, 60.75, 61.2))]); bikeOf(29, -6.6, -24.6 - r * 1.05, 0, [smooth(span(t, 61.0, 61.45))])
  shot.glows.push({ at: [FX, y - 0.98, 0.78], col: [1, 0.1, 0.05], size: 0.6, a: 0.8 }, { at: [FX, y + 1.0, 0.98], col: [1, 0.9, 0.7], size: 1.0, a: 0.5 })
  board(msg); const pulse = t > 56.1 && t < 60.5 ? 0.85 + 0.15 * Math.sin(t * 7) : 1
  shot.lamps.push(boardLight(msg[1], t < 56.15 ? 0.25 : 0.8 * pulse)); shot.lamps.push({ at: [FX + 1.2, y + 3.2, 3.4], col: toneCol[msg[1]].map((v) => v * (t < 56.15 ? 0.12 : 0.6) * pulse) as any, r: 7 })
  if (close) shot.lamps.push({ at: [shot.cam.x + 0.5, shot.cam.y + 0.6, shot.cam.z + 0.9], col: [0.75, 0.62, 0.55], r: 6.5 })
  show(); vignette(0.5)
  // film bars make this part feel different from the facts
  g.fillStyle = '#000'; const bar = 92 * out(span(t, 51.2, 51.6)) * (1 - io(span(t, 61.4, 61.9))); g.fillRect(0, 0, W, bar); g.fillRect(0, H - bar, W, bar)
  const L = (s: string, a: number, b: number, c = PAPER) => rise(s, W / 2, 925, t - a, { s: 58, w: 700, al: 'center', a: within(t, a, b, 0.05, 0.2), c, sh: 22 })
  L('One junction.', 51.25, 52.3); L('One evening.', 52.4, 53.3); L('He has a helmet.', 53.45, 54.5); L('His daughter does not.', 54.65, 56.05, GOLD)
  L('The goal is this moment. Not the fine.', 59.2, 60.7)
  shade(1 - smooth(span(t, 51.2, 51.75)), '#000'); shade(smooth(span(t, 61.45, 61.85)), '#07080a')
}

/* ------------------------------------------------------ 10. what it is worth */
function s14(t: number) {
  stage.clear([0.028, 0.031, 0.038])
  const end = span(t, 66.1, 66.9)
  stage.drawDots('saved', { uZoom: lerp(1.12, 1, out(span(t, 61.6, 63))), uMorph: span(t, 62.9, 64.5), uRed: span(t, 62.3, 63.1), uT: t, uSize: lerp(3.6, 4.6, span(t, 62.9, 64.5)), uFade: smooth(span(t, 61.65, 62.1)) * (1 - span(t, 66.6, 66.95)), uSink: end, uMode: 1 }, [0, -190])
  const a = 1 - smooth(span(t, 66.0, 66.3))
  text('59,161 people killed without a helmet in 2025', W / 2, 640, { s: 52, w: 700, al: 'center', a: within(t, 61.9, 63.2, 0.25, 0.3), sh: 30 })
  rise('more lives could have been saved by helmets', W / 2, 740, t - 63.7, { s: 52, w: 660, al: 'center', a }); text('our estimate: 59,161 × 42% = 24,848', W / 2, 806, { s: 38, w: 560, al: 'center', a: a * span(t, 64.1, 64.5), c: GOLD })
  const p = out(span(t, 64.7, 65.2)) * a; if (p > 0) { panel(W / 2 - 650, 872 + (1 - p) * 40, 1300, 92, 14, col('#262b34', p)); text('How we will measure it: helmet use before and after, counted by the same camera', W / 2, 929 + (1 - p) * 40, { s: 32, w: 620, al: 'center', a: p }) }
  source('Helmets cut the risk of death by about 42% (Cochrane review)', a * span(t, 62.2, 62.6))
}

/* ------------------------------------------------------------- 11. home */
const HOME: V3 = [13.2, -44, 1.9]
function s15(t: number) {
  const k = smooth(span(t, 66.3, 69.1)), yy = lerp(-66, -46.5, out(span(t, 65.4, 68.1)))
  begin(t, { ...NIGHT, ambUp: [0.1, 0.12, 0.21] }, [lerp(-6.5, -8.5, k), lerp(-58, -59.5, k), lerp(3, 4.2, k)], [lerp(11, 9, k), -44, lerp(3.2, 4.6, k)], 1250)
  shot.focus = [5, -46, 0]; shot.reach = 30
  shot.lamps.push({ at: [11, -44, 2.6], col: [1.9, 1.15, 0.5], r: 13 }, { at: [8, -58, 8.6], col: [0.8, 0.55, 0.32], r: 20 }); shot.glows.push({ at: [8, -58, 9.15], col: [1, 0.78, 0.45], size: 4, a: 0.7 }, { at: [12.9, -44, 2.3], col: [1, 0.66, 0.28], size: 7, a: 0.85 * smooth(span(t, 66.6, 67.1)) })
  family(8.7, yy, 0.0, { lid: 1 }); shot.glows.push({ at: [8.7, yy + 1, 0.98], col: [1, 0.9, 0.7], size: 1.2, a: 0.6 })
  show(); shade(0.35 * k, '#05070b'); vignette(0.6)
  const a = smooth(span(t, 66.6, 67.1)); g.globalAlpha = a; logo(W / 2 - 555, 238, 190, clamp(span(t, 66.5, 67.2) * 1.2)); word(W / 2 - 320, 394, 176, t - 66.75); g.globalAlpha = 1
  rise('So everyone gets home.', W / 2, 560, t - 67.4, { s: 76, w: 700, al: 'center', sh: 24 })
  rise('Designed and built alone by Sakthivel R', W / 2, 636, t - 67.8, { s: 42, w: 660, al: 'center', sh: 20, c: GOLD })
  shade(1 - smooth(span(t, 66.1, 66.75)), '#07080a')
}

/* ------------------------------------------------------------------ player */
export const PART = 62, END = PART + 18.4
/** Scene changes run in slow motion: timing.json lists [from, to, extra seconds]. `real` is the time in the finished video. */
const real = (t: number) => slow.reduce((n, [a, b, x]) => n + x * smooth(span(t, a, b)), t)
const LENGTH = real(END)
function story(r: number) { let lo = 0, hi = END; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (real(m) < r) lo = m; else hi = m } return (lo + hi) / 2 }
const SCENES: [start: number, draw: (t: number) => void, fade: number][] = [
  [0, s1, 0], [8.1, s5, 0.4], [20.3, (t) => s6(warp(t, [[20.3, 26.6], [22.35, 29.0], [24.6, 33.45]])), 0.35], [24.6, idea, 0], [28.6, s2, 0.35], [42.5, s7, 0],
  [51.7, (t) => s8(warp(t, [[51.7, 37.2], [55.5, 41.3], [56.0, 43.6]])), 0.35], [56.0, (t) => s9(warp(t, [[56.0, 43.6], [56.65, 45.15], [57.1, 45.95], [58.2, 46.75], [60.1, 49.35], [PART, 51.2]])), 0.35],
  [PART, (t) => s11(t - PART + 51.2), 0], [PART + 10.65, (t) => s14(t - PART + 51.2), 0.35], [PART + 15.4, (t) => s15(t - PART + 51.2), 0],
]
let last: CanvasRenderingContext2D
function render(r: number) {
  if (!stage) return
  const t = story(r), clear = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H) }
  let i = SCENES.length - 1; while (i && t < SCENES[i][0]) i--
  const [start, draw, fade] = SCENES[i], left = fade ? 1 - smooth(span(t, start, start + fade)) : 0
  if (left > 0) { // keep the scene before, to melt it into this one
    clear(); SCENES[i - 1][1](start - 0.001)
    last ??= Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d')!
    for (const id of ['street', 'top']) last.drawImage(document.getElementById(id) as HTMLCanvasElement, 0, 0, W, H)
  }
  clear(); draw(t)
  if (left > 0) { clearState(); g.globalAlpha = left; g.drawImage(last.canvas, 0, 0); g.globalAlpha = 1 }
}
const clearState = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' }

/** Where the dots stand: a field of people, and the same people forming a number. */
function dots(name: string, count: number, label: string, size: number, dy: number, mode: 0 | 1, share: number) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true })!
  x.font = `820 ${size}px Archivo`; (x as any).fontStretch = 'semi-expanded'; x.textAlign = 'center'; x.fillStyle = '#fff'; x.fillText(label, W / 2, H / 2 + dy)
  const d = x.getImageData(0, 0, W, H).data, inside: [number, number][] = []
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (d[(j * W + i) * 4 + 3] > 128) inside.push([i, j])
  const a = new Float32Array(count * 4), b = new Float32Array(count * 4), used = mode ? Math.round(count * share) : count
  const xs = inside.map((p) => p[0]).sort((p, q) => p - q), cut = xs[Math.floor(xs.length * share)]
  for (let i = 0; i < count; i++) {
    const r = (i ? 3 : 0) + Math.sqrt(i) * 3.7 + (i ? (hash(i * 4.3) - 0.5) * 5 : 0), th = i * 2.399963 + (i ? ((hash(i * 6.1) - 0.5) * 2) / Math.sqrt(i) : 0)
    const u = (i % used) / used, p = inside[Math.floor(u * inside.length)], jx = hash(i * 1.31) * 1.6, jy = hash(i * 2.17) * 1.6
    const X = p[0] + jx - W / 2, Y = H / 2 - p[1] - jy
    const flag = mode ? (hash(i * 5.7) < share ? 1 : 0) : p[0] < cut ? 1 : 0
    a.set([Math.cos(th) * r * 1.25, Math.sin(th) * r * 0.85, flag, !mode && i === 0 ? 1 : 0], i * 4); b.set([X, Y, i === 0 && !mode ? 0 : 0.001 + hash(i * 3.91) * 0.998, hash(i * 7.77)], i * 4)
  }
  if (mode) { // give the flagged people every place in the number
    const ids: number[] = []; for (let i = 0; i < count; i++) if (a[i * 4 + 2]) ids.push(i)
    ids.forEach((i, n) => { const p = inside[Math.floor((n / ids.length) * inside.length)]; b[i * 4] = p[0] - W / 2 + hash(i) * 1.5; b[i * 4 + 1] = H / 2 - p[1] - hash(i * 2) * 1.5 })
  }
  stage.setDots(name, a, b)
}

async function load() {
  const names = ['award.jpg', 'tender.jpg', 'air.jpg', ...[1, 2, 3, 6, 7, 8, 9, 10, 12].map((n) => `clip-${n}.jpg`), ...SIGNS.map(([n]) => `sign-${n}.svg`)]
  await Promise.all([...names.map(async (n) => { const i = new Image(); i.src = 'assets/' + n; await i.decode(); img[n.replace(/\.\w+$/, '')] = i }), ...[500, 600, 700, 800].map((w) => document.fonts.load(`${w} 60px Archivo`, '₹A1'))])
  await document.fonts.ready
  g = (document.getElementById('top') as HTMLCanvasElement).getContext('2d')!
  const s = new Stage(document.getElementById('street') as HTMLCanvasElement, 'TN 74 •• 3597')
  stage = s; dots('all', 88070, '88,070', 470, 60, 0, 0.6718); dots('saved', 59161, '24,800', 400, 60, 1, 0.42)
}
declare const gsap: any
const w = window as any
w.film = { render, load, LENGTH }
