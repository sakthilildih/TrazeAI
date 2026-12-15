/**
 * Canvas renderers.
 *  - drawAgents: paints the synthetic road users of the simulation (scene layer).
 *  - drawOverlay: paints boxes, track trails and labels from a DetectionFrame. It is the same
 *    renderer for simulation mode and for real footage + detections JSON.
 * Coordinates arrive in source pixels (1920x1080 or the footage's own size) and are scaled to
 * the canvas' CSS pixel size via sx, sy. Text is drawn at fixed CSS sizes so it stays legible.
 */
import type { DetectedObject, DetectionFrame, OverlayFlag } from '../api/types'
import { project } from '../lib/scene'
import type { Agent, Simulation } from './simulation'

const FONT = '"Atkinson Hyperlegible Next Variable", ui-sans-serif, system-ui, sans-serif'

export const OVERLAY_COLOURS = {
  violation: '#ff6259',
  warning: '#f7b23b',
  safe: '#34d3a6',
  person: '#5da9ff',
  neutral: 'rgba(237, 241, 243, 0.82)',
} as const
export type OverlayState = keyof typeof OVERLAY_COLOURS

const VIOLATION_FLAGS: OverlayFlag[] = ['no_helmet', 'triple_riding', 'wrong_side', 'phone_use', 'crash_candidate']
const WARNING_FLAGS: OverlayFlag[] = ['overspeed', 'near_miss', 'fail_to_yield']

export function overlayState(o: DetectedObject): OverlayState {
  const f = o.flags ?? []
  if (f.some((x) => VIOLATION_FLAGS.includes(x))) return 'violation'
  if (f.some((x) => WARNING_FLAGS.includes(x))) return 'warning'
  if (o.cls === 'person') return 'person'
  if (f.includes('compliant')) return 'safe'
  return 'neutral'
}

const CLS_LABEL: Record<string, string> = {
  two_wheeler: 'Two-wheeler',
  three_wheeler: 'Auto',
  car: 'Car',
  bus: 'Bus',
  truck: 'Truck',
  lcv: 'LCV',
  bicycle: 'Bicycle',
  person: 'Pedestrian',
  other: 'Vehicle',
}

const SEAT_LABEL = { rider: 'rider', pillion1: 'pillion 1', pillion2: 'pillion 2' } as const

export function overlayLabel(o: DetectedObject): string {
  const f = o.flags ?? []
  if (f.includes('crash_candidate')) return o.cls === 'person' ? 'Person down' : 'Possible crash'
  if (f.includes('wrong_side')) return 'Wrong side'
  if (f.includes('triple_riding')) return `Triple riding (${o.riders?.length ?? 3})`
  if (f.includes('no_helmet')) {
    const bare = o.riders?.find((r) => r.helmet === 'no_helmet')
    return bare ? `No helmet: ${SEAT_LABEL[bare.seat]}` : 'No helmet'
  }
  if (f.includes('phone_use')) return 'Phone use (experimental)'
  if (f.includes('near_miss')) return 'Near-miss'
  if (f.includes('fail_to_yield')) return 'Did not give way'
  if (f.includes('overspeed')) return `${o.speed_kmh ?? ''} km/h, over limit`.trim()
  const speed = o.speed_kmh != null && o.speed_kmh > 2 ? `  ${o.speed_kmh} km/h` : ''
  return `${CLS_LABEL[o.cls] ?? o.cls} #${o.track_id}${speed}`
}

/* ------------------------------------------------------------- overlay */

export interface OverlayOptions {
  trails?: Map<number, [number, number][]>
  /** Hide labels for small boxes (far away) unless flagged. */
  minLabelHeight?: number
  compact?: boolean
}

export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  frame: DetectionFrame | null,
  sx: number,
  sy: number,
  opts: OverlayOptions = {},
) {
  if (!frame) return
  const objects = [...frame.objects].sort((a, b) => a.bbox[3] - b.bbox[3])
  const minLabelH = opts.minLabelHeight ?? 30
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  // Trails first, under the boxes
  if (opts.trails) {
    for (const o of objects) {
      const trail = opts.trails.get(o.track_id)
      if (!trail || trail.length < 2) continue
      const colour = OVERLAY_COLOURS[overlayState(o)]
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1]
        const b = trail[i]
        ctx.strokeStyle = colour
        ctx.globalAlpha = 0.12 + 0.5 * (i / trail.length)
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(a[0] * sx, a[1] * sy)
        ctx.lineTo(b[0] * sx, b[1] * sy)
        ctx.stroke()
      }
    }
    ctx.globalAlpha = 1
  }

  for (const o of objects) {
    const state = overlayState(o)
    const colour = OVERLAY_COLOURS[state]
    const x = o.bbox[0] * sx
    const y = o.bbox[1] * sy
    const w = (o.bbox[2] - o.bbox[0]) * sx
    const h = (o.bbox[3] - o.bbox[1]) * sy
    const flagged = state === 'violation' || state === 'warning'

    if (flagged) {
      ctx.strokeStyle = colour
      ctx.lineWidth = 2
      ctx.strokeRect(x, y, w, h)
      ctx.fillStyle = colour
      ctx.globalAlpha = 0.07
      ctx.fillRect(x, y, w, h)
      ctx.globalAlpha = 1
    } else {
      // corner brackets keep unflagged tracks quiet
      const c = Math.max(4, Math.min(14, w / 4, h / 4))
      ctx.strokeStyle = colour
      ctx.lineWidth = state === 'neutral' ? 1.4 : 1.8
      ctx.beginPath()
      ctx.moveTo(x, y + c)
      ctx.lineTo(x, y)
      ctx.lineTo(x + c, y)
      ctx.moveTo(x + w - c, y)
      ctx.lineTo(x + w, y)
      ctx.lineTo(x + w, y + c)
      ctx.moveTo(x + w, y + h - c)
      ctx.lineTo(x + w, y + h)
      ctx.lineTo(x + w - c, y + h)
      ctx.moveTo(x + c, y + h)
      ctx.lineTo(x, y + h)
      ctx.lineTo(x, y + h - c)
      ctx.stroke()
    }

    // Helmet voting progress: a thin bar along the top edge until the track is decided
    if (o.vote && h > 18) {
      const p = Math.min(1, o.vote.frames / o.vote.needed)
      ctx.fillStyle = 'rgba(13,18,21,0.7)'
      ctx.fillRect(x, y - 4, w, 3)
      ctx.fillStyle = OVERLAY_COLOURS.person
      ctx.fillRect(x, y - 4, w * p, 3)
    }

    // Rider heads (seat-level helmet result)
    if (o.riders && h > 54) {
      for (const r of o.riders) {
        if (!r.bbox) continue
        const hx = r.bbox[0] * sx
        const hy = r.bbox[1] * sy
        const hw = (r.bbox[2] - r.bbox[0]) * sx
        const hh = (r.bbox[3] - r.bbox[1]) * sy
        ctx.strokeStyle =
          r.helmet === 'helmet'
            ? OVERLAY_COLOURS.safe
            : r.helmet === 'no_helmet'
              ? OVERLAY_COLOURS.violation
              : r.helmet === 'improper'
                ? OVERLAY_COLOURS.warning
                : 'rgba(237,241,243,0.55)'
        ctx.lineWidth = 1.5
        ctx.strokeRect(hx - 1, hy - 1, hw + 2, hh + 2)
      }
    }

    // Label
    if (!flagged && h < minLabelH) continue
    if (opts.compact && !flagged && state !== 'safe') continue
    const text = overlayLabel(o)
    ctx.font = `${flagged ? 700 : 600} ${flagged ? 13 : 12}px ${FONT}`
    const tw = ctx.measureText(text).width
    const lh = flagged ? 21 : 19
    let ly = y - lh - (o.vote ? 6 : 3)
    if (ly < 2) ly = y + 3
    const lx = Math.min(Math.max(2, x), ctx.canvas.width / (window.devicePixelRatio || 1) - tw - 14)
    ctx.fillStyle = flagged ? colour : 'rgba(10,14,17,0.78)'
    roundRect(ctx, lx, ly, tw + 12, lh, 4)
    ctx.fill()
    ctx.fillStyle = flagged ? '#0d1215' : state === 'neutral' ? '#edf1f3' : colour
    ctx.textBaseline = 'middle'
    ctx.fillText(text, lx + 6, ly + lh / 2 + 0.5)
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/* -------------------------------------------------------------- scene */

function hull(points: [number, number][]): [number, number][] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (pts.length <= 2) return pts
  const cross = (o: [number, number], a: [number, number], b: [number, number]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lower: [number, number][] = []
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop()
    lower.push(p)
  }
  const upper: [number, number][] = []
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop()
    upper.push(p)
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1))
}

function fillPoly(ctx: CanvasRenderingContext2D, pts: [number, number][]) {
  if (pts.length < 3) return
  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1])
  ctx.closePath()
  ctx.fill()
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string, alpha: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, colour)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.globalAlpha = alpha
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1
}

export function drawAgents(ctx: CanvasRenderingContext2D, sim: Simulation, sx: number, sy: number) {
  const cam = sim.camera
  const P = (X: number, Y: number, Z: number): [number, number] | null => {
    const p = project(cam, X, Y, Z)
    return p ? [p.u * sx, p.v * sy] : null
  }
  const sorted = [...sim.agents]
    .filter((a) => a.y > 3 && a.y < 260)
    .sort((a, b) => b.y - a.y || Math.abs(b.x - cam.x) - Math.abs(a.x - cam.x))

  for (const a of sorted) {
    if (a.kind === 'person') drawPerson(ctx, a, P)
    else drawVehicle(ctx, a, sim, P)
  }
}

type Proj = (X: number, Y: number, Z: number) => [number, number] | null

function corners(a: Agent, top: number): { base: [number, number, number][]; topPts: [number, number, number][] } {
  const c = Math.cos(a.heading)
  const s = Math.sin(a.heading)
  const hl = a.L / 2
  const hw = a.W / 2
  const local: [number, number][] = [
    [-hw, -hl],
    [hw, -hl],
    [hw, hl],
    [-hw, hl],
  ]
  const base = local.map(([lx, ly]) => [a.x + lx * c + ly * s, a.y - lx * s + ly * c, 0] as [number, number, number])
  const topPts = base.map(([x, y]) => [x, y, top] as [number, number, number])
  return { base, topPts }
}

function drawVehicle(ctx: CanvasRenderingContext2D, a: Agent, sim: Simulation, P: Proj) {
  const bodyTop = a.kind === 'two_wheeler' || a.kind === 'bicycle' ? (a.state === 'down' ? 0.5 : 0.95) : a.H
  const { base, topPts } = corners(a, bodyTop)
  const pb = base.map((p) => P(...p))
  const pt = topPts.map((p) => P(...p))
  if (pb.some((p) => !p) || pt.some((p) => !p)) return
  const b2 = pb as [number, number][]
  const t2 = pt as [number, number][]

  // ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.38)'
  fillPoly(ctx, b2)

  // body silhouette
  ctx.fillStyle = a.color
  fillPoly(ctx, hull([...b2, ...t2]))
  // roof / top face
  ctx.fillStyle = a.kind === 'three_wheeler' ? a.accent : shadeRgb(a.color, 22)
  fillPoly(ctx, t2)

  // face nearest the camera (smaller world y): glass band + lights
  const nearIdx = a.dir === 1 || a.state !== 'moving' ? [0, 1] : [2, 3]
  if (a.kind !== 'two_wheeler' && a.kind !== 'bicycle') {
    const [i0, i1] = nearIdx
    const z0 = a.H * 0.58
    const z1 = a.H * 0.9
    const q = [
      P(base[i0][0], base[i0][1], z0),
      P(base[i1][0], base[i1][1], z0),
      P(base[i1][0], base[i1][1], z1),
      P(base[i0][0], base[i0][1], z1),
    ]
    if (q.every(Boolean)) {
      ctx.fillStyle = 'rgba(8,12,15,0.72)'
      fillPoly(ctx, q as [number, number][])
    }
  }
  if (a.state === 'moving' || a.state === 'crashing') {
    const [i0, i1] = nearIdx
    const lz = a.kind === 'two_wheeler' || a.kind === 'bicycle' ? 0.75 : 0.62
    const inset = 0.18
    const l = P(
      base[i0][0] + (base[i1][0] - base[i0][0]) * inset,
      base[i0][1] + (base[i1][1] - base[i0][1]) * inset,
      lz,
    )
    const r = P(
      base[i1][0] + (base[i0][0] - base[i1][0]) * inset,
      base[i1][1] + (base[i0][1] - base[i1][1]) * inset,
      lz,
    )
    const approaching = a.dir === -1
    const colour = approaching ? '#fff4d6' : '#ff3a2e'
    const depth = project(sim.camera, a.x, a.y, 0)?.depth ?? 40
    const rad = Math.max(2, (approaching ? 180 : 90) / depth)
    for (const p of a.kind === 'two_wheeler' || a.kind === 'bicycle' ? [l && r ? mid(l, r) : null] : [l, r]) {
      if (!p) continue
      glow(ctx, p[0], p[1], rad * 2.4, colour, approaching ? 0.55 : 0.5)
      ctx.fillStyle = colour
      ctx.beginPath()
      ctx.arc(p[0], p[1], Math.max(1, rad * 0.45), 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // riders on two-wheelers and bicycles
  if ((a.kind === 'two_wheeler' || a.kind === 'bicycle') && a.state !== 'down') {
    const order = a.riders.map((_, i) => i)
    // draw the seat farthest from the camera first
    order.sort((i, j) => sim.headPos(a, j)[1] - sim.headPos(a, i)[1])
    for (const i of order) {
      const r = a.riders[i]
      const [hx, hy] = sim.headPos(a, i)
      const hip = P(hx, hy, 0.85)
      const neck = P(hx, hy, 1.42)
      const head = P(hx, hy, 1.6)
      const headTop = P(hx, hy, 1.6 + (r.helmet ? 0.16 : 0.12))
      if (!hip || !neck || !head || !headTop) continue
      const unit = Math.abs(head[1] - headTop[1]) / (r.helmet ? 0.16 : 0.12)
      ctx.strokeStyle = ['#59646f', '#6a5f55', '#4f5f74', '#6d6d6d'][(a.id + i) % 4]
      ctx.lineWidth = Math.max(2, unit * 0.4)
      ctx.beginPath()
      ctx.moveTo(hip[0], hip[1])
      ctx.lineTo(neck[0], neck[1])
      ctx.stroke()
      const rad = Math.max(1.6, Math.abs(head[1] - headTop[1]))
      ctx.fillStyle = r.helmet ? r.helmetColor : '#2a2320'
      ctx.beginPath()
      ctx.arc(head[0], head[1], rad, 0, Math.PI * 2)
      ctx.fill()
      if (r.helmet && rad > 3) {
        ctx.fillStyle = 'rgba(10,14,17,0.55)'
        ctx.beginPath()
        ctx.arc(head[0], head[1] + rad * 0.15, rad * 0.62, 0.15 * Math.PI, 0.85 * Math.PI)
        ctx.fill()
      }
      if (a.phone && i === 0 && rad > 2.5) {
        ctx.fillStyle = '#9fc4ff'
        ctx.fillRect(head[0] + rad * 0.7, head[1] - rad * 0.2, Math.max(1.5, rad * 0.45), Math.max(2.5, rad * 0.9))
      }
    }
  }
}

function drawPerson(ctx: CanvasRenderingContext2D, a: Agent, P: Proj) {
  if (a.state === 'down') {
    const c = Math.cos(a.heading)
    const s = Math.sin(a.heading)
    const feet = P(a.x - s * 0.8, a.y - c * 0.8, 0.15)
    const headP = P(a.x + s * 0.8, a.y + c * 0.8, 0.18)
    if (!feet || !headP) return
    const w = Math.max(3, Math.hypot(headP[0] - feet[0], headP[1] - feet[1]) * 0.22)
    ctx.strokeStyle = a.color
    ctx.lineWidth = w
    ctx.beginPath()
    ctx.moveTo(feet[0], feet[1])
    ctx.lineTo(headP[0], headP[1])
    ctx.stroke()
    ctx.fillStyle = '#2a2320'
    ctx.beginPath()
    ctx.arc(headP[0], headP[1], w * 0.6, 0, Math.PI * 2)
    ctx.fill()
    return
  }
  const foot = P(a.x, a.y, 0)
  const hip = P(a.x, a.y, 0.9)
  const neck = P(a.x, a.y, 1.45)
  const head = P(a.x, a.y, 1.58)
  const headTop = P(a.x, a.y, 1.7)
  if (!foot || !hip || !neck || !head || !headTop) return
  const unit = Math.abs(head[1] - headTop[1]) / 0.12
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  ctx.beginPath()
  ctx.ellipse(foot[0], foot[1], Math.max(2, unit * 0.3), Math.max(1, unit * 0.1), 0, 0, Math.PI * 2)
  ctx.fill()
  // legs (slight stride when walking)
  const stride = a.speed > 0.1 ? Math.sin(a.y * 3 + a.x * 3) * unit * 0.12 : 0
  ctx.strokeStyle = '#2b3036'
  ctx.lineWidth = Math.max(1.5, unit * 0.16)
  ctx.beginPath()
  ctx.moveTo(hip[0], hip[1])
  ctx.lineTo(foot[0] - stride, foot[1])
  ctx.moveTo(hip[0], hip[1])
  ctx.lineTo(foot[0] + stride, foot[1])
  ctx.stroke()
  ctx.strokeStyle = a.color
  ctx.lineWidth = Math.max(2, unit * 0.36)
  ctx.beginPath()
  ctx.moveTo(hip[0], hip[1])
  ctx.lineTo(neck[0], neck[1])
  ctx.stroke()
  ctx.fillStyle = '#3a2e28'
  ctx.beginPath()
  ctx.arc(head[0], head[1], Math.max(1.5, Math.abs(head[1] - headTop[1])), 0, Math.PI * 2)
  ctx.fill()
}

function mid(a: [number, number], b: [number, number]): [number, number] {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
}

function shadeRgb(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16)
  const r = Math.max(0, Math.min(255, (n >> 16) + amt))
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt))
  const b = Math.max(0, Math.min(255, (n & 255) + amt))
  return `rgb(${r},${g},${b})`
}

/** Trails for the simulation: last positions of each agent projected to source pixels. */
export function simTrails(sim: Simulation): Map<number, [number, number][]> {
  const out = new Map<number, [number, number][]>()
  for (const a of sim.agents) {
    if (a.trail.length < 2) continue
    const pts: [number, number][] = []
    for (let i = 0; i < a.trail.length; i += 2) {
      const p = project(sim.camera, a.trail[i].x, a.trail[i].y, 0)
      if (p) pts.push([p.u, p.v])
    }
    out.set(a.id, pts)
  }
  return out
}
