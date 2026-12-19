/**
 * The street: a two-way road in a Tamil Nadu town, with a zebra crossing, an LED board on a
 * cantilever pole and a CCTV camera. Same metres and same road geometry as lib/scene.ts, so the
 * simulated camera and its detection boxes line up with what is drawn.
 */
import { createRng, type Rng } from '../../../web/src/lib/rng.ts'
import { BOARD, ROAD, SIM_CAMERA } from '../../../web/src/lib/scene.ts'
import { EMISSIVE, GLOSS, LEAF, MATTE, MeshBuilder, type MeshData } from './mesh.ts'
import type { V3 } from './math.ts'
import { bush, palm, shadeTree } from './models.ts'

export interface Chunk {
  mesh: MeshData
  y0: number
  y1: number
}

/** A printed rectangle: which picture, where its corners are (bottom-left first, anticlockwise). */
export interface Decal {
  art: DecalArt
  corners: [V3, V3, V3, V3]
}

export type DecalArt =
  | 'speed40'
  | 'crossing'
  | 'school'
  | 'helmet'
  | 'slow'
  | 'plateHero'
  | 'shop0'
  | 'shop1'
  | 'shop2'
  | 'shop3'
  | 'shop4'
  | 'shop5'
  | 'shop6'
  | 'shop7'
  | 'schoolName'
  | 'busStop'

export interface World {
  /** Flat surfaces that receive shadows but cast none. */
  ground: MeshData
  /** Paint on the road, drawn over the ground. */
  markings: MeshData
  /** Everything that stands up, split along the road so off-screen parts can be skipped. */
  chunks: Chunk[]
  decals: Decal[]
}

const CHUNK = 36
const Y0 = -140
const Y1 = 430
const KERB = 0.15

const WALLS = ['#f7b6a6', '#a9dcc9', '#9fd0ee', '#f4eee2', '#c9b8ea', '#f6d38a', '#f29a86', '#b7e0a4', '#f3c1d6', '#8fc7c4']
const TRIMS = ['#ffffff', '#fff6dc', '#e8f3ff', '#ffffff']
const FRAMES = ['#2f6f8f', '#8a3b3b', '#2d7a5d', '#6a4b8a', '#3f4c63', '#b0562e']
const SHUTTERS = ['#3c78b4', '#4b8f6a', '#8d97a3', '#b5533f', '#5b6b8c']
const AWNINGS: [string, string][] = [
  ['#e3503e', '#fff4e6'],
  ['#1f6fd0', '#ffffff'],
  ['#1b8f63', '#fff8e1'],
  ['#f2a516', '#ffffff'],
]
const SHOPS: DecalArt[] = ['shop0', 'shop1', 'shop2', 'shop3', 'shop4', 'shop5', 'shop6', 'shop7']

/* ------------------------------------------------------------------- houses */

interface HouseSpec {
  /** Width along the road. */
  w: number
  depth: number
  floors: number
  shop: number | null
}

/**
 * One house. Local frame: x = 0 is the front wall and the road lies towards -x, the house runs
 * from y = 0 to w. `side` is +1 for the right of the road; left-hand houses are mirrored.
 */
function house(b: MeshBuilder, spec: HouseSpec, rng: Rng, sign: (art: DecalArt, y0: number, y1: number, z0: number, z1: number, x: number) => void) {
  const { w, depth, floors } = spec
  const FH = 3.15
  const wall = rng.pick(WALLS)
  const trim = rng.pick(TRIMS)
  const frame = rng.pick(FRAMES)
  const H = floors * FH + 0.35
  const base = KERB

  // body and plinth
  b.paint(wall)
  b.box(depth / 2, w / 2, base + H / 2, depth, w, H)
  b.paint('#b9b2ab')
  b.box(depth / 2, w / 2, base + 0.2, depth + 0.08, w + 0.08, 0.4)

  // slab bands and parapet
  b.paint(trim)
  for (let f = 1; f <= floors; f++) b.box(depth / 2 - 0.06, w / 2, base + 0.35 + f * FH - 0.1, depth + 0.24, w + 0.2, 0.2)
  const roofZ = base + 0.35 + floors * FH
  b.paint(wall)
  b.box(0.06, w / 2, roofZ + 0.45, 0.14, w, 0.9)
  b.box(depth / 2, 0.07, roofZ + 0.45, depth, 0.14, 0.9)
  b.box(depth / 2, w - 0.07, roofZ + 0.45, depth, 0.14, 0.9)
  b.paint(trim)
  b.box(0.05, w / 2, roofZ + 0.94, 0.26, w + 0.12, 0.1)
  b.box(depth / 2, 0.07, roofZ + 0.94, depth, 0.26, 0.1)
  const fins = Math.max(3, Math.round(w / 1.1))
  for (let i = 0; i <= fins; i++) b.box(-0.03, 0.12 + (i / fins) * (w - 0.24), roofZ + 0.45, 0.12, 0.14, 0.86)

  // things on the roof
  if (floors > 1 || rng.chance(0.5)) {
    const ty = rng.range(1.4, w - 1.4)
    b.paint('#23262c')
    b.cylinder([depth * 0.35, ty, roofZ + 0.3], [depth * 0.35, ty, roofZ + 1.35], 0.58, 0.58, 14)
    b.ellipsoid([depth * 0.35, ty, roofZ + 1.35], [0.58, 0.58, 0.26], { nu: 14, nv: 4, el: [0, 90] })
    b.paint('#b9b2ab')
    b.box(depth * 0.35, ty, roofZ + 0.16, 1.3, 1.3, 0.32)
  }
  if (rng.chance(0.45)) {
    b.paint(wall)
    b.box(depth * 0.62, w * 0.5, roofZ + 1.2, 2.6, 2.4, 2.4)
    b.paint(trim)
    b.box(depth * 0.62, w * 0.5, roofZ + 2.46, 3.0, 2.8, 0.14)
  }
  if (rng.chance(0.5) && w > 6) {
    // washing on a line
    const x = 0.9
    b.paint('#8b8f97')
    b.box(x, 0.8, roofZ + 1.0, 0.05, 0.05, 2)
    b.box(x, w - 0.8, roofZ + 1.0, 0.05, 0.05, 2)
    b.box(x, w / 2, roofZ + 1.95, 0.02, w - 1.6, 0.02)
    let y = 1.2
    while (y < w - 1.6) {
      const ww = rng.range(0.4, 0.95)
      b.paint(rng.pick(['#e2458f', '#f4f1ea', '#2f7fd1', '#f2a516', '#19a37a', '#7a56c2']), LEAF)
      b.box(x, y + ww / 2, roofZ + 1.95 - rng.range(0.3, 0.55), 0.02, ww, rng.range(0.6, 1.05))
      y += ww + rng.range(0.12, 0.4)
    }
  }

  const window = (y: number, z: number, ww: number, hh: number) => {
    b.paint(frame)
    b.box(-0.03, y, z, 0.1, ww + 0.16, hh + 0.16)
    b.paint('#33475a', GLOSS)
    b.box(-0.06, y, z, 0.08, ww, hh)
    b.paint(frame)
    b.box(-0.1, y, z, 0.04, 0.06, hh)
    b.box(-0.1, y, z, 0.04, ww, 0.06)
    b.paint(trim)
    b.box(-0.28, y, z + hh / 2 + 0.2, 0.6, ww + 0.5, 0.08)
  }

  // ground floor
  if (spec.shop !== null) {
    const bays = w > 8 ? 2 : 1
    const bw = (w - 0.6) / bays
    for (let i = 0; i < bays; i++) {
      const y0 = 0.3 + i * bw
      const open = rng.chance(0.6)
      if (open) {
        b.paint('#3a3530')
        b.box(0.02, y0 + bw / 2, base + 1.35, 0.1, bw - 0.4, 2.1)
        b.paint('#6b5a49')
        b.box(-0.35, y0 + bw / 2, base + 0.72, 0.6, bw - 0.9, 0.9)
        for (let k = 0; k < 7; k++) {
          b.paint(rng.pick(['#f2a516', '#e3503e', '#2f7fd1', '#19a37a', '#f4f1ea', '#e2458f']))
          b.box(-0.05, y0 + 0.5 + (k / 6) * (bw - 1), base + 1.55 + (k % 2) * 0.42, 0.14, 0.34, 0.34)
        }
      } else {
        b.paint(rng.pick(SHUTTERS))
        b.box(0, y0 + bw / 2, base + 1.35, 0.1, bw - 0.4, 2.1)
        for (let k = 0; k < 8; k++) b.box(-0.06, y0 + bw / 2, base + 0.5 + k * 0.25, 0.04, bw - 0.4, 0.05)
      }
      // striped awning
      const [c0, c1] = rng.pick(AWNINGS)
      const n = Math.max(4, Math.round(bw / 0.5))
      for (let k = 0; k < n; k++) {
        const a = y0 + 0.1 + (k / n) * (bw - 0.2)
        const c = y0 + 0.1 + ((k + 1) / n) * (bw - 0.2)
        b.paint(k % 2 ? c0 : c1)
        b.poly([[-1.35, c, base + 2.28], [-1.35, a, base + 2.28], [-0.02, a, base + 2.66], [-0.02, c, base + 2.66]])
        b.poly([[-1.35, a, base + 2.28], [-1.35, c, base + 2.28], [-1.35, c, base + 2.06], [-1.35, a, base + 2.06]])
      }
      b.paint('#2c3038')
      b.box(-0.12, y0 + bw / 2, base + 3.12, 0.2, bw - 0.1, 0.82)
      sign(SHOPS[(spec.shop + i) % SHOPS.length], y0 + 0.1, y0 + bw - 0.1, base + 2.74, base + 3.5, -0.235)
    }
  } else {
    const door = rng.range(1.2, w - 1.2)
    b.paint(frame)
    b.box(-0.04, door, base + 1.35, 0.12, 1.15, 2.15)
    b.paint('#7a4a2c')
    b.box(-0.08, door, base + 1.32, 0.1, 0.95, 2.0)
    b.paint('#b9b2ab')
    b.box(-0.35, door, base + 0.12, 0.7, 1.6, 0.24)
    for (const y of [w * 0.22, w * 0.78]) if (Math.abs(y - door) > 1.3) window(y, base + 1.75, 1.15, 1.15)
  }

  // upper floors
  for (let f = 1; f < floors; f++) {
    const z = base + 0.35 + f * FH
    const balcony = rng.chance(0.62)
    if (balcony) {
      const by0 = w * 0.12
      const by1 = w * (rng.chance(0.5) ? 0.88 : 0.6)
      b.paint(trim)
      b.box(-0.55, (by0 + by1) / 2, z + 0.02, 1.1, by1 - by0, 0.16)
      b.paint(frame)
      b.box(-1.05, (by0 + by1) / 2, z + 1.02, 0.07, by1 - by0, 0.07)
      const bars = Math.round((by1 - by0) / 0.24)
      for (let i = 0; i <= bars; i++) b.box(-1.05, by0 + 0.03 + (i / bars) * (by1 - by0 - 0.06), z + 0.55, 0.035, 0.035, 0.9)
      for (const y of [by0 + 0.03, by1 - 0.03]) {
        b.box(-0.55, y, z + 1.02, 1.05, 0.06, 0.06)
        for (let i = 0; i < 4; i++) b.box(-0.2 - i * 0.24, y, z + 0.55, 0.035, 0.035, 0.9)
      }
      const dy = (by0 + by1) / 2
      b.paint(frame)
      b.box(-0.03, dy, z + 1.15, 0.1, 1.1, 2.1)
      b.paint('#33475a', GLOSS)
      b.box(-0.06, dy, z + 1.2, 0.08, 0.86, 1.9)
      if (by1 - by0 > 4.6) window(by0 + 0.95, z + 1.45, 0.9, 1.1)
      if (by1 < w * 0.7) window(w * 0.82, z + 1.45, 1.0, 1.15)
      if (rng.chance(0.6)) {
        b.paint(rng.pick(['#e2458f', '#2f7fd1', '#f2a516', '#19a37a']), LEAF)
        b.box(-1.1, by0 + (by1 - by0) * rng.range(0.25, 0.75), z + 0.72, 0.03, rng.range(0.6, 1.2), 0.62)
      }
    } else {
      const n = w > 7.5 ? 3 : 2
      for (let i = 0; i < n; i++) window((w * (i + 0.5)) / n, z + 1.5, 1.1, 1.2)
    }
  }

  // side wall towards the camera: a couple of windows and a rain pipe
  b.paint('#8b8f97')
  b.box(0.5, -0.06, base + H / 2, 0.1, 0.1, H)
  for (let f = 0; f < floors; f++) {
    const z = base + 1.75 + f * FH
    for (const x of depth > 8 ? [depth * 0.3, depth * 0.68] : [depth * 0.5]) {
      b.paint(frame)
      b.box(x, -0.03, z, 1.0, 0.1, 1.1)
      b.paint('#33475a', GLOSS)
      b.box(x, -0.06, z, 0.84, 0.08, 0.94)
      b.paint(trim)
      b.box(x, -0.24, z + 0.74, 1.4, 0.5, 0.07)
    }
  }
}

/* -------------------------------------------------------------------- street */

function streetLight(b: MeshBuilder, x: number, y: number, towards: 1 | -1) {
  b.paint('#8f98a3')
  b.cylinder([x, y, 0], [x, y, 8.6], 0.1, 0.065, 8)
  b.tube([[x, y, 8.3], [x + towards * 0.5, y, 9.0], [x + towards * 2.3, y, 9.25]], 0.05, { seg: 6, caps: false })
  b.paint('#dfe4ea')
  b.rbox(x + towards * 2.6, y, 9.24, 0.95, 0.3, 0.12, 0.05)
  b.paint('#9aa3ad')
  b.rbox(x, y, 0.35, 0.34, 0.34, 0.7, 0.04, 1)
}

function roadSign(b: MeshBuilder, x: number, y: number, z: number, shape: 'disc' | 'square' | 'triangle', size: number) {
  b.paint('#a7afb8')
  b.cylinder([x, y + 0.06, 0], [x, y + 0.06, z + size * 0.4], 0.04, 0.04, 8)
  b.paint('#8c949e')
  if (shape === 'disc') b.cylinder([x, y + 0.03, z], [x, y - 0.0, z], size / 2 + 0.02, size / 2 + 0.02, 28)
  else if (shape === 'square') b.rbox(x, y + 0.015, z, size + 0.04, 0.03, size + 0.04, 0.012, 1)
}

/** White bullet camera in its housing. Local origin is the lens, looking along +y. */
export function cctvHousing(b: MeshBuilder) {
  b.paint('#f3f5f7', GLOSS)
  b.rbox(0, -0.32, 0, 0.2, 0.56, 0.19, 0.05, 3)
  b.paint('#dfe3e8', GLOSS)
  b.rbox(0, -0.27, 0.115, 0.25, 0.68, 0.035, 0.015, 2)
  b.paint('#15171c')
  b.cylinder([0, -0.06, -0.005], [0, -0.02, -0.005], 0.082, 0.082, 20)
  b.paint('#3c5f8f', GLOSS)
  b.ellipsoid([0, -0.022, -0.005], [0.05, 0.02, 0.05], { nu: 16, nv: 8 })
  b.paint('#e3242b', EMISSIVE)
  b.ellipsoid([0.06, -0.018, -0.06], [0.011, 0.008, 0.011], { nu: 8, nv: 6 })
  b.paint('#aab2bb')
  b.tube([[0, -0.34, -0.08], [0, -0.38, -0.26], [0, -0.48, -0.34]], 0.028, { seg: 8 })
}

function bench(b: MeshBuilder, x: number, y: number) {
  b.paint('#8a6a4a')
  b.rbox(x, y, 0.6, 0.45, 1.6, 0.07, 0.02, 1)
  b.paint('#6d757f')
  b.box(x, y - 0.6, 0.36, 0.36, 0.08, 0.44)
  b.box(x, y + 0.6, 0.36, 0.36, 0.08, 0.44)
}

/** Bus shelter on the left footpath. */
function busStop(b: MeshBuilder, x: number, y: number, sign: (art: DecalArt, c: Decal['corners']) => void) {
  const L = 5.4
  b.paint('#4d5763')
  for (const dy of [0.15, L - 0.15]) {
    b.box(x - 1.1, y + dy, 1.4, 0.09, 0.09, 2.6)
    b.box(x + 0.2, y + dy, 1.4, 0.07, 0.07, 2.6)
  }
  b.paint('#0f62c9', GLOSS)
  b.rbox(x - 0.4, y + L / 2, 2.78, 2.1, L + 0.5, 0.14, 0.05, 2)
  b.paint('#cfe3ea', GLOSS)
  b.box(x - 1.1, y + L / 2, 1.55, 0.04, L - 0.4, 1.7)
  bench(b, x - 0.72, y + L * 0.36)
  bench(b, x - 0.72, y + L * 0.72)
  b.paint('#0f62c9')
  b.box(x - 0.4, y - 0.27, 2.78, 2.0, 0.04, 0.42)
  sign('busStop', [[x - 1.36, y - 0.3, 2.58], [x + 0.56, y - 0.3, 2.58], [x + 0.56, y - 0.3, 2.98], [x - 1.36, y - 0.3, 2.98]])
}

/** Roadside tea stall with a striped awning. */
function teaStall(b: MeshBuilder, x: number, y: number) {
  b.paint('#2f8f8a')
  b.box(x, y, 0.72, 1.7, 2.3, 0.95)
  b.paint('#f4eee2')
  b.box(x, y, 1.22, 1.9, 2.5, 0.07)
  b.paint('#8a6a4a')
  for (const dx of [-0.85, 0.85]) for (const dy of [-1.15, 1.15]) b.box(x + dx, y + dy, 1.35, 0.06, 0.06, 2.4)
  for (let k = 0; k < 8; k++) {
    b.paint(k % 2 ? '#e3503e' : '#fff4e6')
    const a = y - 1.5 + k * 0.375
    b.poly([[x + 1.45, a + 0.375, 2.2], [x - 1.1, a + 0.375, 2.72], [x - 1.1, a, 2.72], [x + 1.45, a, 2.2]])
    b.poly([[x - 1.1, a + 0.375, 2.7], [x + 1.45, a + 0.375, 2.18], [x + 1.45, a, 2.18], [x - 1.1, a, 2.7]])
    b.poly([[x + 1.45, a, 2.0], [x + 1.45, a + 0.375, 2.0], [x + 1.45, a + 0.375, 2.2], [x + 1.45, a, 2.2]])
  }
  b.paint('#c9ccd2', GLOSS)
  b.cylinder([x + 0.2, y - 0.5, 1.26], [x + 0.2, y - 0.5, 1.62], 0.16, 0.14, 14)
  b.cylinder([x + 0.2, y + 0.1, 1.26], [x + 0.2, y + 0.1, 1.5], 0.13, 0.13, 14)
  for (let i = 0; i < 5; i++) {
    b.paint(['#f2a516', '#e2458f', '#2f7fd1', '#f2a516', '#19a37a'][i])
    b.cylinder([x - 0.3, y - 0.8 + i * 0.4, 1.26], [x - 0.3, y - 0.8 + i * 0.4, 1.52], 0.09, 0.09, 10)
  }
  bench(b, x + 1.5, y - 2.2)
}

/** Low school building set back from the road, behind its compound wall. */
function school(b: MeshBuilder, x: number, y: number, sign: (art: DecalArt, c: Decal['corners']) => void) {
  const L = 30
  const D = 9
  b.paint('#fff1c9')
  b.box(x, y, 2.0, L, D, 3.9)
  b.paint('#b5533f')
  b.box(x, y, 0.4, L + 0.1, D + 0.1, 0.8)
  // tiled roof
  b.paint('#c75f45')
  const z = 3.95
  const r = 1.9
  const o = 0.9
  b.poly([[x - L / 2 - o, y - D / 2 - o, z], [x + L / 2 + o, y - D / 2 - o, z], [x + L / 2 - 1, y, z + r], [x - L / 2 + 1, y, z + r]])
  b.poly([[x + L / 2 + o, y + D / 2 + o, z], [x - L / 2 - o, y + D / 2 + o, z], [x - L / 2 + 1, y, z + r], [x + L / 2 - 1, y, z + r]])
  b.poly([[x + L / 2 + o, y - D / 2 - o, z], [x + L / 2 + o, y + D / 2 + o, z], [x + L / 2 - 1, y, z + r]])
  b.poly([[x - L / 2 - o, y + D / 2 + o, z], [x - L / 2 - o, y - D / 2 - o, z], [x - L / 2 + 1, y, z + r]])
  // verandah posts, doors and windows on the side facing the camera
  for (let i = 0; i <= 10; i++) {
    b.paint('#ffffff')
    b.box(x - L / 2 + 0.3 + (i / 10) * (L - 0.6), y - D / 2 - 0.75, 2.0, 0.24, 0.24, 3.9)
  }
  for (let i = 0; i < 10; i++) {
    b.paint(i % 3 === 1 ? '#8a3b3b' : '#2f6f8f')
    const cx = x - L / 2 + 1.8 + i * ((L - 3) / 10)
    if (i % 3 === 1) b.box(cx, y - D / 2 - 0.02, 1.5, 1.1, 0.1, 2.4)
    else b.box(cx, y - D / 2 - 0.02, 2.0, 1.5, 0.1, 1.2)
  }
  b.paint('#0f62c9')
  b.box(x + L * 0.22, y - D / 2 - 0.95, 3.95, 8.4, 0.1, 1.0)
  sign('schoolName', [[x + L * 0.22 - 4.1, y - D / 2 - 1.01, 3.5], [x + L * 0.22 + 4.1, y - D / 2 - 1.01, 3.5], [x + L * 0.22 + 4.1, y - D / 2 - 1.01, 4.4], [x + L * 0.22 - 4.1, y - D / 2 - 1.01, 4.4]])
}

/** Concrete overhead water tank, the landmark of almost every Tamil Nadu town. */
function waterTank(b: MeshBuilder, x: number, y: number, h: number) {
  b.paint('#e9e2d4')
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    b.cylinder([x + Math.cos(a) * 3, y + Math.sin(a) * 3, 0], [x + Math.cos(a) * 3, y + Math.sin(a) * 3, h - 5], 0.28, 0.28, 8)
  }
  for (const z of [h * 0.26, h * 0.5]) b.cylinder([x, y, z], [x, y, z + 0.35], 3.35, 3.35, 22)
  b.paint('#f4eee2')
  b.loft('z', [{ at: [x, y, h - 5.2], a: 3.2, b: 3.2 }, { at: [x, y, h - 4], a: 4.6, b: 4.6 }, { at: [x, y, h - 1.2], a: 4.7, b: 4.7 }, { at: [x, y, h], a: 3.2, b: 3.2 }, { at: [x, y, h + 0.5], a: 0.8, b: 0.8 }], { seg: 26, sub: 2, caps: ['flat', 'round'] })
  b.paint('#1f6fd0')
  b.cylinder([x, y, h - 3.2], [x, y, h - 2.2], 4.76, 4.76, 26)
}

/* --------------------------------------------------------------------- build */

export function buildWorld(): World {
  const rng = createRng(74)
  const rnd = () => rng.next()
  const ground = new MeshBuilder()
  const markings = new MeshBuilder()
  const decals: Decal[] = []
  const builders = new Map<number, MeshBuilder>()
  const at = (y: number) => {
    const i = Math.floor((y - Y0) / CHUNK)
    let b = builders.get(i)
    if (!b) builders.set(i, (b = new MeshBuilder()))
    return b
  }

  /* ------------------------------------------------------------- surfaces */

  for (let y = Y0; y < Y1; y += 30) {
    const y1 = Math.min(Y1, y + 30)
    ground.paint('#a9c46c')
    ground.ground(-170, -10.6, y, y1, -0.02)
    ground.paint('#d9c9a4')
    ground.ground(10.6, 170, y, y1, -0.02)
    ground.paint('#626874')
    ground.ground(ROAD.leftOuter, ROAD.leftInner, y, y1)
    ground.ground(ROAD.rightInner, ROAD.rightOuter, y, y1)
  }
  // the median is flush at the crossing
  ground.paint('#626874')
  ground.ground(-0.61, 0.61, 14.2, 21.8, 0)
  // worn wheel tracks and a patch or two, so the road is not one flat colour
  ground.paint('#5e6470')
  for (const x of [-5.85, -2.35, 2.35, 5.85]) for (const dx of [-0.75, 0.75]) ground.ground(x + dx - 0.22, x + dx + 0.22, Y0, Y1, 0.004)
  ground.paint('#595f6b')
  ground.ground(1.1, 3.2, 33, 37.5, 0.006)
  ground.ground(-3.4, -1.3, 47, 50, 0.006)

  // a trodden path and dry patches on the open ground to the left
  ground.paint('#d8c48f')
  ground.ground(-13.6, -10.6, Y0, Y1, -0.012)
  ground.paint('#bccf7b')
  for (let i = 0; i < 46; i++) {
    const y = rng.range(Y0, 300)
    const x = rng.range(-90, -16)
    const r = rng.range(2, 8)
    ground.poly(Array.from({ length: 9 }, (_, k) => [x + Math.cos((k / 9) * Math.PI * 2) * r * 1.5, y + Math.sin((k / 9) * Math.PI * 2) * r, -0.008] as V3))
  }

  /* --------------------------------------------------- footpaths and kerbs */

  const GAP: [number, number] = [15.2, 20.8]
  for (const s of [-1, 1] as const) {
    const x0 = s * 7.75
    const x1 = s * 10.6
    const lo = Math.min(x0, x1)
    const hi = Math.max(x0, x1)
    // paving slabs
    for (let y = Y0; y < 190; y += 1.5) {
      const ramp = y >= GAP[0] - 0.2 && y < GAP[1]
      for (let k = 0; k < 2; k++) {
        const a = lo + (k * (hi - lo)) / 2
        const c = lo + ((k + 1) * (hi - lo)) / 2
        const tone = ['#d6d2cb', '#cfcac3', '#dcd8d1', '#c9c5be'][Math.floor(rnd() * 4)]
        ground.paint(tone)
        const z = ramp ? 0.02 : KERB
        ground.ground(a + 0.015, c - 0.015, y + 0.015, y + 1.485, z)
      }
    }
    ground.paint('#b3aea7')
    ground.ground(lo, hi, Y0, GAP[0], KERB - 0.008)
    ground.ground(lo, hi, GAP[1], Y1, KERB - 0.008)
    ground.ground(lo, hi, GAP[0], GAP[1], 0.012)
    ground.paint('#cfcac3')
    ground.ground(lo, hi, 190, Y1, KERB)
    // tactile paving where people wait to cross
    ground.paint('#ffc629')
    ground.ground(s === -1 ? -8.5 : 7.8, s === -1 ? -7.8 : 8.5, 16, 20, 0.026)
    for (let y = 16.2; y < 20; y += 0.4)
      for (let k = 0; k < 2; k++) {
        ground.paint('#e0a800')
        ground.ground(s * (7.95 + k * 0.3) - 0.07, s * (7.95 + k * 0.3) + 0.07, y - 0.07, y + 0.07, 0.034)
      }
  }

  const kerb = (x: number, w: number, y0: number, y1: number, h = KERB) => {
    const step = (y: number) => (y > 150 ? 4 : 1)
    let i = Math.round(y0)
    for (let y = y0; y < y1; ) {
      const e = Math.min(y1, y + step(y))
      at(y).paint(i % 2 ? '#2a2d34' : '#ffc629')
      at(y).box(x, (y + e) / 2, h / 2 + 0.01, w, e - y, h + 0.02)
      y = e
      i++
    }
  }
  for (const x of [-7.68, 7.68]) {
    kerb(x, 0.17, Y0, GAP[0], KERB + 0.02)
    kerb(x, 0.17, GAP[1], 250, KERB + 0.02)
  }
  for (const x of [-0.52, 0.52]) {
    kerb(x, 0.16, Y0, 14.2, 0.22)
    kerb(x, 0.16, 21.8, 250, 0.22)
  }
  // planted median
  for (let y = Y0; y < 250; y += 6) {
    const y1 = Math.min(y + 6, 250)
    const clip = (a: number, c: number) => {
      if (c <= a) return
      at(a).paint('#6f9b4a')
      at(a).box(0, (a + c) / 2, 0.1, 0.9, c - a, 0.22)
    }
    clip(y, Math.min(y1, 14.2))
    clip(Math.max(y, 21.8), y1)
  }
  for (let y = Y0 + 1; y < 190; y += 2.1) {
    if (y > 12.6 && y < 23.2) continue
    bush(at(y), 0, y, rnd)
  }

  /* ------------------------------------------------------------- markings */

  const white = '#f6f7f4'
  const Z = 0.012
  const stripe = (x0: number, x1: number, y0: number, y1: number) => markings.paint(white).ground(x0, x1, y0, y1, Z)
  for (const x of [ROAD.leftOuter + 0.18, ROAD.rightOuter - 0.3]) for (let y = Y0; y < 400; y += 40) stripe(x, x + 0.12, y, y + 40)
  for (const x of [-0.92, 0.8]) {
    for (let y = Y0; y < 14; y += 22) stripe(x, x + 0.12, y, Math.min(14.3, y + 22))
    for (let y = 21.7; y < 400; y += 40) stripe(x, x + 0.12, y, y + 40)
  }
  for (const x of [-4.1, 4.1])
    for (let y = Math.ceil(Y0 / ROAD.dashCycle) * ROAD.dashCycle; y < 300; y += ROAD.dashCycle) {
      if (y + ROAD.dashLen > 12 && y < 23) continue
      stripe(x - 0.075, x + 0.075, y, y + ROAD.dashLen)
    }
  stripe(ROAD.leftOuter + 0.2, ROAD.leftInner, ROAD.stopLeftY - 0.35, ROAD.stopLeftY)
  stripe(ROAD.rightInner, ROAD.rightOuter - 0.2, ROAD.stopRightY, ROAD.stopRightY + 0.35)
  for (let x = -7.35; x < 7.4; x += 1) stripe(x, x + 0.52, ROAD.zebraY0, ROAD.zebraY1)
  const roadText = (art: DecalArt, x: number, y: number, w: number, l: number) =>
    decals.push({ art, corners: [[x - w / 2, y, 0.02], [x + w / 2, y, 0.02], [x + w / 2, y + l, 0.02], [x - w / 2, y + l, 0.02]] })
  for (const x of [-5.85, -2.35]) {
    roadText('slow', x, -16, 2.0, 4.2)
    roadText('slow', x, -92, 2.0, 4.2)
  }

  /* --------------------------------------------------------- right: houses */

  const facing = (x: number, s: 1 | -1, oy: number) => (art: DecalArt, y0: number, y1: number, z0: number, z1: number, dx: number) => {
    const X = x + s * dx
    // seen from the road, "left" is the far end on the right-hand side and the near end on the left
    const a = s === 1 ? y1 : y0
    const c = s === 1 ? y0 : y1
    decals.push({ art, corners: [[X, oy + a, z0], [X, oy + c, z0], [X, oy + c, z1], [X, oy + a, z1]] })
  }
  let shopNo = 0
  const row = (from: number, to: number, s: 1 | -1, skip: (y: number, w: number) => boolean, tall: (y: number) => number) => {
    let y = from
    while (y < to) {
      const w = rng.range(6.4, 10.5)
      if (skip(y, w)) {
        y += 2
        continue
      }
      const shop = rng.chance(0.66) ? shopNo++ : null
      const spec: HouseSpec = { w, depth: rng.range(8, 12), floors: tall(y), shop }
      const x = 10.9
      const b = at(y + w / 2)
      b.at({ x: s * x, y, s: [s, 1, 1] }, () => house(b, spec, rng, facing(s * x, s, y)))
      y += w + (rng.chance(0.35) ? rng.range(1.2, 2.4) : 0.12)
    }
  }
  const tall = () => rng.weighted([[1, 2], [2, 5], [3, 3]] as const)
  row(-130, 8, 1, () => false, tall)
  row(27.5, 235, 1, (y, w) => y + w > 63 && y < 70, (y) => (y < 60 ? rng.int(2, 3) : tall()))
  // further houses on the left, beyond the open ground
  row(112, 235, -1, () => false, () => rng.int(1, 2))

  /* ------------------------------------------------- trees, lamps, fixtures */

  const tree = (x: number, y: number, size: number) => at(y).at({ x, y, rz: rng.range(0, 6) }, () => shadeTree(at(y), size, rnd))
  const coconut = (x: number, y: number, h: number, lean: number) => at(y).at({ x, y }, () => palm(at(y), h, lean, rng.range(-0.6, 0.6), rnd))

  // right of the road, between the footpath and the houses
  for (const [y, h, lean] of [[24.6, 9.4, 0.8], [47, 10.8, -1.2], [66.5, 12.4, 1.5], [69.5, 10, -0.9], [96, 11, -0.8], [128, 12, 1.2], [171, 12, -1], [-24, 9.5, 1], [-66, 10.5, -1.2]] as const) coconut(12, y, h, lean)
  for (const [y, size] of [[34, 4.6], [58.5, 5.2], [82, 4.8], [110, 5.4], [146, 5]] as const) {
    at(y).paint('#8c6f55')
    at(y).box(9.9, y, KERB + 0.04, 1.2, 1.2, 0.1)
    at(y).at({ x: 9.9, y }, () => shadeTree(at(y), size, rnd))
  }
  // left of the road: open ground with trees behind it. From the rider's height they stay low on
  // the horizon, which leaves clear sky above.
  const low = (x: number, y: number, size: number) => (x < -8.4 - 0.22 * y && y > 20 ? Math.min(size, 1.75 + 0.044 * y) : size)
  for (const [x, y, size] of [[-17, 68, 5.6], [-21, 84, 6], [-16.5, 97, 6], [-31, 74, 6.4], [-36, 92, 6.6], [-58, 88, 6.8], [-66, 78, 6], [-78, 96, 7], [-88, 84, 6.4], [-29, 112, 7], [-47, 118, 7.4], [-70, 122, 7.2], [-96, 112, 7.4], [-112, 98, 7], [-19, -52, 6], [-27, -78, 7], [-18, -104, 6.5]] as const) tree(x, y, low(x, y, size))
  for (const [x, y, h, lean] of [[-14.6, 80, 8.6, 0.8], [-19.5, 106, 10, -1.2], [-15, 124, 11, 1.2], [-13.8, 150, 11, -0.9], [-26, 100, 6.4, 0.9], [-63, 102, 6.3, 1], [-67, 105, 5.9, -1], [-84, 108, 6.4, 0.9]] as const) coconut(x, y, h, lean)
  // far tree line, so the road ends in green rather than at a hard edge
  for (let i = 0; i < 90; i++) {
    const a = i / 89
    const x = -165 + 330 * a
    if (Math.abs(x) < 9) continue
    const y = 285 + rng.range(-12, 34)
    const q = rng.range(5, 9)
    at(y).paint(rng.pick(['#5d9a52', '#6aa65a', '#4f8c4c']), MATTE)
    at(y).ellipsoid([x, y, q * 0.25], [q * 1.25, q * 0.7, q * rng.range(0.55, 0.95)], { nu: 10, nv: 5, el: [-10, 90] })
  }

  // compound wall on the left, with a gap for the school gate. It stops short of the crossing, so
  // nothing stands between the rider's view and the open ground.
  for (let y = 26; y < 108; y += 3) {
    if (y >= 61 && y < 65) continue
    const b = at(y)
    b.paint('#fbf3df')
    b.box(-11.3, y + 1.5, 0.55, 0.2, 3, 1.1)
    b.paint('#2f7fd1')
    b.box(-11.3, y + 1.5, 0.3, 0.22, 3, 0.36)
    b.paint('#ffffff')
    b.box(-11.3, y + 1.5, 1.13, 0.3, 3, 0.09)
    b.box(-11.3, y, 0.65, 0.3, 0.3, 1.3)
  }

  const put = (art: DecalArt, corners: Decal['corners']) => decals.push({ art, corners })
  school(at(126), -62, 126, put)
  // stumps for the children's game (see Cast.cricket)
  at(40).paint('#e9d2a0')
  for (const [x, y] of [[-25, 47], [-21, 33]] as const) for (const dx of [-0.11, 0, 0.11]) at(40).cylinder([x + dx, y, 0], [x + dx, y, 0.72], 0.02, 0.02, 6)
  ground.paint('#d8c48f')
  ground.poly([[-25.9, 47.6, -0.006], [-24.6, 48, -0.006], [-20.1, 32.4, -0.006], [-21.4, 32, -0.006]])
  busStop(at(52), -9.35, 51, put)
  teaStall(at(38), -13.4, 37)
  waterTank(at(176), -27, 176, 23)
  waterTank(at(206), 40, 206, 27)

  for (let y = -128; y < 250; y += 34) {
    if (y + 4 < -8 || y + 4 > 34) streetLight(at(y), -10.2, y + 4, 1)
    streetLight(at(y), 10.2, y + 21, -1)
  }

  // electricity poles and their sagging wires, right-hand side
  const poles: number[] = []
  for (let y = -120; y < 260; y += 29) poles.push(y)
  poles.forEach((y, i) => {
    const b = at(y)
    b.paint('#b7b0a6')
    b.cylinder([10.75, y, 0], [10.75, y, 8.7], 0.13, 0.09, 8)
    b.paint('#6d6259')
    b.box(10.75, y, 8.2, 1.5, 0.1, 0.1)
    b.box(10.75, y, 7.6, 1.1, 0.1, 0.1)
    const next = poles[i + 1]
    if (next === undefined) return
    b.paint('#3a3d45')
    for (const [dx, z] of [[-0.7, 8.27], [0, 8.27], [0.7, 8.27], [-0.5, 7.67], [0.5, 7.67]] as const) {
      const pts: V3[] = []
      for (let k = 0; k <= 6; k++) {
        const t = k / 6
        pts.push([10.75 + dx, y + (next - y) * t, z - 4 * 0.55 * t * (1 - t)])
      }
      b.tube(pts, 0.018, { seg: 4, sub: 1, caps: false })
    }
  })

  /* ------------------------------------------------ signs, board and camera */

  const signAt = (x: number, y: number, z: number, shape: 'disc' | 'square' | 'triangle', size: number, art: DecalArt) => {
    roadSign(at(y), x, y, z, shape, size)
    const h = size / 2
    put(art, [[x - h, y - 0.012, z - h], [x + h, y - 0.012, z - h], [x + h, y - 0.012, z + h], [x - h, y - 0.012, z + h]])
  }
  signAt(-8.15, 15.4, 2.75, 'square', 0.9, 'crossing')
  signAt(-8.15, 43, 2.7, 'disc', 0.9, 'speed40')
  signAt(-8.15, -34, 2.7, 'disc', 0.9, 'speed40')
  signAt(-8.15, -52, 2.75, 'triangle', 1.05, 'school')

  // the LED board: pole on the left footpath, arm over the road, housing
  {
    const b = at(BOARD.y)
    const px = -9.2
    const py = BOARD.y + 0.75
    b.paint('#7d8793')
    b.cylinder([px, py, 0], [px, py, BOARD.z + 1.5], 0.2, 0.15, 16)
    b.rbox(px, py, 0.3, 0.8, 0.8, 0.6, 0.05, 1)
    for (const dz of [-0.62, 0.62]) b.cylinder([px, py, BOARD.z + dz], [BOARD.x + BOARD.w / 2 - 0.5, py, BOARD.z + dz], 0.085, 0.07, 10)
    for (let i = 0; i < 6; i++) {
      const x0 = px + 0.4 + i * 1.35
      b.tube([[x0, py, BOARD.z - 0.62], [x0 + 0.67, py, BOARD.z + 0.62], [x0 + 1.35, py, BOARD.z - 0.62]], 0.03, { seg: 5, sub: 1, caps: false })
    }
    b.at({ x: BOARD.x, y: BOARD.y, z: BOARD.z, rx: BOARD.tilt }, () => {
      b.paint('#1e2127')
      b.rbox(0, 0.23, 0, BOARD.w + 0.36, 0.42, BOARD.h + 0.36, 0.06, 2)
      b.paint('#15171c')
      b.box(0, -0.01, BOARD.h / 2 + 0.12, BOARD.w + 0.36, 0.1, 0.1)
      b.box(0, -0.12, BOARD.h / 2 + 0.2, BOARD.w + 0.5, 0.34, 0.06)
      b.paint('#3a3f49')
      for (const dx of [-2.4, 0, 2.4]) b.box(dx, 0.5, 0, 0.16, 0.16, BOARD.h)
    })
    // a camera on the same pole, looking back at the riders it serves
    b.at({ x: -8.35, y: BOARD.y + 0.1, z: BOARD.z - 1.62, rz: Math.PI, rx: 0.16, s: 1.35 }, () => cctvHousing(b))
    b.paint('#7d8793')
    b.cylinder([px, py, BOARD.z - 1.95], [-8.35, BOARD.y + 0.6, BOARD.z - 1.95], 0.05, 0.05, 8)
  }
  // the junction's CCTV camera, just behind the viewpoint of lib/scene.ts
  {
    const b = at(-1)
    const c = SIM_CAMERA
    b.paint('#8f98a3')
    b.cylinder([c.x - 0.3, c.y - 0.9, 0], [c.x - 0.3, c.y - 0.9, c.z + 0.1], 0.13, 0.09, 14)
    b.rbox(c.x - 0.3, c.y - 0.9, 0.4, 0.5, 0.4, 0.8, 0.04, 1)
    b.at({ x: c.x, y: c.y - 0.12, z: c.z + 0.02, rz: (-c.yawDeg * Math.PI) / 180, rx: (-c.pitchDeg * Math.PI) / 180 }, () => cctvHousing(b))
    b.tube([[c.x - 0.3, c.y - 0.9, c.z - 0.2], [c.x - 0.18, c.y - 0.75, c.z - 0.3], [c.x - 0.14, c.y - 0.58, c.z - 0.2]], 0.045, { seg: 8 })
  }

  return {
    ground: ground.build(),
    markings: markings.build(),
    chunks: [...builders.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([i, b]) => ({ mesh: b.build(), y0: Y0 + i * CHUNK - 18, y1: Y0 + (i + 1) * CHUNK + 18 })),
    decals,
  }
}
