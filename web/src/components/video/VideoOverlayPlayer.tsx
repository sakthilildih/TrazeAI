import { useEffect, useRef, type ReactNode } from 'react'
import type { Simulation } from '../../sim/simulation'
import { drawAgents, drawOverlay, simTrails } from '../../sim/render'
import { useNow } from '../../lib/hooks'
import { osdStamp } from '../../lib/format'
import { cx } from '../../lib/cx'
import { ProvenanceBadge } from '../ui/primitives'
import { CctvView } from '../cctv/CctvView'
import type { LedContent } from '../led/matrix'
import empty from '../../assets/stills/cctv-empty.webp'
import { SpeedSign } from './SpeedSign'

/* ------------------------------------------------------------------ OSD */

function Osd({
  cameraName,
  speedLimitKmh,
  badge,
  compact,
}: {
  cameraName: string
  speedLimitKmh: number
  badge: ReactNode
  compact?: boolean
}) {
  const now = useNow()
  return (
    <div className="pointer-events-none absolute inset-0">
      <div
        className={cx(
          'osd absolute flex items-start justify-between',
          compact ? 'inset-x-3 top-2.5 text-[11px]' : 'inset-x-4 top-3 text-[13px]',
        )}
      >
        <span>{cameraName}</span>
        <span className="tabular">{osdStamp(now)}</span>
      </div>
      <div className={cx('absolute flex items-end justify-between', compact ? 'inset-x-3 bottom-2.5' : 'inset-x-4 bottom-3.5')}>
        <div className="pointer-events-auto">{badge}</div>
        <SpeedSign kmh={speedLimitKmh} compact={compact} />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------- flat view */

/** The simulation in 2D, for browsers without WebGL. */
function FlatView({ sim, paused, compact }: { sim: Simulation; paused: boolean; compact?: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pausedRef = useRef(paused)

  useEffect(() => {
    pausedRef.current = paused
  }, [paused])

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !wrap || !ctx) return
    let w = 0
    let h = 0
    let dpr = 1
    const resize = () => {
      const r = wrap.getBoundingClientRect()
      dpr = Math.min(2, window.devicePixelRatio || 1)
      w = r.width
      h = r.height
      canvas.width = Math.max(1, Math.round(w * dpr))
      canvas.height = Math.max(1, Math.round(h * dpr))
    }
    const ro = new ResizeObserver(resize)
    ro.observe(wrap)
    resize()
    let raf = 0
    let last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(0.25, (now - last) / 1000)
      last = now
      if (!pausedRef.current) {
        let rem = dt
        while (rem > 1e-4) {
          const s = Math.min(0.05, rem)
          sim.step(s)
          rem -= s
        }
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      const sx = w / 1920
      const sy = h / 1080
      drawAgents(ctx, sim, sx, sy)
      drawOverlay(ctx, sim.frame(), sx, sy, { trails: simTrails(sim), compact, minLabelHeight: compact ? 44 : 30 })
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [sim, compact])

  return (
    <div ref={wrapRef} className="absolute inset-0">
      <img src={empty} alt="" className="absolute inset-0 size-full object-cover" />
      <canvas ref={canvasRef} className="absolute inset-0 size-full" />
    </div>
  )
}

/* --------------------------------------------------------------- player */

/** The simulated camera: synthetic road users on the 3D street, always labelled SIMULATION. */
export function VideoOverlayPlayer({
  sim,
  paused,
  led,
  cameraName,
  speedLimitKmh,
  compact,
  className,
}: {
  sim: Simulation
  paused: boolean
  /** What the LED board in the picture shows. Must be a stable object, see CctvView. */
  led: LedContent
  cameraName: string
  speedLimitKmh: number
  compact?: boolean
  className?: string
}) {
  return (
    <div
      className={cx('relative aspect-video w-full overflow-hidden rounded-[10px] bg-black ring-1 ring-line', className)}
      role="region"
      aria-label={`Simulated view of ${cameraName}`}
    >
      <CctvView sim={sim} paused={paused} led={led} compact={compact} fallback={<FlatView sim={sim} paused={paused} compact={compact} />} />
      <Osd
        cameraName={cameraName}
        speedLimitKmh={speedLimitKmh}
        compact={compact}
        badge={
          <div className="flex items-center gap-2">
            <ProvenanceBadge kind="simulation" size={compact ? 'sm' : 'md'} />
            {!compact ? (
              <span className="rounded bg-black/60 px-2 py-0.5 text-[12.5px] text-white">Synthetic road users drawn in the browser. Not real footage.</span>
            ) : null}
          </div>
        }
      />
      {paused ? <div className="osd pointer-events-none absolute top-11 left-4 rounded bg-black/55 px-2 py-0.5 text-[12px]">Paused</div> : null}
    </div>
  )
}
