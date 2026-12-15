import { useEffect, useMemo, useRef } from 'react'
import type { LedTone } from '../../api/types'
import { useElementSize, useReducedMotion } from '../../lib/hooks'
import { rasterise } from './font5x7'

const TONES: Record<LedTone, { on: string; core: string; off: string; glow: string; face: string }> = {
  red: { on: '#ff3b2f', core: '#ffd0c9', off: 'rgba(255, 72, 52, 0.11)', glow: 'rgba(255, 52, 40, 0.95)', face: '#0c0606' },
  amber: { on: '#ffa81c', core: '#ffecc4', off: 'rgba(255, 168, 28, 0.1)', glow: 'rgba(255, 160, 20, 0.9)', face: '#0c0905' },
  green: { on: '#2cf08f', core: '#d6ffe9', off: 'rgba(44, 240, 143, 0.09)', glow: 'rgba(30, 230, 130, 0.85)', face: '#050c08' },
}

export interface LedBoardProps {
  lines: string[]
  tone: LedTone
  cols?: number
  rows?: number
  /** Accessible description; defaults to the message text. */
  label?: string
  className?: string
}

/**
 * Dot-matrix LED board (PRD F9). Renders text with a 5x7 font onto a canvas of round LEDs.
 * Message changes wipe in column by column (instant when reduced motion is requested).
 */
export function LedBoard({ lines, tone, cols = 123, rows = 29, label, className }: LedBoardProps) {
  const [wrapRef, size] = useElementSize<HTMLDivElement>()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const reduced = useReducedMotion()
  const prevRef = useRef<{ grid: boolean[][]; tone: LedTone } | null>(null)
  const linesKey = lines.join('\n')
  const grid = useMemo(() => rasterise(linesKey.split('\n'), cols, rows, 2), [linesKey, cols, rows])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || size.width === 0) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const pitch = size.width / cols
    const height = pitch * rows
    canvas.width = Math.round(size.width * dpr)
    canvas.height = Math.round(height * dpr)
    canvas.style.height = `${height}px`
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const prev = prevRef.current
    const from = prev ?? { grid, tone }
    const animate = !reduced && prev !== null && (prev.tone !== tone || prev.grid !== grid)
    let raf = 0
    const start = performance.now()
    const duration = 420

    const paint = (progress: number) => {
      const cut = Math.floor(progress * (cols + 1))
      const pal = TONES[tone]
      const oldPal = TONES[from.tone]
      ctx.fillStyle = pal.face
      ctx.fillRect(0, 0, size.width, height)
      const r = pitch * 0.36
      // unlit LEDs
      ctx.shadowBlur = 0
      ctx.fillStyle = pal.off
      ctx.beginPath()
      for (let y = 0; y < rows; y++)
        for (let x = 0; x < cols; x++) {
          const cx = (x + 0.5) * pitch
          const cy = (y + 0.5) * pitch
          ctx.moveTo(cx + r, cy)
          ctx.arc(cx, cy, r, 0, Math.PI * 2)
        }
      ctx.fill()
      // lit LEDs with glow (old message right of the wipe, new message left of it)
      const drawLit = (src: boolean[][], p: typeof pal, fromCol: number, toCol: number) => {
        ctx.save()
        ctx.shadowBlur = pitch * 1.5
        ctx.shadowColor = p.glow
        ctx.fillStyle = p.on
        ctx.beginPath()
        for (let y = 0; y < rows; y++)
          for (let x = fromCol; x < toCol; x++) {
            if (!src[y]?.[x]) continue
            const cx = (x + 0.5) * pitch
            const cy = (y + 0.5) * pitch
            ctx.moveTo(cx + r, cy)
            ctx.arc(cx, cy, r, 0, Math.PI * 2)
          }
        ctx.fill()
        ctx.restore()
        ctx.fillStyle = p.core
        ctx.beginPath()
        for (let y = 0; y < rows; y++)
          for (let x = fromCol; x < toCol; x++) {
            if (!src[y]?.[x]) continue
            const cx = (x + 0.5) * pitch - r * 0.18
            const cy = (y + 0.5) * pitch - r * 0.18
            ctx.moveTo(cx + r * 0.38, cy)
            ctx.arc(cx, cy, r * 0.38, 0, Math.PI * 2)
          }
        ctx.fill()
      }
      drawLit(grid, pal, 0, Math.min(cols, cut))
      if (cut < cols) drawLit(from.grid, oldPal, cut, cols)
    }

    if (!animate) {
      paint(1)
      prevRef.current = { grid, tone }
      return
    }
    const loop = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      paint(p)
      if (p < 1) raf = requestAnimationFrame(loop)
      else prevRef.current = { grid, tone }
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      prevRef.current = { grid, tone }
    }
  }, [grid, tone, size.width, cols, rows, reduced])

  return (
    <div
      ref={wrapRef}
      role="img"
      aria-label={label ?? `LED board showing: ${lines.join(' ')}`}
      className={className}
    >
      <canvas ref={canvasRef} className="block w-full" />
    </div>
  )
}
