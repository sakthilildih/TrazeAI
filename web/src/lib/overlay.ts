/** Draws the boxes and labels of one moment (a DetectionFrame) over a video. Coordinates are in pixels of the video. */
import type { DetectedObject, DetectionFrame, OverlayFlag } from '../api/types'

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
  if (f.includes('triple_riding')) return 'Triple riding'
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
