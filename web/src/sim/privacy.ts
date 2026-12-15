/**
 * Privacy masking for footage (public sample clips): faces and plates are pixelated in the browser
 * before anything else is drawn. Uses the detections file's privacy_boxes when present, otherwise
 * heads (rider head boxes or the top of a person) and the plate area of vehicles by rule of thumb.
 */
import type { DetectedObject } from '../api/types'

export type Box = [number, number, number, number]

function grow([x1, y1, x2, y2]: Box, k: number): Box {
  const w = x2 - x1
  const h = y2 - y1
  return [x1 - w * k, y1 - h * k, x2 + w * k, y2 + h * k]
}

export function privacyRegions(o: DetectedObject): Box[] {
  if (o.privacy_boxes?.length) return o.privacy_boxes.map((b) => grow(b, 0.15))
  const [x1, y1, x2, y2] = o.bbox
  const w = x2 - x1
  const h = y2 - y1
  if (h < 10) return []
  const out: Box[] = []
  if (o.cls === 'person') out.push(grow([x1, y1, x2, y1 + h * 0.26], 0.1))
  else {
    if (o.cls === 'two_wheeler' || o.cls === 'bicycle') {
      const heads = (o.riders ?? []).map((r) => r.bbox).filter((b): b is Box => !!b)
      if (heads.length) for (const hb of heads) out.push(grow(hb, 0.45))
      else out.push([x1, y1, x2, y1 + h * 0.36])
    }
    // plate area: lower middle of the vehicle
    out.push([x1 + w * 0.18, y1 + h * 0.66, x2 - w * 0.18, y2])
  }
  return out
}

let scratch: HTMLCanvasElement | null = null

/**
 * Draws a pixelated copy of `region` (in source-detection pixels) from `media` onto ctx.
 * srcScale converts detection pixels to media pixels; dstScale converts detection pixels to ctx
 * pixels (ctx already translated to the media's content box).
 */
export function pixelate(
  ctx: CanvasRenderingContext2D,
  media: CanvasImageSource,
  region: Box,
  srcScale: { x: number; y: number },
  dstScale: { x: number; y: number },
  mediaSize: { w: number; h: number },
) {
  const [rx1, ry1, x2, y2] = region
  const x1 = Math.max(0, rx1)
  const y1 = Math.max(0, ry1)
  const sx = x1 * srcScale.x
  const sy = y1 * srcScale.y
  const sw = Math.min(mediaSize.w - sx, (x2 - x1) * srcScale.x)
  const sh = Math.min(mediaSize.h - sy, (y2 - y1) * srcScale.y)
  if (sw < 2 || sh < 2) return
  const cells = 7
  const tw = Math.max(2, Math.round(Math.min(cells, sw / 3)))
  const th = Math.max(2, Math.round((tw * sh) / sw))
  scratch ??= document.createElement('canvas')
  scratch.width = tw
  scratch.height = th
  const sctx = scratch.getContext('2d')
  if (!sctx) return
  sctx.drawImage(media, sx, sy, sw, sh, 0, 0, tw, th)
  const smooth = ctx.imageSmoothingEnabled
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(scratch, 0, 0, tw, th, x1 * dstScale.x, y1 * dstScale.y, (sw / srcScale.x) * dstScale.x, (sh / srcScale.y) * dstScale.y)
  ctx.imageSmoothingEnabled = smooth
}
