/**
 * A four-road junction in the style of the website's street. One tile is 150 x 150 m. Every road
 * is 9 m wide each way (three 3 m lanes). Vehicles keep left. Metres, z up.
 */
import { createRng, type Rng } from '../../web/src/lib/rng.ts'
import { EMISSIVE, GLOSS, MATTE, MeshBuilder, type MeshData } from '../../web/src/scene3d/mesh.ts'
import { bush, palm, shadeTree } from '../../web/src/scene3d/models.ts'
// @ts-ignore private helpers opened by build.mjs
import { house, streetLight, teaStall, busStop, cctvHousing } from '../../web/src/scene3d/world.ts'

export const HALF = 75
export const IN = 0.6
export const OUT = 9.6
const KERB = 0.15
const PATH = 12.9
const FRONT = 13.5
type P = [number, number, number]
export interface Tile { ground: MeshData; marks: MeshData; solid: MeshData; decals: { art: any; corners: P[] }[] }

const WALLS = ['#f7b6a6', '#a9dcc9', '#9fd0ee', '#f4eee2', '#c9b8ea', '#f6d38a', '#f29a86', '#b7e0a4', '#f3c1d6', '#8fc7c4']
const turn = (p: P, k: number): P => { let [x, y, z] = p; for (let i = 0; i < k; i++) [x, y] = [-y, x]; return [x, y, z] }

function block(b: MeshBuilder, rng: Rng, x: number, y: number, w: number, d: number) {
  const h = rng.int(1, 3) * 3.15 + 0.5
  b.paint(rng.pick(WALLS)); b.box(x, y, h / 2, w, d, h)
  b.paint('#ffffff'); b.box(x, y, h + 0.08, w + 0.3, d + 0.3, 0.22)
  b.paint('#d8d0c4'); b.box(x, y, h + 0.24, w - 0.5, d - 0.5, 0.12)
  if (rng.chance(0.5)) { b.paint('#23262c'); b.cylinder([x + w * 0.2, y, h + 0.2], [x + w * 0.2, y, h + 1.5], 0.6, 0.6, 8) }
  b.paint('#33475a', GLOSS)
  for (let z = 1.9; z < h; z += 3.15)
    for (const s of [-1, 1]) {
      b.box(x + (s * w) / 2, y - d * 0.22, z, 0.12, 1.2, 1.2); b.box(x + (s * w) / 2, y + d * 0.22, z, 0.12, 1.2, 1.2)
      b.box(x - w * 0.22, y + (s * d) / 2, z, 1.2, 0.12, 1.2); b.box(x + w * 0.22, y + (s * d) / 2, z, 1.2, 0.12, 1.2)
    }
}
function clump(b: MeshBuilder, rng: Rng, x: number, y: number, s: number) {
  b.paint('#7d5f49'); b.cylinder([x, y, 0], [x, y, s * 0.6], 0.16, 0.1, 5)
  for (let i = 0; i < 3; i++) { b.paint(rng.pick(['#3f8a48', '#4d9c4b', '#62ad50', '#377a45'])); b.ellipsoid([x + rng.range(-0.3, 0.3) * s, y + rng.range(-0.3, 0.3) * s, s * rng.range(0.65, 0.9)], [s * 0.3, s * 0.3, s * 0.25], { nu: 7, nv: 5 }) }
}

export function buildTile(full: boolean, seed: number): Tile {
  const rng = createRng(seed)
  const rnd = () => rng.next()
  const g = new MeshBuilder(), m = new MeshBuilder(), b = new MeshBuilder()
  const decals: Tile['decals'] = []
  const W = '#f6f7f4', Z = 0.014

  g.paint('#626874'); g.ground(-OUT, OUT, -OUT, OUT)
  for (let k = 0; k < 4; k++) {
    const rz = (k * Math.PI) / 2
    const put = (art: any, c: P[]) => { if (full) decals.push({ art, corners: c.map((p) => turn(p, k)) }) }
    g.at({ rz }, () => {
      // one quadrant of land, with yards and paths
      g.paint(['#d9c9a4', '#c9cf96', '#d9c9a4', '#b7c983'][k]); g.ground(OUT, HALF, -HALF, -OUT, -0.02)
      for (let i = 0; i < 12; i++) {
        const x = rng.range(28, HALF - 5), y = -rng.range(28, HALF - 5), r = rng.range(2, 6)
        g.paint(rng.pick(['#a9c46c', '#cdb98c', '#93b763'])); g.poly(Array.from({ length: 9 }, (_, q) => [x + Math.cos((q / 9) * 6.283) * r, y + Math.sin((q / 9) * 6.283) * r, -0.01] as P))
      }
      g.paint('#626874'); g.ground(-OUT, OUT, -HALF, -OUT)
      g.paint('#5c626e'); for (const x of [2.1, 5.1, 8.1]) for (const s of [-1, 1]) for (const d of [-0.7, 0.7]) g.ground(s * x + d - 0.2, s * x + d + 0.2, -HALF, -OUT, 0.004)
      // footpaths, both sides, square at the corner
      for (const s of [-1, 1]) {
        const lo = Math.min(s * OUT, s * PATH), hi = Math.max(s * OUT, s * PATH)
        const end = s === 1 ? -OUT : -PATH
        g.paint('#b3aea7'); g.ground(lo, hi, -HALF, end, KERB - 0.008)
        if (full) for (let y = -HALF; y < end - 1.4; y += 1.5) for (let q = 0; q < 2; q++) {
          const a = lo + (q * (hi - lo)) / 2; g.paint(rng.pick(['#d6d2cb', '#cfcac3', '#dcd8d1', '#c9c5be'])); g.ground(a + 0.015, a + (hi - lo) / 2 - 0.015, y + 0.015, y + 1.485, KERB)
        } else { g.paint('#d2cdc6'); g.ground(lo, hi, -HALF, end, KERB) }
      }
    })
    m.at({ rz }, () => {
      m.paint(W)
      for (const s of [-1, 1]) {
        m.ground(s * 9.35 - 0.07, s * 9.35 + 0.07, -HALF, -16.2, Z); m.ground(s * 0.9 - 0.06, s * 0.9 + 0.06, -HALF, -16.2, Z)
        for (const x of [3.6, 6.6]) for (let y = -HALF; y < -19; y += 7.5) m.ground(s * x - 0.07, s * x + 0.07, y, y + 3, Z)
      }
      m.ground(-9.4, -IN, -16.2, -15.8, Z)
      for (let x = -9.3; x < 9.2; x += 1) m.ground(x, x + 0.52, -14.8, -11.2, Z)
    })
    b.at({ rz }, () => {
      // kerbs and planted median
      const kerb = (x: number, y0: number, y1: number, w: number, h: number) => { let i = 0; for (let y = y0; y < y1; y += full ? 1 : 5) { b.paint(i++ % 2 ? '#2a2d34' : '#ffc629'); b.box(x, Math.min(y1, y + (full ? 1 : 5)) / 2 + y / 2, h / 2, w, Math.min(y1 - y, full ? 1 : 5), h) } }
      for (const x of [-9.68, 9.68]) { kerb(x, -HALF, -15.3, 0.16, KERB + 0.03); kerb(x, -10.9, -9.6, 0.16, KERB + 0.03) }
      for (const x of [-0.52, 0.52]) kerb(x, -HALF, -16.4, 0.15, 0.22)
      b.paint('#6f9b4a'); b.box(0, (-HALF - 16.4) / 2, 0.1, 0.9, HALF - 16.4, 0.22)
      for (let y = -HALF + 1; y < -17.5; y += full ? 2.1 : 6) bush(b, 0, y, rnd)
      // houses along both sides
      const facing = (x: number, s: 1 | -1, oy: number) => (art: any, y0: number, y1: number, z0: number, z1: number, dx: number) => {
        const X = x + s * dx, a = s === 1 ? y1 : y0, c = s === 1 ? y0 : y1
        put(art, [[X, oy + a, z0], [X, oy + c, z0], [X, oy + c, z1], [X, oy + a, z1]])
      }
      let shop = k * 2
      for (const s of [1, -1] as const) {
        let y = -HALF + 0.6
        const stop = s === 1 ? -13.6 : -26.5
        while (y < stop - 5) {
          const w = Math.min(rng.range(6.4, 10), stop - y)
          if (full) {
            const spec = { w, depth: rng.range(8, 11.5), floors: rng.weighted([[1, 1], [2, 5], [3, 4]] as const), shop: rng.chance(0.7) && !(k === 0 && s === 1 && y < -39 && y + w > -49) ? shop++ : null }
            b.at({ x: s * FRONT, y, s: [s, 1, 1] }, () => house(b, spec, rng, facing(s * FRONT, s, y)))
            if (y + w > stop - 5.2) gable(b, s, y + w, spec, put, k)
          } else block(b, rng, s * (FRONT + 5), y + w / 2, 9.5, w - 0.5)
          y += w + (rng.chance(0.3) ? rng.range(1, 2) : 0.15)
        }
        for (let t = -66; t < -22; t += 22) {
          const ty = t + rng.range(-3, 3)
          if (full && s === 1) b.at({ x: s * 12.4, y: ty }, () => palm(b, rng.range(8.6, 11.5), rng.range(-1.2, 1.2), rng.range(-0.6, 0.6), rnd))
          else if (full) b.at({ x: s * 12.3, y: ty, rz: rng.range(0, 6) }, () => shadeTree(b, rng.range(4.2, 5.2), rnd))
          else clump(b, rng, s * 12.3, ty, 5)
        }
        if (full) for (const t of [-58, -32]) streetLight(b, s * 10.4, t, -s as 1 | -1)
      }
      // homes and trees inside the block
      for (let x = 32; x < HALF - 6; x += 12) for (let y = -32; y > -HALF + 6; y -= 12) {
        if (rng.chance(0.62)) block(b, rng, x + rng.range(-1, 1), y + rng.range(-1, 1), rng.range(6, 9), rng.range(6, 9))
        else for (let q = 0; q < 3; q++) clump(b, rng, x + rng.range(-4, 4), y + rng.range(-4, 4), rng.range(4, 7))
        if (rng.chance(0.5)) clump(b, rng, x + 6, y + 6, rng.range(3.5, 6))
      }
      // traffic signal on the near left corner
      b.paint('#3a3f49'); b.cylinder([-10.2, -10.2, 0], [-10.2, -10.2, 3.9], 0.09, 0.08, 8); b.rbox(-10.2, -10.3, 3.5, 0.34, 0.26, 1, 0.04, 1)
      const go = k === 2
      for (const [z, on, off, lit] of [[3.82, '#ff3b30', '#4a1512', !go], [3.5, '#4a3a10', '#4a3a10', false], [3.18, '#2ee58b', '#0f3a26', go]] as const) { b.paint(lit ? on : off, lit ? EMISSIVE : MATTE); b.ellipsoid([-10.2, -10.45, z], [0.11, 0.05, 0.11], { nu: 12, nv: 8 }) }
    })
  }
  if (full) { b.at({ rz: 0 }, () => teaStall(b, -15.6, -22)); b.at({ rz: Math.PI }, () => busStop(b, -11.2, -44, () => {})) }
  return { ground: g.build(), marks: m.build(), solid: b.build(), decals }
}

/* ------------------------------------------------------------ extra props */

const PROPS: Record<string, (b: MeshBuilder) => void> = {
  /** Mast and arm over one approach, for the number plate cameras. Origin is the kerb foot. */
  gantry(b) {
    b.paint('#8f98a3'); b.cylinder([0, 0, 0], [0, 0, 7.1], 0.19, 0.14, 14); b.rbox(0, 0, 0.35, 0.8, 0.8, 0.7, 0.05, 1)
    for (const z of [6.25, 6.95]) b.cylinder([0, 0, z], [9.9, 0, z], 0.08, 0.07, 8)
    for (let i = 0; i < 9; i++) b.tube([[0.2 + i * 1.08, 0, 6.25], [0.74 + i * 1.08, 0, 6.95], [1.28 + i * 1.08, 0, 6.25]], 0.03, { seg: 5, sub: 1, caps: false })
  },
  /** Number plate camera: housing between two infrared lamps. Faces +Y. */
  anpr(b) {
    b.at({ s: 2.1 }, () => cctvHousing(b))
    for (const s of [-1, 1]) { b.paint('#24272e'); b.rbox(s * 0.42, -0.3, 0, 0.36, 0.34, 0.36, 0.05, 2); for (let i = 0; i < 9; i++) { b.paint('#b3202a', EMISSIVE); b.ellipsoid([s * 0.42 + ((i % 3) - 1) * 0.1, -0.12, (Math.floor(i / 3) - 1) * 0.1], [0.034, 0.02, 0.034], { nu: 8, nv: 6 }) } }
  },
  camera(b) { cctvHousing(b) },
  /** Case of the LED board, 7.2 x 2.16 m, face at y = 0 looking to -Y. */
  ledcase(b) {
    b.paint('#1e2127'); b.rbox(0, 0.23, 0, 7.56, 0.42, 2.52, 0.06, 2); b.paint('#15171c'); b.box(0, -0.12, 1.28, 7.7, 0.34, 0.06)
  },
  boardpole(b) {
    b.paint('#7d8793'); b.cylinder([0, 0, 0], [0, 0, 8.4], 0.2, 0.15, 16); b.rbox(0, 0, 0.3, 0.8, 0.8, 0.6, 0.05, 1)
    for (const z of [6.5, 7.7]) b.cylinder([0, 0, z], [8.6, 0, z], 0.085, 0.07, 10)
  },
  /** The small AI computer: a circuit board with a heat sink, ports and pins. 85 x 56 mm, drawn x10. */
  computer(b) {
    b.paint('#11513f', GLOSS); b.rbox(0, 0, 0, 0.95, 0.62, 0.03, 0.02, 2)
    b.paint('#c9a24a', GLOSS); for (const x of [-0.43, 0.43]) for (const y of [-0.26, 0.26]) b.cylinder([x, y, -0.02], [x, y, 0.02], 0.026, 0.026, 12)
    b.paint('#22252b', GLOSS); b.box(-0.06, -0.02, 0.04, 0.3, 0.3, 0.05)
    b.paint('#aeb6c0', GLOSS); for (let i = 0; i < 8; i++) b.box(-0.06 - 0.126 + i * 0.036, -0.02, 0.105, 0.014, 0.28, 0.09)
    b.paint('#1a1c20'); b.box(-0.04, 0.265, 0.035, 0.66, 0.056, 0.045)
    b.paint('#e0b64f', GLOSS); for (let i = 0; i < 20; i++) for (const y of [0.252, 0.278]) b.box(-0.355 + i * 0.0332, y, 0.085, 0.008, 0.008, 0.07)
    b.paint('#c9cfd6', GLOSS); b.box(0.4, 0.1, 0.085, 0.2, 0.16, 0.14); b.box(0.41, -0.12, 0.085, 0.18, 0.15, 0.15); b.box(-0.28, -0.27, 0.05, 0.15, 0.09, 0.06)
    b.paint('#15171c'); b.box(0.505, 0.1, 0.085, 0.01, 0.12, 0.1); b.box(0.505, -0.12, 0.085, 0.01, 0.11, 0.11); b.box(-0.28, -0.318, 0.05, 0.12, 0.01, 0.03)
    b.paint('#26292f', GLOSS); for (const [x, y, w, d] of [[0.2, 0.06, 0.1, 0.13], [0.2, -0.14, 0.09, 0.09], [-0.33, 0.1, 0.08, 0.1], [-0.33, -0.08, 0.07, 0.07]] as const) b.box(x, y, 0.028, w, d, 0.03)
    b.paint('#35f094', EMISSIVE); b.ellipsoid([-0.41, -0.17, 0.03], [0.016, 0.012, 0.012], { nu: 8, nv: 6 })
    b.paint('#ffb01f', EMISSIVE); b.ellipsoid([-0.41, -0.13, 0.03], [0.016, 0.012, 0.012], { nu: 8, nv: 6 })
  },
  /** Infrared lamp for the night. Faces +Y. */
  irlamp(b) {
    b.paint('#2b2f37', GLOSS); b.rbox(0, -0.16, 0, 0.62, 0.3, 0.5, 0.05, 3); b.paint('#15171c', GLOSS); b.box(0, -0.005, 0, 0.54, 0.02, 0.42)
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { b.paint('#ff2d3f', EMISSIVE); b.ellipsoid([-0.2 + i * 0.08, 0.008, -0.135 + j * 0.09], [0.026, 0.016, 0.026], { nu: 10, nv: 6 }) }
    b.paint('#9aa3ad'); b.tube([[-0.36, -0.16, 0], [-0.36, -0.16, -0.36], [0.36, -0.16, -0.36], [0.36, -0.16, 0]], 0.022, { seg: 8, sub: 1 })
  },
  box(b) { b.paint('#e9edf1', GLOSS); b.rbox(0, 0, 0, 0.8, 0.45, 1.05, 0.05, 3); b.paint('#0b57c4'); b.box(0, -0.23, 0.3, 0.5, 0.02, 0.12); b.paint('#35f094', EMISSIVE); b.ellipsoid([0.28, -0.235, -0.34], [0.03, 0.012, 0.03], { nu: 8, nv: 6 }) },
  stage(b) { b.paint('#2b303a'); b.cylinder([0, 0, -0.3], [0, 0, 0], 40, 40, 64) },
  puck(b) { b.paint('#3a404c', GLOSS); b.cylinder([0, 0, 0], [0, 0, 0.16], 1.25, 1.2, 64); b.paint('#ffc629', EMISSIVE); b.cylinder([0, 0, 0.02], [0, 0, 0.05], 1.262, 1.262, 64) },
}
const made = new Map<string, MeshData>()
export const isProp = (n: string) => n in PROPS
export function prop(n: string): MeshData { let d = made.get(n); if (!d) { const b = new MeshBuilder(); PROPS[n](b); made.set(n, (d = b.build())) } return d }

/** Windows and a painted advert on the end wall of a corner house. */
function gable(b: MeshBuilder, s: number, Y: number, spec: { depth: number; floors: number }, put: (art: any, c: P[]) => void, k: number) {
  for (let f = 0; f < spec.floors; f++) for (const q of f ? [0.2, 0.5, 0.8] : [0.82]) {
    const x = s * (FRONT + spec.depth * q), z = 2 + f * 3.15
    b.paint('#ffffff'); b.box(x, Y + 0.03, z, 1.35, 0.1, 1.45); b.paint('#42586e', GLOSS); b.box(x, Y + 0.06, z, 1.15, 0.08, 1.25); b.paint('#f4eee2'); b.box(x, Y + 0.26, z + 0.95, 1.7, 0.5, 0.08)
  }
  const a = FRONT + 0.5, c = FRONT + spec.depth * 0.68, hi = Math.max(s * a, s * c), lo = Math.min(s * a, s * c)
  put(k % 2 ? 'shop3' : 'shop0', [[hi, Y + 0.03, 1.3], [lo, Y + 0.03, 1.3], [lo, Y + 0.03, 2.75], [hi, Y + 0.03, 2.75]])
}
