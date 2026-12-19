/**
 * The TRAZEAI story film. Everything on screen is worked out from one number, the time in seconds,
 * so every render is the same. The voice decides the timing: voice.mjs writes timing.json.
 * The older scenes keep their own clock; `warp` turns film time into scene time. The new ones are in solution.ts.
 */
import timing from '../timing.json'
import { crash, helmet, idea, navBar, papers, phone, plate, speed, three, wrong, want, recordings } from './solution.ts'
import { project } from '../../web/src/lib/scene.ts'
import { clamp, lerp, lookAt, mix3, mul, place, rotation, scaling, smooth, span, translation, type M4, type V3 } from './scene3d/math.ts'
import { HEAD_Y, HEAD_Z } from './scene3d/models.ts'
import { DAYLIGHT } from './scene3d/renderer.ts'
// @ts-ignore helpers opened by build.mjs
import { Cast, personOf, personTint, paintOf, tint, AUTO, CAR, BUS, HELMET, SCOOTER, pick, carOf } from './scene3d/cast.ts'
import { COLS, ROWS, Stage, tileAt, type Face, type Glow, type Lamp, type Led, type Look, type Shot } from './gpu.ts'

export const W = 1920, H = 1080
export const INK = '#20242b', GOLD = '#ffc629', BLUE = '#0b57c4', RED = '#ff3a2c', GREEN = '#35f094', PAPER = '#f6f7f4'
export const out = (t: number) => 1 - Math.pow(1 - clamp(t), 3)
export const io = (t: number) => { const k = clamp(t); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2 }
export const back = (t: number) => { const k = clamp(t) - 1; return 1 + 2.3 * k * k * k + 1.3 * k * k }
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

export const warp = (t: number, k: [number, number][]) => { let i = 0; while (i < k.length - 2 && t >= k[i + 1][0]) i++; const [a, b] = [k[i], k[i + 1]]; return a[1] + ((t - a[0]) * (b[1] - a[1])) / (b[0] - a[0]) }

/* ------------------------------------------------------------------- state */
let stage: Stage
export let g: CanvasRenderingContext2D
export const img: Record<string, HTMLImageElement> = {}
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
export const col = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp(a)})` }
interface T { s?: number; w?: number; st?: number; c?: string; a?: number; al?: CanvasTextAlign; sh?: number }
export function font(s: number, w = 600, st = 100) { g.font = `${w} ${s}px Archivo`; (g as any).fontStretch = st <= 75 ? 'condensed' : st <= 88 ? 'semi-condensed' : st <= 100 ? 'normal' : st <= 113 ? 'semi-expanded' : 'expanded' }
export function text(s: string, x: number, y: number, o: T = {}) {
  if ((o.a ?? 1) <= 0.003) return 0
  font(o.s ?? 40, o.w ?? 600, o.st ?? 100); g.textAlign = o.al ?? 'left'; g.textBaseline = 'alphabetic'
  if (o.sh) { g.shadowColor = `rgba(0,0,0,${0.75 * clamp(o.a ?? 1)})`; g.shadowBlur = o.sh }
  g.fillStyle = col(o.c ?? PAPER, o.a ?? 1); g.fillText(s, x, y); g.shadowBlur = 0; g.shadowColor = 'transparent'
  return g.measureText(s).width
}
/** Words rise into place one after another. */
export function rise(s: string, x: number, y: number, t: number, o: T & { gap?: number } = {}) {
  font(o.s ?? 40, o.w ?? 600, o.st ?? 100); const words = s.split(' '), sp = g.measureText(' ').width, ws = words.map((w) => g.measureText(w).width), tot = ws.reduce((a, b) => a + b, 0) + sp * (words.length - 1)
  let X = o.al === 'center' ? x - tot / 2 : o.al === 'right' ? x - tot : x
  words.forEach((w, i) => { const k = out(span(t, i * (o.gap ?? 0.07), i * (o.gap ?? 0.07) + 0.45)); text(w, X, y + (1 - k) * (o.s ?? 40) * 0.5, { ...o, al: 'left', a: (o.a ?? 1) * k }); X += ws[i] + sp })
}
export function panel(x: number, y: number, w: number, h: number, r: number, fill: string, stroke?: string) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); if (stroke) { g.strokeStyle = stroke; g.lineWidth = 2; g.stroke() } }
export function shade(a: number, c = '#000000') { if (a > 0) { g.fillStyle = col(c, a); g.fillRect(0, 0, W, H) } }
function vignette(a = 0.5) { const v = g.createRadialGradient(W / 2, H / 2, 520, W / 2, H / 2, 1180); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,0,${a})`); g.fillStyle = v; g.fillRect(0, 0, W, H) }
function side(a: number, right = false, w = 1000) { const v = g.createLinearGradient(right ? W : 0, 0, right ? W - w : w, 0); v.addColorStop(0, `rgba(8,10,14,${a})`); v.addColorStop(1, 'rgba(8,10,14,0)'); g.fillStyle = v; g.fillRect(0, 0, W, H) }
const source = (s: string, a = 1) => text(s, 60, 1044, { s: 24, w: 500, c: '#d6dae0', a: a * 0.92, sh: 8 })
export function tag(s: string, x: number, y: number, a: number, fill = GOLD, ink = INK) { if (a <= 0) return; font(26, 720); const w = g.measureText(s).width; panel(x, y, w + 36, 46, 8, col(fill, a)); text(s, x + 18, y + 32, { s: 26, w: 720, c: ink, a }) }
const inr = (n: number, d = 1) => n.toFixed(d)
function pic(i: HTMLImageElement, x: number, y: number, w: number, h: number, crop?: [number, number, number, number]) { if (crop) g.drawImage(i, ...crop, x, y, w, h); else g.drawImage(i, x, y, w, h) }
export const within = (t: number, a: number, b: number, fi = 0.3, fo = 0.3) => Math.min(smooth(span(t, a, a + fi)), 1 - smooth(span(t, b - fo, b)))

/* the logo, drawn from its own strokes */
const CORNERS = ['M5.5 10V7a1.5 1.5 0 0 1 1.5-1.5h3', 'M22 5.5h3A1.5 1.5 0 0 1 26.5 7v3', 'M26.5 22v3a1.5 1.5 0 0 1-1.5 1.5h-3', 'M10 26.5H7A1.5 1.5 0 0 1 5.5 25v-3'].map((d) => new Path2D(d))
const HELM = new Path2D('M9 19.2c-.6-6 2.6-9.4 7.5-9.4 4.2 0 6.9 2.9 6.9 6.9v2.1c0 .7-.5 1.2-1.2 1.2H17l-1.5 2H10.3c-.7 0-1.2-.5-1.3-1.2z')
const VISOR = new Path2D('M17.3 14.2h5.5c.4.8.6 1.6.6 2.6h-5.7c-1 0-1.7-.6-1.7-1.3s.5-1.3 1.3-1.3z')
export function logo(x: number, y: number, size: number, k: number, a = 1) {
  g.save(); g.globalAlpha = a; g.translate(x, y); g.scale(size / 32, size / 32)
  const line = clamp(k / 0.5), fill = smooth(span(k, 0.42, 0.75)), helm = smooth(span(k, 0.6, 0.95))
  g.lineCap = 'round'; g.lineJoin = 'round'
  if (fill > 0) { g.save(); g.beginPath(); g.roundRect(0, 0, 32, 32, 7); g.clip(); g.fillStyle = GOLD; g.beginPath(); g.arc(16, 16, 24 * fill, 0, 7); g.fill(); g.restore() }
  CORNERS.forEach((p, i) => { const q = clamp(line * 1.6 - i * 0.15); if (q <= 0) return; g.setLineDash([9 * q, 20]); g.lineWidth = 2; g.strokeStyle = fill > 0.5 ? INK : GOLD; g.stroke(p) })
  g.setLineDash([46 * clamp(line * 1.5 - 0.5), 60]); g.lineWidth = 0.7; g.strokeStyle = fill > 0.5 ? INK : GOLD; if (line > 0.34) g.stroke(HELM); g.setLineDash([])
  if (helm > 0) { g.globalAlpha = a * helm; g.fillStyle = INK; g.fill(HELM); g.fillStyle = GOLD; g.fill(VISOR) }
  g.restore()
}
export function word(x: number, y: number, s: number, t: number, c = PAPER, al: 'left' | 'center' = 'left') {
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
    const a = within(t, 28.75, 30.55, 0.2, 0.2); side(0.6 * a, false, 1100); rise('I started to build.', 80, 880, t - 28.8, { s: 112, w: 820, a, sh: 20 }); rise('The real board, on a real road, June 2026', 84, 950, t - 29.4, { s: 42, w: 640, a, c: GOLD, sh: 14 })
    const c = span(t, 30.5, 30.9); if (c > 0) { shade(0.82 * c, '#07080a'); const z = 1 + 0.05 * span(t, 30.6, 33.2); g.save(); g.globalAlpha = c; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 50; g.beginPath(); g.roundRect(1010, 250, 830, 520, 14); g.fillStyle = '#111'; g.fill(); g.shadowColor = 'transparent'; g.clip(); g.translate(1425, 510); g.scale(z, z); g.drawImage(img.air, 22, 190, 1055, 515, -540, -264, 1080, 528); g.restore(); text('Photo: News On AIR, 31 July 2026', 1012, 812, { s: 26, w: 560, a: c, c: '#d6dae0' }) }
    const n = span(t, 30.6, 31); rise('KAAVAL AI', 80, 500, t - 30.65, { s: 146, w: 840, st: 108, a: n }); rise('with the Kanyakumari District Police', 88, 575, t - 31.6, { s: 46, w: 640, a: n, c: GOLD }); 
  } else {
    const desk = g.createRadialGradient(W / 2, 480, 100, W / 2, 540, 1250); desk.addColorStop(0, '#39414e'); desk.addColorStop(1, '#12151b'); g.fillStyle = desk; g.fillRect(0, 0, W, H)
  }
  // the papers
  
  if (t > 32.85) { if (t < 33.2) shade(span(t, 32.85, 33.2), '#262c36')
    const push = 1 + 0.02 * span(t, 33, 34.6); g.save(); g.translate(W / 2, H / 2); g.scale(push, push); g.translate(-W / 2, -H / 2)
    PRESS.forEach(([key, x, y, w, rot, head, from], i) => paper(img[key], x, y, w, rot, span(t, 32.9 + i * 0.17, 33.55 + i * 0.17), span(t, 39.0 + i * 0.02, 39.6 + i * 0.02), i + 1, [head, from], 480)); g.restore() }
  // the two counts
  const c = within(t, 33.0, 34.7, 0.2, 0.2)
  if (c > 0) { g.save(); g.globalAlpha = c; panel(60, 838, 1800, 176, 18, 'rgba(12,14,18,0.93)'); g.restore(); const k = out(span(t, 33.1, 34.2)); text(Math.round(13 * k) + '+', 120, 972, { s: 136, w: 840, st: 112, c: GOLD, a: c }); text('news features', 440, 950, { s: 62, w: 760, a: c }); text(Math.round(10 * k) + '+', 1000, 972, { s: 136, w: 840, st: 112, c: GOLD, a: c }); text('TV channels', 1340, 950, { s: 62, w: 760, a: c }) }
  // this is me
  const me = smooth(span(t, 39.25, 39.65))
  if (me > 0) { g.save(); g.globalAlpha = me; const k = io(span(t, 39.3, 42.4)), P = photo(lerp(690, 650, k), lerp(480, 490, k), lerp(1.02, 1.36, k)); g.restore(); vignette(0.6 * me); side(0.85 * me, false, 900)
    const e = me, [u, v] = P(893, 330), ln = out(span(t, 39.75, 40.15)); g.strokeStyle = col(GOLD, e); g.lineWidth = 7; g.beginPath(); g.moveTo(u + 170, v - 150); g.lineTo(lerp(u + 170, u + 84, ln), lerp(v - 150, v - 66, ln)); g.stroke(); const tk = e * span(t, 39.9, 40.1); g.save(); g.translate(u + 120, v - 225); g.scale(1.9, 1.9); tag('This is me', 0, 0, tk); g.restore()
    rise('Sakthivel R', 80, 720, t - 39.75, { s: 116, w: 840, st: 108, a: me, sh: 20 }); rise('Recognised by Dr R. Stalin IPS', 84, 800, t - 40.5, { s: 50, w: 720, a: me, c: GOLD, sh: 14 }); rise('Superintendent of Police, Kanyakumari', 84, 862, t - 40.8, { s: 40, w: 600, a: me, sh: 14 }) }
  const sk = within(t, 30.9, 42.5, 0.3, 0.2) * (1 - c); g.fillStyle = col('#07080a', 0.8 * sk); g.fillRect(0, 1006, W, 74)
  source('Kaaval AI: earlier student team project with Kanyakumari District Police, June 2026. TRAZEAI is separate, new work.', sk)
  shade(smooth(span(t, 42.2, 42.5)), '#07080a')
}

/* ---------------------------------------- not only an idea: it already works */
/** Our animated street: one normal camera sees the whole road, and the LED board tells the rider. */
function works(r: number) {
  const { from: f, to: e, lines: l } = at0('real'), c0 = l[2][0], c1 = c0 + 1.35, A = io(span(r, c0 - 0.7, c0 + 0.25)), B = io(span(r, c1 - 0.35, c1 + 0.55)), q = span(r, f, e)
  const from = mix3(mix3([4 - 2 * q, -66 + 10 * q, 17], [-4.6, -23.5, 5.2], A), [0.6, -36, 3.6], B), to = mix3(mix3([-4, -8, 2.5], [-9.6, -11, 4.6], A), [-5.6, -15, 3.5], B)
  begin(r, DAY, from, to, 1250); shot.reach = 60; shot.focus = [-4, -20, 0]
  const ry = lerp(-58, -20.5, 1 - Math.pow(1 - span(r, f, c1 + 0.2), 1.5)), bad = r > c1 + 0.2
  traffic(r, { c: [0, -20, 0], r: 85, gap: 34, hold: (x, y, d) => d === 1 && x < 0 && y > -80 && y < 12 })
  for (const [id, x, y, hs] of [[41, -8.2, ry - 2.6, [1]], [77, -2.2, ry + 5, [1, 1]], [52, -5.2, ry, [0]]] as const) bikeOf(id, x, y, 0, hs as any)
  // what the one camera sees: the whole width of the road
  const see = smooth(span(r, c0 + 0.1, c0 + 0.5)) * (1 - 0.45 * B), ap = KIT.cam, b: V3[] = [[-9.5, -40, 0.05], [-0.7, -40, 0.05], [-0.7, -17, 0.05], [-9.5, -17, 0.05]]
  if (see > 0) { for (let i = 0; i < 4; i++) shot.faces.push({ p: [ap, b[i], b[(i + 1) % 4]], c: [[1, 0.78, 0.15, 0.4 * see], [1, 0.78, 0.15, 0.05 * see], [1, 0.78, 0.15, 0.05 * see]] }); shot.faces.push({ p: b, c: b.map(() => [1, 0.78, 0.15, 0.2 * see]) as any }) }
  const m = bad ? LED.none : LED.idle; board(m, 1); shot.lamps.push(boardLight(m[1], 0.5))
  show(); vignette(0.4)
  const a = 1 - io(span(r, c0 - 0.5, c0)); shade(0.62 * a, '#07080a')
  rise('Not only an idea.', W / 2, 470, r - l[0][0], { s: 150, w: 840, st: 100, al: 'center', a }); rise('Already working on the road, in Kanyakumari.', W / 2, 590, r - l[1][0], { s: 66, w: 740, al: 'center', a, c: GOLD })
  // two big labels, each with a line to the real thing in the picture
  const label = (p3: V3, big: string, small: string, x: number, y: number, t: number) => {
    const k = out(span(r, t, t + 0.4)), P = at(p3); if (k <= 0) return
    font(78, 840); const w = g.measureText(big).width + 68; if (P) { g.strokeStyle = col(GOLD, k); g.lineWidth = 6; g.beginPath(); g.moveTo(P.u, P.v); g.lineTo(lerp(P.u, x + w / 2, k), lerp(P.v, y + 89, k)); g.stroke(); g.fillStyle = col(GOLD, k); g.beginPath(); g.arc(P.u, P.v, 11, 0, 7); g.fill() }
    panel(x, y, w, 178, 18, col('#14171c', 0.95 * k)); text(big, x + 34, y + 86, { s: 78, w: 840, a: k, c: GOLD }); text(small, x + 36, y + 146, { s: 38, w: 640, a: k })
  }
  label(KIT.cam, '1 normal camera', 'sees the whole road', 70, 70, c0 + 0.05); label([FACE[0] + 2.3, FACE[1], FACE[2] + 1.05], '1 LED board', 'tells the rider', 1290, 70, c1 + 0.3)
  const t = smooth(span(r, l[3][0] - 0.1, l[3][0] + 0.3)); if (t > 0) { const y = 785 + (1 - t) * 40; panel(375, y, 1170, 210, 18, col('#14171c', 0.95 * t)); text(String(Math.round(10 * out(span(r, l[3][0], l[3][0] + 0.7)))), 425, y + 168, { s: 190, w: 840, a: t, c: GOLD }); text('places in the district', 700, y + 106, { s: 70, w: 780, a: t }); text('News On AIR, 31 July 2026', 703, y + 164, { s: 36, w: 580, a: t, c: '#d6dae0' }) }
  g.fillStyle = col('#07080a', 0.8); g.fillRect(0, 1006, W, 74); source('Animation. The system on the road is Kaaval AI, an earlier student team project with Kanyakumari District Police.', 1)
  shade(1 - smooth(span(r, f, f + 0.45)), '#07080a'); shade(smooth(span(r, e - 0.35, e)), '#07080a')
}

/* ------------------------------------------------------------ 6. the name */
const SIGNS: [string, string][] = [['helmet', 'Helmet'], ['triple', 'Three on a bike'], ['phone', 'Phone'], ['wrong-side', 'Wrong side'], ['speed', 'Speed'], ['plate', 'Number plate'], ['crash', 'Crash'], ['documents', 'Insurance, FC'], ['board', 'LED board']]
/** One of the nine signs. The number plate is drawn here, the rest come from the website. */
export function sign(n: string, x: number, y: number, z: number, a = 1) {
  if (a <= 0) return
  g.save(); g.globalAlpha = a
  if (n === 'plate') { panel(x - z * 0.5, y - z * 0.3, z, z * 0.6, z * 0.08, '#ffffff'); g.strokeStyle = INK; g.lineWidth = z * 0.045; g.beginPath(); g.roundRect(x - z * 0.5, y - z * 0.3, z, z * 0.6, z * 0.08); g.stroke(); text('TN', x, y + z * 0.13, { s: z * 0.36, w: 820, al: 'center', c: INK }) }
  else g.drawImage(img['sign-' + n], x - z / 2, y - z / 2, z, z)
  g.restore()
}
function s7(t: number) {
  stage.clear([0.012, 0.014, 0.018])
  const lv = io(span(t, 51.2, 51.7)), mine = io(span(t, 44.6, 45.2)), gone = io(span(t, 46.1, 46.7)), up = io(span(t, 49.9, 50.4))
  const wash = out(span(t, 44.7, 45.7)); if (wash > 0) { g.fillStyle = INK; g.beginPath(); g.arc(lerp(1400, W / 2, gone), 420, 2100 * wash, 0, 7); g.fill() }
  const gx = lerp(1400, W / 2, gone), gl = g.createRadialGradient(gx, 400, 0, gx, 400, 760); gl.addColorStop(0, col(GOLD, 0.2 * mine)); gl.addColorStop(1, col(GOLD, 0)); g.fillStyle = gl; g.fillRect(0, 0, W, H)
  // the earlier team project, in grey
  const ka = smooth(span(t, 42.45, 42.8)) * (1 - gone), kx = lerp(W / 2, 470, mine) - gone * 500
  if (ka > 0) { g.save(); g.globalAlpha = ka; panel(kx - 350, 210, 700, 640, 22, '#252a32', '#4a515d'); g.filter = 'grayscale(1)'; g.drawImage(img['sign-helmet'], kx - 100, 260, 200, 200); g.filter = 'none'; g.restore(); text('KAAVAL AI', kx, 560, { s: 84, w: 820, st: 108, al: 'center', a: ka, c: '#c3c9d2' }); rise('Team project', kx, 650, t - 43.0, { s: 50, w: 680, al: 'center', a: ka, c: '#c3c9d2' }); rise('June 2026', kx, 714, t - 43.2, { s: 42, w: 580, al: 'center', a: ka, c: '#9aa3af' }); rise('Started with helmets', kx, 776, t - 43.7, { s: 42, w: 580, al: 'center', a: ka, c: '#9aa3af' }) }
  const k = span(t, 44.65, 45.6), s = lerp(142, 200, gone), tot = s + 44 + 918, x = lerp(982, W / 2 - tot / 2, gone), y = lerp(lerp(330, 190, gone), 120, up) - lv * 60, sz = lerp(124, 176, gone)
  if (k > 0) { logo(x, y, s, k, 1 - lv); g.globalAlpha = 1 - lv; word(x + s + 44, y + s * 0.82, sz, t - 44.95); g.globalAlpha = 1 }
  rise('This one is mine.', 1400, 650, t - 45.3, { s: 64, w: 760, al: 'center', a: 1 - gone, c: GOLD })
  const by = y + s + 120, a = 1 - lv; rise('Designed and built alone by Sakthivel R', W / 2, by, t - 46.5, { s: 68, w: 800, al: 'center', a, c: GOLD })
  SIGNS.forEach(([n, name], i) => {
    const q = back(span(t, 50.1 + i * 0.05, 50.5 + i * 0.05)); if (q <= 0) return
    const cx = 152 + i * 202, cy = 780 + (1 - q) * 120 + lv * 60 * (1 + i * 0.1), z = 150 * q, al = clamp(q) * (1 - lv)
    sign(n, cx, cy, z, al); text(name, cx, 905, { s: 25, w: 660, al: 'center', a: al })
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
  const c = span(t, 41.2, 41.4) * (1 - span(t, 43.35, 43.6)); text(`About ₹${Math.round(44 * out(span(t, 41.2, 41.6)))},000 for one road`, W / 2, 300, { s: 92, w: 820, al: 'center', a: c })
  // what is new, on top for the whole scene
  const nv = smooth(span(t, 37.35, 37.8)) * (1 - span(t, 43.35, 43.6)), ny = 46 - (1 - nv) * 60
  if (nv > 0) { panel(110, ny, 1700, 112, 20, col('#14171c', 0.92 * nv), col(GOLD, nv)); panel(128, ny + 18, 330, 76, 12, col(GOLD, nv)); text('Our novelty', 293, ny + 70, { s: 46, w: 820, al: 'center', a: nv, c: INK }); text('One normal camera does nine checks, and tells the rider right there.', 490, ny + 69, { s: 37, w: 720, a: nv }) }
  source('Online prices, December 2026. Parts only: pole, power, internet and fitting are extra.', within(t, 37.5, 43.6))
  shade(1 - span(t, 37.2, 37.5), '#0c0e12'); shade(span(t, 43.4, 43.62), '#04060a')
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
  L('One evening, at one junction.', 51.4, 53.2); L('He has a helmet.', 53.45, 54.5); L('His daughter does not.', 54.65, 56.05, GOLD)
  L('The goal is this moment. Not the fine.', 59.2, 60.7)
  shade(1 - smooth(span(t, 51.2, 51.75)), '#000'); shade(smooth(span(t, 61.45, 61.85)), '#07080a')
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
type Id = keyof typeof timing
export const at0 = (id: Id) => timing[id] as { from: number; to: number; lines: [number, number][] }
const LENGTH = at0('home').to
/** Runs an older scene: the moments of its own clock that belong to the scene's start, its lines and its end. */
const old = (id: Id, draw: (t: number) => void, start: number, lines: number[], end: number, extra: [line: number, after: number, old: number][] = []) => {
  const s = at0(id), k: [number, number][] = [[s.from, start], ...s.lines.map((l, i): [number, number] => [l[0], lines[i]]), ...extra.map(([l, a, o]): [number, number] => [s.lines[l][0] + a, o]), [s.to, end]]
  k.sort((a, b) => a[0] - b[0]); return (r: number) => draw(warp(r, k))
}
const SCENES: [id: Id, draw: (r: number) => void, fade: number][] = [
  ['deaths', old('deaths', s1, 0, [0.15, 6.05], 8.1), 0], ['cost', old('cost', s5, 8.1, [8.3, 11.45, 14.6, 16.3, 18.05], 20.35), 0.5],
  ['proof', old('proof', s2, 28.6, [28.75, 30.6, 39.5], 42.5, [[2, -0.551, 34.65], [2, -0.55, 38.95]]), 0.5],
  ['real', works, 0],
  ['name', old('name', s7, 42.45, [42.6, 44.85, 49.9], 51.7, [[1, 1.0, 45.9]]), 0],
  ['parts', old('parts', s8, 37.1, [37.2, 41.15], 43.62), 0],
  ['idea', idea, 0.5], ['helmet', helmet, 0.4], ['three', three, 0.4], ['phone', phone, 0.4], ['wrong', wrong, 0.4], ['speed', speed, 0.4], ['plate', plate, 0.4], ['crash', crash, 0.4], ['papers', papers, 0.6],
  ['board', old('board', s11, 51.2, [51.35, 53.45, 54.65, 56.1, 57.3, 58.6], 61.85), 0.5], ['home', old('home', s15, 66.1, [66.7, 67.85], 69.6), 0],
]
let last: CanvasRenderingContext2D
function render(r: number) {
  if (!stage) return
  const clear = () => { clearState(); g.clearRect(0, 0, W, H) }
  let i = SCENES.length - 1; while (i && r < at0(SCENES[i][0]).from) i--
  const [id, draw, fade] = SCENES[i], start = at0(id).from, left = fade ? 1 - smooth(span(r, start, start + fade)) : 0
  if (left > 0) { // keep the scene before, to melt it into this one
    stage.clear([0, 0, 0]); clear(); SCENES[i - 1][1](start - 0.001)
    last ??= Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d')!
    for (const id of ['street', 'top']) last.drawImage(document.getElementById(id) as HTMLCanvasElement, 0, 0, W, H)
  }
  clear(); draw(r)
  if (left > 0) { clearState(); g.globalAlpha = left; g.drawImage(last.canvas, 0, 0); g.globalAlpha = 1 }
  clearState(); navBar(r)
}
/** Draws second r and waits until the pictures of the screen recordings it needs are there. */
async function settle(r: number) { for (let k = 0; k < 4; k++) { want.clear(); render(r); if (!want.size) return; await recordings() } }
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
  const names = ['award.jpg', 'tender.jpg', 'air.jpg', ...[1, 2, 3, 6, 7, 8, 9, 10, 12].map((n) => `clip-${n}.jpg`), ...SIGNS.filter(([n]) => n !== 'plate').map(([n]) => `sign-${n}.svg`), ...['frame-1', 'frame-3', 'found', 'follow', 'cut', 'heads'].map((n) => `flow-${n}.webp`)]
  await Promise.all([...names.map(async (n) => { const i = new Image(); i.src = 'assets/' + n; await i.decode(); img[n.replace(/\.\w+$/, '')] = i }), ...[500, 600, 700, 800].map((w) => document.fonts.load(`${w} 60px Archivo`, '₹A1'))])
  await document.fonts.ready
  g = (document.getElementById('top') as HTMLCanvasElement).getContext('2d')!
  const s = new Stage(document.getElementById('street') as HTMLCanvasElement, 'TN 74 •• 3597')
  stage = s; dots('all', 88070, '88,070', 470, 60, 0, 0.6718)
}
declare const gsap: any
const w = window as any
w.film = { render, settle, load, LENGTH }
