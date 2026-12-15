import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import empty from '../../assets/stills/cctv-empty.webp'
import { cx } from '../../lib/cx'
import { SIM_CAMERA } from '../../lib/scene'
import { Cast } from '../../scene3d/cast'
import { DAYLIGHT, type StreetRenderer } from '../../scene3d/renderer'
import { drawOverlay, simTrails } from '../../sim/render'
import type { Simulation } from '../../sim/simulation'
import type { LedContent } from '../led/matrix'
import { useStreet, type StreetFrame } from '../street/useStreet'

/**
 * The simulated junction in 3D, seen from Demo Camera 01, with the detection boxes on a second
 * canvas on top. The LED board in the picture shows `led`. Keep that object the same between
 * messages: a new object restarts the board's wipe.
 */
export function CctvView({
  sim,
  paused,
  led,
  compact,
  fallback,
}: {
  sim: Simulation
  paused: boolean
  led: LedContent
  compact?: boolean
  /** Shown instead when the browser has no WebGL. */
  fallback: ReactNode
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const shown = useRef<{ r: StreetRenderer; led: LedContent } | null>(null)
  const [cast] = useState(() => new Cast())
  /** Clock time the traffic has been moved up to, so no moment is simulated twice. */
  const movedTo = useRef(0)

  const frame = useCallback(
    ({ renderer, dt, width, height, dpr }: StreetFrame) => {
      if (!paused) {
        const now = performance.now()
        sim.step(Math.min(dt, (now - movedTo.current) / 1000))
        movedTo.current = now
      }
      const k = width / 1920
      const cam = { ...SIM_CAMERA, focal: SIM_CAMERA.focal * k, cx: SIM_CAMERA.cx * k, cy: SIM_CAMERA.cy * k }
      cast.clear()
      for (const a of sim.agents) cast.agent(a, sim.t)
      cast.cricket(sim.t)
      if (shown.current?.r !== renderer || shown.current.led !== led) {
        renderer.setLed(led, sim.t, paused || shown.current?.r !== renderer)
        shown.current = { r: renderer, led }
      }
      renderer.draw({
        cam,
        width,
        height,
        dpr,
        time: sim.t,
        look: DAYLIGHT,
        focus: [0, SIM_CAMERA.y + 36, 0],
        reach: 42,
        actors: cast.actors,
        contacts: cast.contacts,
      })

      const o = overlay.current
      const ctx = o?.getContext('2d')
      if (!o || !ctx) return
      const d = Math.min(2, window.devicePixelRatio || 1)
      const w = Math.round(width * d)
      const h = Math.round(height * d)
      if (o.width !== w || o.height !== h) {
        o.width = w
        o.height = h
      }
      ctx.setTransform(d, 0, 0, d, 0, 0)
      ctx.clearRect(0, 0, width, height)
      drawOverlay(ctx, sim.frame(), k, height / 1080, { width, height, trails: simTrails(sim), compact, minLabelHeight: compact ? 44 : 30 })
    },
    [sim, paused, led, cast, compact],
  )

  const status = useStreet(canvas, frame, { paused })

  // Nothing is drawn while the picture is scrolled away, but the traffic and its events go on.
  useEffect(() => {
    if (paused || status !== 'ready') return
    movedTo.current = performance.now()
    const timer = window.setInterval(() => {
      const now = performance.now()
      let left = Math.min(1.5, (now - movedTo.current) / 1000)
      if (left < 0.2) return
      movedTo.current = now
      if (document.hidden) return
      for (; left > 0; left -= 0.05) sim.step(Math.min(0.05, left))
    }, 100)
    return () => window.clearInterval(timer)
  }, [sim, paused, status])

  // a paused street still has to show a new message on its board
  useEffect(() => {
    if (paused) window.dispatchEvent(new Event('street-redraw'))
  }, [led, paused])

  if (status === 'unsupported') return fallback
  return (
    <div className="absolute inset-0">
      <img src={empty} alt="" className="absolute inset-0 size-full object-cover" />
      <canvas ref={canvas} aria-hidden className={cx('absolute inset-0 size-full', status !== 'ready' && 'opacity-0')} />
      <canvas ref={overlay} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
    </div>
  )
}
