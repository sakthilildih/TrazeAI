import type { ReactNode } from 'react'
import type { TrazeEvent } from '../../api/types'
import { osdStamp } from '../../lib/format'
import { eventHeadline } from '../../lib/eventText'
import { CLOSE_CAMERA, isRoadTest } from '../../lib/clips'
import { cx } from '../../lib/cx'
import { EventIcon } from '../ui/EventIcon'
import { PlateText } from '../ui/primitives'
import { labelOf } from '../../lib/label'

/** Real evidence: two pictures the engine cut out, with faces and plates blurred into them. */
function RealEvidence({ event, cameraName, className, children }: { event: TrazeEvent; cameraName: string; className?: string; children?: ReactNode }) {
  const { snapshot_url, close_up_url, subject_box: box, credit } = event.evidence
  const [text, colour] = labelOf(event)
  const part = (v: number) => `${Math.min(100, Math.max(0, v * 100))}%`
  return (
    <figure className={cx('@container', className)}>
      <div className={cx('grid gap-2', close_up_url && '@xl:grid-cols-[minmax(0,2.9fr)_minmax(0,1fr)]')}>
        <div className="relative aspect-video overflow-hidden rounded-[8px] bg-ink-3">
          <img src={snapshot_url} alt={`${eventHeadline(event)}. Frame from the video${isRoadTest(event.camera_id) ? '' : ', faces and plates blurred'}.`} className="absolute inset-0 size-full object-cover" />
          {box ? (
            <div
              aria-hidden
              className="absolute rounded-[3px] shadow-[0_0_0_2px_rgb(255_255_255/0.85)]"
              style={{ left: part(box[0]), top: part(box[1]), width: part(box[2] - box[0]), height: part(box[3] - box[1]), border: `3px solid ${colour}` }}
            >
              <span
                className={cx('absolute left-[-3px] px-2 py-0.5 text-[14px] font-bold whitespace-nowrap max-sm:text-[12px]', box[1] > 0.12 ? 'bottom-full mb-1' : 'top-full mt-1')}
                style={{ background: colour, color: event.type === 'overspeed' ? '#20242b' : '#fff' }}
              >
                {text}
              </span>
            </div>
          ) : null}
          <p className="tabular absolute inset-x-0 top-0 flex justify-between gap-3 bg-asphalt/75 px-3 py-1 text-[13px] font-[620] text-white">
            <span>{cameraName}</span>
            <span>{osdStamp(new Date(event.ts).getTime())}</span>
          </p>
          {children}
        </div>
        {close_up_url ? (
          <div className="grid grid-cols-2 gap-2 @xl:grid-cols-1 @xl:grid-rows-[minmax(0,1fr)_auto]">
            <div className="relative overflow-hidden rounded-[8px] bg-ink-3 @max-xl:aspect-square">
              <img src={close_up_url} alt={`The same vehicle close up${isRoadTest(event.camera_id) ? '' : ', faces blurred'}`} className="absolute inset-0 size-full object-cover" />
            </div>
            <div className="flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-[8px] bg-ink-3 px-3 py-3 text-center">
              <span className="text-[13px] text-fg-2">Number plate</span>
              {event.evidence.plate_crop_url ? (
                <>
                  <img src={event.evidence.plate_crop_url} alt="The plate close up" className="max-h-[64px] rounded-[4px]" />
                  {event.vehicle?.plate ? <PlateText className="!text-[16px]">{event.vehicle.plate.text ?? event.vehicle.plate.masked}</PlateText> : null}
                </>
              ) : (
                <span className="text-[14px] leading-snug font-[650]">Too small to read here</span>
              )}
            </div>
          </div>
        ) : null}
      </div>
      <figcaption className="mt-1.5 text-[13px] text-fg-2">
        <span className="font-[620] text-fg">{event.camera_id === CLOSE_CAMERA ? 'Real road camera picture.' : isRoadTest(event.camera_id) ? 'My own road test.' : 'Frame from a real public video.'}</span> {credit ? `${credit}.` : null}
      </figcaption>
    </figure>
  )
}

/** Evidence of an event. A staged crash has no pictures when its files are not on this computer. */
export function EvidenceFrame(props: Parameters<typeof RealEvidence>[0]) {
  if (!props.event.evidence.snapshot_url.startsWith('mock:')) return <RealEvidence {...props} />
  return (
    <div className={cx('flex aspect-video flex-col items-center justify-center gap-3 rounded-[8px] bg-ink-3 p-6 text-center text-[15px] text-fg-2', props.className)}>
      <EventIcon type={props.event.type} size="lg" />
      <p>The pictures of this example are not on this computer. The details below are complete.</p>
    </div>
  )
}
