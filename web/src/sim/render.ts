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

const FONT = '"Archivo Variable", ui-sans-serif, system-ui, sans-serif'

export const OVERLAY_COLOURS = {
  violation: '#e02430',
  warning: '#ffb700',
  safe: '#0b9d5f',
  person: '#1765dc',
  neutral: '#ffffff',
} as const
/** Label text that reads on each colour. */
const ON_COLOUR: Record<keyof typeof OVERLAY_COLOURS, string> = {
  violation: '#ffffff',
  warning: '#20242b',
  safe: '#ffffff',
  person: '#ffffff',
  neutral: '#20242b',
}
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

/** `short` leaves out the class and the number of ordinary vehicles: a busy road has no room for them. */
export function overlayLabel(o: DetectedObject, short = false): string {
  const f = o.flags ?? []
  if (f.includes('crash_candidate')) return o.cls === 'person' ? 'Person down' : 'Possible crash'
  if (f.includes('wrong_side')) return 'Wrong side'
  if (f.includes('triple_riding')) return `Triple riding (${o.riders?.length ?? 3})`
  if (f.includes('no_helmet')) {
    const bare = o.riders?.find((r) => r.helmet === 'no_helmet')
    if (!bare) return 'No helmet'
    // "pillion 2" only means something when there are two of them
    return `No helmet: ${bare.seat !== 'rider' && (o.riders?.length ?? 0) < 3 ? 'pillion' : SEAT_LABEL[bare.seat]}`
  }
  if (f.includes('phone_use')) return 'Phone use (experimental)'
  if (f.includes('near_miss')) return 'Near-miss'
  if (f.includes('fail_to_yield')) return 'Did not give way'
  if (f.includes('overspeed')) return `${o.speed_kmh ?? ''} km/h, over limit`.trim()
  const speed = o.speed_kmh != null && o.speed_kmh > 2 ? `  ${o.speed_kmh} km/h` : ''
  if (short) return speed.trim()
  return `${CLS_LABEL[o.cls] ?? o.cls} #${o.track_id}${speed}`
}

/* ------------------------------------------------------------- overlay */

export interface OverlayOptions {
  trails?: Map<number, [number, number][]>
  /** Hide labels for small boxes (far away) unless flagged. */
  minLabelHeight?: number
  compact?: boolean
  /** Only the speed on ordinary vehicles, and no label without one. */
  short?: boolean
  /** Visible size in CSS pixels, so labels stay inside it. */
  width?: number
  height?: number
}

interface Rect {
  x: number
  y: number
  w: number
  h: number
}
const hits = (a: Rect, b: Rect) => a.x < b.x + b.w + 3 && b.x < a.x + a.w + 3 && a.y < b.y + b.h + 2 && b.y < a.y + a.h + 2

export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  frame: DetectionFrame | null,
  sx: number,
  sy: number,
  opts: OverlayOptions = {},
) {
  if (!frame) return
  const dpr = window.devicePixelRatio || 1
  const W = opts.width ?? ctx.canvas.width / dpr
  const H = opts.height ?? ctx.canvas.height / dpr
  const objects = [...frame.objects].sort((a, b) => a.bbox[3] - b.bbox[3])
  const minLabelH = opts.minLabelHeight ?? 30
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  // Trails first, under the boxes
  if (opts.trails) {
    for (const o of objects) {
      const trail = opts.trails.get(o.track_id)
      if (!trail || trail.length < 2) continue
      ctx.strokeStyle = OVERLAY_COLOURS[overlayState(o)]
      ctx.lineWidth = 2.5
      for (let i = 1; i < trail.length; i++) {
        ctx.globalAlpha = 0.1 + 0.6 * (i / trail.length)
        ctx.beginPath()
        ctx.moveTo(trail[i - 1][0] * sx, trail[i - 1][1] * sy)
        ctx.lineTo(trail[i][0] * sx, trail[i][1] * sy)
        ctx.stroke()
      }
    }
    ctx.globalAlpha = 1
  }

  const frameBox = (r: Rect, colour: string, width: number) => {
    roundRect(ctx, r.x, r.y, r.w, r.h, Math.min(5, r.w / 4, r.h / 4))
    ctx.strokeStyle = 'rgba(20,23,29,0.42)'
    ctx.lineWidth = width + 2
    ctx.stroke()
    ctx.strokeStyle = colour
    ctx.lineWidth = width
    ctx.stroke()
  }

  const boxes = objects.map((o) => {
    const state = overlayState(o)
    const r: Rect = { x: o.bbox[0] * sx, y: o.bbox[1] * sy, w: (o.bbox[2] - o.bbox[0]) * sx, h: (o.bbox[3] - o.bbox[1]) * sy }
    return { o, state, r, flagged: state === 'violation' || state === 'warning' }
  })

  for (const { o, state, r, flagged } of boxes) {
    const colour = OVERLAY_COLOURS[state]
    if (flagged) {
      ctx.fillStyle = colour
      ctx.globalAlpha = 0.14
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.globalAlpha = 1
    }
    frameBox(r, colour, flagged ? 2.5 : 1.75)

    // Votes still being collected
    if (o.vote && r.h > 24) {
      const p = Math.min(1, o.vote.frames / o.vote.needed)
      ctx.fillStyle = 'rgba(20,23,29,0.55)'
      ctx.fillRect(r.x, r.y - 6, r.w, 4)
      ctx.fillStyle = OVERLAY_COLOURS.warning
      ctx.fillRect(r.x, r.y - 6, r.w * p, 4)
    }

    // One small box per head, with its helmet result
    if (o.riders && r.h > 54)
      for (const h of o.riders) {
        if (!h.bbox) continue
        const c = h.helmet === 'helmet' ? 'safe' : h.helmet === 'no_helmet' ? 'violation' : h.helmet === 'improper' ? 'warning' : 'neutral'
        frameBox({ x: h.bbox[0] * sx - 1, y: h.bbox[1] * sy - 1, w: (h.bbox[2] - h.bbox[0]) * sx + 2, h: (h.bbox[3] - h.bbox[1]) * sy + 2 }, OVERLAY_COLOURS[c], 2)
      }
  }

  // Labels last, most important first. A label moves, or gives way, rather than cover another.
  const placed: Rect[] = []
  const order = [...boxes].sort((a, b) => Number(b.flagged) - Number(a.flagged) || b.r.h - a.r.h)
  for (const { o, state, r, flagged } of order) {
    if (!flagged && r.h < minLabelH) continue
    if (opts.compact && !flagged && state !== 'safe') continue
    const text = overlayLabel(o, opts.short)
    if (!text) continue
    const size = flagged ? 13.5 : 12.5
    ctx.font = `${flagged ? 720 : 620} ${size}px ${FONT}`
    const w = ctx.measureText(text).width + 14
    const h = flagged ? 24 : 21
    const x = Math.min(Math.max(4, r.x - 1), W - w - 4)
    const gap = o.vote ? 8 : 4
    const spots = [r.y - h - gap, r.y + r.h + 4, r.y - h * 2 - gap - 4, r.y + r.h + h + 8]
    const y = spots.find((v) => v > 2 && v + h < H - 2 && !placed.some((p) => hits(p, { x, y: v, w, h })))
    if (y === undefined) continue
    placed.push({ x, y, w, h })
    ctx.fillStyle = OVERLAY_COLOURS[state]
    ctx.globalAlpha = state === 'neutral' ? 0.92 : 1
    roundRect(ctx, x, y, w, h, 5)
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.fillStyle = ON_COLOUR[state]
    ctx.textBaseline = 'middle'
    ctx.fillText(text, x + 7, y + h / 2 + 0.5)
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
