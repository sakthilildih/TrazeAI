import type { Projected } from '../../lib/scene'

/** Blurs each head in a still, the way evidence is blurred before anyone sees it. */
export function blurHeads(canvas: HTMLCanvasElement, heads: (Projected | null)[], focal: number) {
  const g = canvas.getContext('2d')
  if (!g) return
  const tiny = document.createElement('canvas')
  tiny.width = tiny.height = 5
  const t = tiny.getContext('2d')
  if (!t) return
  for (const h of heads) {
    if (!h) continue
    const r = (0.17 * focal) / h.depth
    t.imageSmoothingEnabled = true
    t.imageSmoothingQuality = 'high'
    t.drawImage(canvas, h.u - r, h.v - r, r * 2, r * 2, 0, 0, 5, 5)
    g.save()
    g.beginPath()
    g.ellipse(h.u, h.v, r * 0.92, r, 0, 0, Math.PI * 2)
    g.clip()
    g.imageSmoothingEnabled = true
    g.drawImage(tiny, h.u - r, h.v - r, r * 2, r * 2)
    g.restore()
  }
}
