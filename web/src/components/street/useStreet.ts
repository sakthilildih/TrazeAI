import { useEffect, useRef, useState, type RefObject } from 'react'
import { StreetRenderer } from '../../scene3d/renderer'

export type StreetStatus = 'loading' | 'ready' | 'unsupported'

export interface StreetFrame {
  renderer: StreetRenderer
  /** Seconds since the last frame, at most 0.05. */
  dt: number
  width: number
  height: number
  dpr: number
}

const FONTS = ['800 20px "Archivo Variable"', '700 20px "Archivo Variable"']

/**
 * Runs a 3D street on a canvas. It starts after the page has painted, stops while the canvas is
 * off screen or the tab is hidden, and draws fewer pixels when the computer cannot keep up.
 */
export function useStreet(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  onFrame: (f: StreetFrame) => void,
  opts: { paused?: boolean; maxDpr?: number } = {},
): StreetStatus {
  const [status, setStatus] = useState<StreetStatus>('loading')
  const frameRef = useRef(onFrame)
  const pausedRef = useRef(opts.paused ?? false)
  const kick = useRef<() => void>(() => {})
  const maxDpr = opts.maxDpr ?? 2

  useEffect(() => {
    frameRef.current = onFrame
  })
  useEffect(() => {
    pausedRef.current = opts.paused ?? false
    kick.current()
  }, [opts.paused])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let alive = true
    let renderer: StreetRenderer | null = null
    let raf = 0
    let last = 0
    let visible = true
    let size = { width: canvas.clientWidth, height: canvas.clientHeight }
    let dpr = Math.min(maxDpr, window.devicePixelRatio || 1)
    let slow = 0
    let fast = 0
    let shown = false

    const draw = (now: number) => {
      if (!renderer || size.width < 2 || size.height < 2) return
      const gap = last ? now - last : 16
      last = now
      // Fewer pixels if most frames miss 25 a second. A browser saving power runs at 30, and that is fine.
      if (gap > 42 && gap < 250) slow++
      else fast++
      if (slow + fast >= 50) {
        if (slow > 30 && dpr > 0.9) dpr = Math.max(0.9, dpr * 0.75)
        slow = fast = 0
      }
      frameRef.current({ renderer, dt: Math.min(0.05, gap / 1000), width: size.width, height: size.height, dpr })
      if (!shown) {
        shown = true
        setStatus('ready')
      }
    }
    const loop = (now: number) => {
      raf = 0
      draw(now)
      schedule()
    }
    const schedule = () => {
      if (raf || !alive || !renderer || !visible || document.hidden || pausedRef.current) return
      raf = requestAnimationFrame(loop)
    }
    // a single frame when paused, so size changes and new choices still show
    const once = () => {
      last = 0
      if (pausedRef.current && renderer && visible) requestAnimationFrame(draw)
      else schedule()
    }
    kick.current = once

    const ro = new ResizeObserver(() => {
      size = { width: canvas.clientWidth, height: canvas.clientHeight }
      once()
    })
    ro.observe(canvas)
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      if (visible) once()
    }, { rootMargin: '80px' })
    io.observe(canvas)
    document.addEventListener('visibilitychange', once)
    window.addEventListener('street-redraw', once)

    const begin = async () => {
      await Promise.race([Promise.all(FONTS.map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 900))])
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))
      if (!alive) return
      try {
        renderer = new StreetRenderer(canvas)
      } catch (err) {
        console.warn('3D street is not available:', err)
        setStatus('unsupported')
        return
      }
      once()
    }
    void begin()

    return () => {
      alive = false
      kick.current = () => {}
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      document.removeEventListener('visibilitychange', once)
      window.removeEventListener('street-redraw', once)
      renderer?.dispose()
      // free the graphics context once the canvas has really left the page
      setTimeout(() => {
        if (!canvas.isConnected) canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()
      }, 0)
    }
  }, [canvasRef, maxDpr])

  return status
}
