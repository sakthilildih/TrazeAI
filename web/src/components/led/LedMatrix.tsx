import { useEffect, useRef } from 'react'
import { cx } from '../../lib/cx'
import { useElementSize, useReducedMotion } from '../../lib/hooks'
import { LED_COLS, LED_ROWS, ledKey, paintLed, type LedContent } from './matrix'

const board = () => Object.assign(document.createElement('canvas'), { width: LED_COLS, height: LED_ROWS })

/** One round LED with soft edges, repeated over the board. */
let bulb: HTMLCanvasElement | null = null
function bulbTile(): HTMLCanvasElement {
  if (bulb) return bulb
  const s = 24
  bulb = Object.assign(document.createElement('canvas'), { width: s, height: s })
  const g = bulb.getContext('2d')!
  const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
  r.addColorStop(0, '#fff')
  r.addColorStop(0.7, '#fff')
  r.addColorStop(0.88, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, s, s)
  return bulb
}

/** Draws the LED image as a board of glowing dots, `w` by `h` device pixels. */
function drawBoard(out: HTMLCanvasElement, image: HTMLCanvasElement, w: number, h: number) {
  const g = out.getContext('2d')
  if (!g) return
  const pitch = w / LED_COLS
  g.globalCompositeOperation = 'source-over'
  g.globalAlpha = 1
  g.clearRect(0, 0, w, h)
  g.imageSmoothingEnabled = false
  g.drawImage(image, 0, 0, w, h)
  const dots = g.createPattern(bulbTile(), 'repeat')
  if (dots) {
    dots.setTransform(new DOMMatrix().scale(pitch / 24))
    g.globalCompositeOperation = 'destination-in'
    g.fillStyle = dots
    g.fillRect(0, 0, w, h)
    // LEDs that are off still catch a little light
    g.globalCompositeOperation = 'lighter'
    g.globalAlpha = 0.085
    g.fillRect(0, 0, w, h)
  }
  // glow around lit LEDs, then the black face behind everything
  g.globalAlpha = 0.34
  g.globalCompositeOperation = 'lighter'
  g.imageSmoothingEnabled = true
  g.drawImage(image, 0, 0, w, h)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'destination-over'
  g.fillStyle = '#050608'
  g.fillRect(0, 0, w, h)
}

/**
 * The roadside LED board on a page: the same 160 x 48 LED image as the board in the 3D street.
 * A new message wipes across from the left.
 */
export function LedMatrix({ content, label, className }: { content: LedContent; label?: string; className?: string }) {
  const [wrap, size] = useElementSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const shown = useRef<{ key: string; image: HTMLCanvasElement } | null>(null)
  const reduced = useReducedMotion()
  const key = ledKey(content)
  const { photo } = content

  useEffect(() => {
    const out = canvas.current
    if (!out || size.width < 2) return
    const k = Math.min(2, window.devicePixelRatio || 1)
    const w = Math.round(size.width * k)
    const h = Math.round((w * LED_ROWS) / LED_COLS)
    if (out.width !== w || out.height !== h) {
      out.width = w
      out.height = h
    }
    const next = board()
    paintLed(next.getContext('2d')!, content)
    const before = shown.current
    shown.current = { key, image: next }
    if (reduced || !before || before.key === key) {
      drawBoard(out, next, w, h)
      return
    }
    const mix = board()
    const g = mix.getContext('2d')!
    const t0 = performance.now()
    let raf = 0
    const step = (now: number) => {
      const cut = Math.min(LED_COLS, Math.round(((now - t0) / 380) * LED_COLS))
      g.drawImage(before.image, 0, 0)
      if (cut > 0) g.drawImage(next, 0, 0, cut, LED_ROWS, 0, 0, cut, LED_ROWS)
      drawBoard(out, mix, w, h)
      if (cut < LED_COLS) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(raf)
      drawBoard(out, next, w, h)
    }
    // the content object is new on every render; its key and photo say when it really changed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, photo, size.width, reduced])

  return (
    <div ref={wrap} className={cx('w-full', className)}>
      <canvas ref={canvas} role="img" aria-label={label ?? `LED board: ${content.lines.join(', ')}`} className="block w-full" style={{ aspectRatio: `${LED_COLS} / ${LED_ROWS}` }} />
    </div>
  )
}

/** The board in its steel housing with the rain hood, as it hangs over the road. */
export function LedPanel({ content, label, className }: { content: LedContent; label?: string; className?: string }) {
  return (
    <div className={cx('relative', className)}>
      <div aria-hidden className="relative z-10 mx-[-0.9%] h-[clamp(7px,1.1cqw,13px)] rounded-t-[3px] bg-[#3a404a]" />
      <div className="rounded-b-[4px] bg-[#23272e] p-[1.5%] pt-[1.1%]">
        <LedMatrix content={content} label={label} />
      </div>
    </div>
  )
}
