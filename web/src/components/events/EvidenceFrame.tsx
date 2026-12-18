import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { TrazeEvent } from '../../api/types'
import { osdStamp } from '../../lib/format'
import { cx } from '../../lib/cx'
import { EventIcon } from '../ui/EventIcon'
import { PlateText } from '../ui/primitives'
import { riderPicture, widePicture } from './picture'

/** Copies a drawn picture onto the page after the first paint. Grey until it is ready. */
function Picture({ make, label, className, onFail }: { make: () => HTMLCanvasElement | null; label: string; className?: string; onFail?: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let alive = true
    const fonts = Promise.race([document.fonts.load('700 30px "Archivo Variable"'), new Promise((r) => setTimeout(r, 900))])
    // a timer, not a frame: frames stop in a background tab
    void Promise.all([fonts, new Promise((r) => setTimeout(r, 30))]).then(() => {
      const c = ref.current
      if (!alive || !c) return
      const p = make()
      if (!p) return onFail?.()
      c.width = p.width
      c.height = p.height
      c.getContext('2d')?.drawImage(p, 0, 0)
    })
    return () => {
      alive = false
    }
  }, [make, onFail])
  return <canvas ref={ref} width={16} height={9} role="img" aria-label={label} className={cx('block size-full bg-ink-3 object-cover', className)} />
}

/**
 * Mock evidence, laid out like an e-challan: the wide picture, the riders close up and the plate.
 * Drawn from the 3D street, so it is always marked as an illustration. Faces in the close-up and
 * the plate are blurred unless `revealed`.
 */
export function EvidenceFrame({
  event,
  revealed,
  plateText,
  cameraName,
  className,
  children,
}: {
  event: TrazeEvent
  revealed: boolean
  plateText: string | null
  cameraName: string
  className?: string
  children?: ReactNode
}) {
  const [failed, setFailed] = useState(false)
  // the picture belongs to the event's id; a review or a board display does not change it
  const latest = useRef(event)
  useEffect(() => {
    latest.current = event
  })
  const wide = useCallback(() => widePicture(latest.current), [])
  const riders = useCallback(() => riderPicture(latest.current, { size: 480, blurred: !revealed }), [revealed])
  const fail = useCallback(() => setFailed(true), [])

  const plate = revealed && plateText ? plateText : (event.vehicle?.plate?.masked ?? null)
  const hasRiders = !failed && event.type !== 'crash' && event.vehicle?.cls === 'two_wheeler'
  const side = hasRiders || plate

  return (
    <figure className={cx('@container', className)}>
      <div className={cx('grid gap-2', side && '@xl:grid-cols-[minmax(0,2.9fr)_minmax(0,1fr)]')}>
        <div className="relative aspect-video overflow-hidden rounded-[8px] bg-ink-3">
          {failed ? (
            <div className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center text-[15px] text-fg-2">
              <EventIcon type={event.type} size="lg" />
              <p>This browser cannot draw the picture. The details below are complete.</p>
            </div>
          ) : (
            <>
              <Picture key={event.id} make={wide} onFail={fail} label="Drawn evidence picture, faces blurred" />
              <p className="tabular absolute inset-x-0 top-0 flex justify-between gap-3 bg-asphalt/75 px-3 py-1 text-[13px] font-[620] text-white">
                <span>{cameraName}</span>
                <span>{osdStamp(new Date(event.ts).getTime())}</span>
              </p>
              {children}
            </>
          )}
        </div>
        {side ? (
          <div className={cx('grid gap-2', hasRiders && plate && 'grid-cols-2 @xl:grid-cols-1 @xl:grid-rows-[minmax(0,1fr)_auto]')}>
            {hasRiders ? (
              <div className="relative overflow-hidden rounded-[8px] bg-ink-3 @max-xl:aspect-square">
                <div className="absolute inset-0">
                  <Picture key={event.id} make={riders} label={`Drawn close-up of the riders, faces ${revealed ? 'visible' : 'blurred'}`} />
                </div>
              </div>
            ) : null}
            {plate ? (
              <div className="flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-[8px] bg-ink-3 px-2 py-3">
                <span className="text-[13px] text-fg-2">Number plate</span>
                <PlateText className="!text-[17px]">{plate}</PlateText>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      <figcaption className="mt-1.5 text-[13px] font-[620] text-sim">Illustration, not a real snapshot</figcaption>
    </figure>
  )
}
