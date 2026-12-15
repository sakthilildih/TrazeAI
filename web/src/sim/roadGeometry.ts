/**
 * Static road illustration for the simulated camera, built by projecting real road geometry
 * (IRC-style lane widths, 3 m dash / 4.5 m gap lane lines, a 4 m zebra crossing, painted kerbs)
 * through the same pinhole camera as the simulation. Pure data: rendered by <RoadScene/>.
 */
import { project, ROAD, SIM_CAMERA, horizonV, FRAME, type CameraModel } from '../lib/scene.ts'

export interface Shape {
  d: string
  fill?: string
  stroke?: string
  strokeWidth?: number
  opacity?: number
}

export interface RoadGeometry {
  horizon: number
  buildings: Shape[]
  windows: Shape[]
  ground: Shape[]
  markings: Shape[]
  kerbs: Shape[]
  poles: Shape[]
  lamps: { cx: number; cy: number; r: number }[]
  pools: { cx: number; cy: number; rx: number; ry: number }[]
}

type P3 = [number, number, number]

function path(cam: CameraModel, pts: P3[]): string | null {
  const out: string[] = []
  for (const [x, y, z] of pts) {
    const p = project(cam, x, y, z)
    if (!p) return null
    out.push(`${p.u.toFixed(1)},${p.v.toFixed(1)}`)
  }
  return `M${out.join('L')}Z`
}

function groundQuad(cam: CameraModel, x0: number, x1: number, y0: number, y1: number) {
  return path(cam, [
    [x0, y0, 0],
    [x1, y0, 0],
    [x1, y1, 0],
    [x0, y1, 0],
  ])
}

export function buildRoadGeometry(cam: CameraModel = SIM_CAMERA): RoadGeometry {
  const g: RoadGeometry = {
    horizon: horizonV(cam),
    buildings: [],
    windows: [],
    ground: [],
    markings: [],
    kerbs: [],
    poles: [],
    lamps: [],
    pools: [],
  }
  const near = 3.5
  const far = ROAD.farY
  const push = (arr: Shape[], d: string | null, s: Omit<Shape, 'd'>) => {
    if (d) arr.push({ d, ...s })
  }

  // Buildings: simple blocks set back from the footpaths, far to near so near ones overlap.
  const blocks: { x0: number; x1: number; y0: number; y1: number; h: number; tone: string }[] = [
    { x0: -34, x1: -13, y0: 160, y1: 230, h: 24, tone: '#141c21' },
    { x0: -30, x1: -13, y0: 118, y1: 154, h: 15, tone: '#162026' },
    { x0: -32, x1: -13, y0: 84, y1: 112, h: 26, tone: '#131b20' },
    { x0: -28, x1: -13, y0: 56, y1: 80, h: 12, tone: '#172127' },
    { x0: -30, x1: -13.5, y0: 30, y1: 52, h: 18, tone: '#141c21' },
    { x0: 13, x1: 36, y0: 170, y1: 240, h: 30, tone: '#131a1f' },
    { x0: 13, x1: 30, y0: 128, y1: 164, h: 14, tone: '#172026' },
    { x0: 13, x1: 34, y0: 92, y1: 122, h: 22, tone: '#141c21' },
    { x0: 13, x1: 28, y0: 64, y1: 86, h: 10, tone: '#182228' },
    { x0: 13.5, x1: 30, y0: 34, y1: 58, h: 16, tone: '#141c21' },
    { x0: 13.5, x1: 26, y0: 8, y1: 28, h: 9, tone: '#162026' },
  ]
  for (const b of blocks) {
    const roadFace = b.x0 > 0 ? b.x0 : b.x1
    const nearY = b.y0
    // face towards the road
    push(
      g.buildings,
      path(cam, [
        [roadFace, b.y0, 0],
        [roadFace, b.y1, 0],
        [roadFace, b.y1, b.h],
        [roadFace, b.y0, b.h],
      ]),
      { fill: b.tone },
    )
    // face towards the camera
    push(
      g.buildings,
      path(cam, [
        [b.x0, nearY, 0],
        [b.x1, nearY, 0],
        [b.x1, nearY, b.h],
        [b.x0, nearY, b.h],
      ]),
      { fill: shade(b.tone, -6) },
    )
    // a few lit windows on the road face
    const rows = Math.floor(b.h / 3.2) - 1
    const cols = Math.floor((b.y1 - b.y0) / 4.5)
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const hash = Math.abs(Math.sin((b.x0 + 3.1) * 12.9898 + r * 78.233 + c * 37.719) * 43758.5453) % 1
        if (hash > 0.24) continue
        const wy0 = b.y0 + 1.6 + c * 4.5
        const wz0 = 2.2 + r * 3.2
        push(
          g.windows,
          path(cam, [
            [roadFace, wy0, wz0],
            [roadFace, wy0 + 1.6, wz0],
            [roadFace, wy0 + 1.6, wz0 + 1.3],
            [roadFace, wy0, wz0 + 1.3],
          ]),
          { fill: hash < 0.09 ? '#ffd9a0' : '#cfe0ff', opacity: hash < 0.09 ? 0.22 : 0.12 },
        )
      }
    }
  }

  // Footpaths and verges
  push(g.ground, groundQuad(cam, -13, -7.75, near, far), { fill: '#1b2327' })
  push(g.ground, groundQuad(cam, 7.75, 13, near, far), { fill: '#1b2327' })
  // Carriageways (asphalt, gradient applied by the renderer)
  push(g.ground, groundQuad(cam, ROAD.leftOuter, ROAD.leftInner, near, far), { fill: 'url(#asphalt)' })
  push(g.ground, groundQuad(cam, ROAD.rightInner, ROAD.rightOuter, near, far), { fill: 'url(#asphalt)' })
  // Flush median at the crossing, raised median elsewhere
  push(g.ground, groundQuad(cam, -0.6, 0.6, ROAD.zebraY0 - 0.6, ROAD.zebraY1 + 0.6), { fill: 'url(#asphalt)' })
  push(g.ground, groundQuad(cam, -0.6, 0.6, near, ROAD.zebraY0 - 0.6), { fill: '#252d31' })
  push(g.ground, groundQuad(cam, -0.6, 0.6, ROAD.zebraY1 + 0.6, far), { fill: '#252d31' })

  // Painted kerbs: alternating black and ochre, 1 m blocks (common on Indian urban roads)
  const kerbLines: [number, number, number, number][] = [
    [-7.75, -7.6, near, far],
    [7.6, 7.75, near, far],
    [-0.6, -0.45, near, ROAD.zebraY0 - 0.6],
    [0.45, 0.6, near, ROAD.zebraY0 - 0.6],
    [-0.6, -0.45, ROAD.zebraY1 + 0.6, far],
    [0.45, 0.6, ROAD.zebraY1 + 0.6, far],
  ]
  for (const [x0, x1, y0, y1] of kerbLines) {
    for (let y = y0, i = 0; y < Math.min(y1, 140); y += 1, i++) {
      push(g.kerbs, groundQuad(cam, x0, x1, y, Math.min(y + 1, y1)), {
        fill: i % 2 === 0 ? '#9a8740' : '#0b0f11',
        opacity: i % 2 === 0 ? 0.75 : 0.9,
      })
    }
  }

  const white = '#e9ede8'
  // Edge lines (continuous)
  for (const x of [ROAD.leftOuter + 0.1, ROAD.rightOuter - 0.25]) {
    push(g.markings, groundQuad(cam, x, x + 0.15, near, far), { fill: white, opacity: 0.55 })
  }
  for (const x of [-0.85, 0.7]) {
    push(g.markings, groundQuad(cam, x, x + 0.15, near, ROAD.stopLeftY), { fill: white, opacity: 0.5 })
    push(g.markings, groundQuad(cam, x, x + 0.15, ROAD.stopRightY + 0.3, far), { fill: white, opacity: 0.5 })
  }
  // Lane dividers: 3 m dash, 4.5 m gap; no dashes near the crossing
  for (const x of [-4.1, 4.1]) {
    for (let y = 0; y < 260; y += ROAD.dashCycle) {
      if (y + ROAD.dashLen > 12.5 && y < 22.5) continue
      push(g.markings, groundQuad(cam, x - 0.075, x + 0.075, y, y + ROAD.dashLen), { fill: white, opacity: 0.6 })
    }
  }
  // Stop lines
  push(g.markings, groundQuad(cam, ROAD.leftOuter, ROAD.leftInner, ROAD.stopLeftY - 0.3, ROAD.stopLeftY), {
    fill: white,
    opacity: 0.7,
  })
  push(g.markings, groundQuad(cam, ROAD.rightInner, ROAD.rightOuter, ROAD.stopRightY, ROAD.stopRightY + 0.3), {
    fill: white,
    opacity: 0.7,
  })
  // Zebra crossing: 0.5 m bars, 0.5 m gaps, 4 m deep
  for (let x = -7.35; x < 7.4; x += 1) {
    push(g.markings, groundQuad(cam, x, x + 0.5, ROAD.zebraY0, ROAD.zebraY1), { fill: white, opacity: 0.78 })
  }

  // Street lights: poles on both footpaths with arms over the road; light pools on the asphalt
  for (const side of [-1, 1] as const) {
    const px = side * 10.4
    for (let y = 34; y < 260; y += 34) {
      const armX = px - side * 2.4
      const base = project(cam, px, y, 0)
      const top = project(cam, px, y, 9)
      const arm = project(cam, armX, y, 9)
      if (!base || !top || !arm) continue
      g.poles.push({
        d: `M${base.u.toFixed(1)},${base.v.toFixed(1)}L${top.u.toFixed(1)},${top.v.toFixed(1)}L${arm.u.toFixed(1)},${arm.v.toFixed(1)}`,
        stroke: '#2b363d',
        strokeWidth: Math.max(1, 3.2 * (40 / Math.max(top.depth, 8))),
      })
      g.lamps.push({ cx: arm.u, cy: arm.v + 2, r: Math.max(2, 220 / arm.depth) })
      const c = project(cam, armX, y, 0)
      const e = project(cam, armX + 5, y, 0)
      const f = project(cam, armX, y + 6, 0)
      if (c && e && f) g.pools.push({ cx: c.u, cy: c.v, rx: Math.abs(e.u - c.u) * 1.3, ry: Math.abs(f.v - c.v) * 1.1 })
    }
  }

  return g
}

function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16)
  const r = Math.max(0, Math.min(255, (n >> 16) + amt))
  const gg = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt))
  const b = Math.max(0, Math.min(255, (n & 255) + amt))
  return `#${((r << 16) | (gg << 8) | b).toString(16).padStart(6, '0')}`
}

export const ROAD_FRAME = FRAME
