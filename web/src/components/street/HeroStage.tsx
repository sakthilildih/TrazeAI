import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import firstTall from '../../assets/stills/first-tall.webp'
import firstWide from '../../assets/stills/first-wide.webp'
import type { LedContent } from '../led/matrix'
import { Choice, Plate } from '../ui/Plate'
import { cx } from '../../lib/cx'
import { useReducedMotion } from '../../lib/hooks'
import { clamp, smooth, span } from '../../scene3d/math'
import { drawOverlay } from '../../sim/render'
import { HeroDirector, SPEEDS, type People, type Ride } from './heroDirector'
import { useStreet, type StreetFrame } from './useStreet'

const FIRST_RIDE: Ride = { helmet: true, people: 1, speed: 40 }

/**
 * A picture of the opening frame, shown until the live street takes over. It is placed so that it
 * lines up with the live camera on any screen: see `streetWide` and `streetTall` in heroDirector.ts
 * for the framing, and `firstFrame` in src/dev/stills.ts for the pictures.
 */
function FirstFrame() {
  return (
    <picture>
      <source media="(orientation: portrait)" srcSet={firstTall} />
      <img
        src={firstWide}
        alt=""
        fetchPriority="high"
        className={cx(
          'absolute max-w-none',
          'landscape:top-[64.5%] landscape:left-[62%] landscape:w-[min(125cqw,200cqh)] landscape:-translate-x-[62%] landscape:-translate-y-[64.5%]',
          'portrait:left-1/2 portrait:-translate-x-[50.7%] portrait:-translate-y-[40.7%]',
          'portrait:top-[calc(84px+(100cqh-334px)/2)] portrait:w-[min(129.5cqw,calc((100cqh-334px)*0.9863))]',
          'sm:portrait:top-[calc(84px+(100cqh-234px)/2)] sm:portrait:w-[min(129.5cqw,calc((100cqh-234px)*0.9863))]',
        )}
      />
    </picture>
  )
}

/**
 * The front page's opening: a rider at a crossing whose helmet, passengers and speed the visitor
 * controls, with the LED board answering. Scrolling lifts the view to the CCTV pole, where the
 * same rider is seen with the detection boxes.
 *
 * On a portrait screen the words come first and the street follows below them.
 */
export function HeroStage({ children, cameraNote, fallback }: { children: ReactNode; cameraNote: ReactNode; fallback: ReactNode }) {
  const reduced = useReducedMotion()
  const track = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const director = useRef<HeroDirector | null>(null)
  const [ride, setRide] = useState<Ride>(FIRST_RIDE)
  const wanted = useRef<Ride>(FIRST_RIDE)
  const [said, setSaid] = useState('')
  const asked = useRef(false)
  const [up, setUp] = useState(false)
  const upRef = useRef(false)

  const progress = useCallback(() => {
    const el = track.current
    if (!el) return 0
    const r = el.getBoundingClientRect()
    const p = clamp(-r.top / Math.max(1, r.height - window.innerHeight))
    return reduced ? (p > 0.45 ? 1 : 0) : p
  }, [reduced])

  const frame = useCallback(
    ({ renderer, dt, width, height, dpr }: StreetFrame) => {
      let d = director.current
      if (!d) {
        d = director.current = new HeroDirector(reduced)
        // a choice made while the street was still loading
        if (wanted.current !== FIRST_RIDE) d.set(wanted.current, true)
        // read out the board's answer to a choice, not its own rotation of messages
        d.onBoard = (m: LedContent) => {
          if (!asked.current) return
          asked.current = false
          setSaid(m.lines.join(' '))
        }
      }
      const raw = progress()
      // hold the street view for a moment, then climb, then hold the camera view
      const p = span(raw, 0.08, 0.72)
      d.step(reduced ? 0.016 : dt, reduced)
      const cam = d.draw(renderer, p, width, height, dpr, reduced)
      stage.current?.style.setProperty('--copy', String(1 - smooth(span(raw, 0.03, 0.2))))
      stage.current?.style.setProperty('--note', String(smooth(span(raw, 0.62, 0.78))))
      const now = raw > 0.3
      if (now !== upRef.current) {
        upRef.current = now
        setUp(now)
      }

      const o = overlay.current
      const ctx = o?.getContext('2d')
      if (!o || !ctx) return
      const alpha = smooth(span(p, 0.6, 0.92))
      o.style.opacity = String(alpha)
      if (alpha <= 0) return
      const k = Math.min(2, window.devicePixelRatio || 1)
      if (o.width !== Math.round(width * k) || o.height !== Math.round(height * k)) {
        o.width = Math.round(width * k)
        o.height = Math.round(height * k)
      }
      ctx.setTransform(k, 0, 0, k, 0, 0)
      ctx.clearRect(0, 0, width, height)
      drawOverlay(ctx, d.sim.frame(cam, { width, height }), 1, 1, { width, height, minLabelHeight: 46 })
    },
    [progress, reduced],
  )

  const status = useStreet(canvas, frame, { paused: reduced })

  // with reduced motion the picture is still, so redraw it when the page is scrolled past the cut
  useEffect(() => {
    if (!reduced) return
    let last = -1
    const onScroll = () => {
      const p = progress()
      if (p !== last) {
        last = p
        window.dispatchEvent(new Event('street-redraw'))
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [progress, reduced])

  const choose = (next: Ride) => {
    setRide(next)
    wanted.current = next
    asked.current = true
    director.current?.set(next, reduced)
    window.dispatchEvent(new Event('street-redraw'))
  }

  const still = status === 'unsupported'
  return (
    <div className="on-yellow bg-marigold">
      <div className="mx-auto max-w-[1440px] px-5 pt-24 pb-2 sm:px-8 landscape:hidden">{children}</div>
      <div ref={track} className={cx('relative', !still && 'h-[290svh] portrait:h-[250svh]')}>
        <div ref={stage} className="sticky top-0 h-[100svh] min-h-[540px] overflow-hidden [container-type:size]" style={{ '--copy': 1, '--note': 0 } as CSSProperties}>
          {still ? fallback : reduced ? null : <FirstFrame />}
          <canvas
            ref={canvas}
            role="img"
            aria-label="A drawn street in a Tamil Nadu town. A rider waits at a zebra crossing under an LED board that shows a message about the ride."
            className={cx('absolute inset-0 size-full', status !== 'ready' && 'opacity-0', still && 'hidden')}
          />
          <canvas ref={overlay} aria-hidden className="pointer-events-none absolute inset-0 size-full opacity-0" />

          <div
            className="pointer-events-none absolute inset-x-0 top-0 mx-auto max-w-[1440px] px-8 pt-[clamp(76px,11.8svh,124px)] lg:px-12 portrait:hidden"
            style={{ opacity: 'var(--copy)', transform: 'translateY(calc((1 - var(--copy)) * -28px))' }}
            inert={up}
          >
            <div className={cx('w-[min(700px,46vw)]', !up && '[&_a]:pointer-events-auto')}>{children}</div>
          </div>

          {!still ? (
            <div className="absolute inset-x-0 bottom-0 mx-auto flex max-w-[1440px] items-end justify-between gap-6 px-3 pb-3 sm:px-8 sm:pb-6 lg:px-12">
              <div className="max-sm:w-full sm:w-max">
                <Plate
                  className="mb-3 max-sm:mb-2 sm:w-[430px]"
                  style={{ opacity: 'var(--note)', transform: 'translateY(calc((1 - var(--note)) * 16px))', visibility: up ? 'visible' : 'hidden' }}
                >
                  {cameraNote}
                </Plate>
                <Plate>
                  <div role="group" aria-label="Change the ride and watch the board">
                    <p className="mb-2.5 text-[16px] font-[760] text-asphalt max-sm:text-[15px]" style={{ fontStretch: '108%' }}>
                      Change the ride. The board answers.
                    </p>
                    <div className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1.5 sm:flex sm:gap-x-6">
                      <Choice
                        label="Helmet"
                        value={ride.helmet ? 'on' : 'off'}
                        options={[
                          { value: 'on', label: 'On' },
                          { value: 'off', label: 'Off' },
                        ]}
                        onChange={(v) => choose({ ...ride, helmet: v === 'on' })}
                      />
                      <Choice<People>
                        label="People"
                        value={ride.people}
                        options={[
                          { value: 1, label: '1', spoken: 'One person' },
                          { value: 2, label: '2', spoken: 'Two people' },
                          { value: 3, label: '3', spoken: 'Three people' },
                        ]}
                        onChange={(people) => choose({ ...ride, people })}
                      />
                      <Choice
                        label="Speed, km/h"
                        value={ride.speed}
                        options={SPEEDS.map((v) => ({ value: v, label: String(v), spoken: `${v} kilometres per hour` }))}
                        onChange={(speed) => choose({ ...ride, speed })}
                      />
                    </div>
                    <p className="mt-2 text-[13px] leading-snug text-fg-2 xl:hidden">Drawn street, simulated traffic. No real people or plates.</p>
                  </div>
                </Plate>
              </div>
              <p className="max-w-[250px] rounded-[7px] bg-asphalt/85 px-3 py-2 text-[13px] leading-snug text-white max-xl:hidden">
                Drawn street, simulated traffic. No real people or plates.
              </p>
            </div>
          ) : null}
          <p className="sr-only" aria-live="polite">
            {said ? `The LED board says: ${said}` : ''}
          </p>
        </div>
      </div>
    </div>
  )
}
