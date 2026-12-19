import { useState } from 'react'
import { CircleCheck, CircleHelp, CircleX, ScanLine, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { DocStatus, DocumentCheck, DocumentKind, TrazeEvent } from '../../api/types'
import { useEventsState } from '../../store/events'
import { docLabel, docSays, needsFitness } from '../../lib/documents'
import { fineTotal, finesFor } from '../../lib/fines'
import { VEHICLE_LABEL } from '../../lib/format'
import { cx } from '../../lib/cx'
import { Button, ProvenanceBadge } from '../ui/primitives'
import { Dialog } from '../ui/Dialog'
import { EventDetail } from './EventDetail'

/** One plate the camera has just read, and what the papers say. */
export interface PlateRead {
  plate: string
  check: DocumentCheck
  event: TrazeEvent | null
  /** Close-up of the plate, for our own videos. */
  picture?: string
}

const LOOK: Record<DocStatus, { icon: LucideIcon; text: string }> = {
  valid: { icon: CircleCheck, text: 'text-safe' },
  expiring: { icon: TriangleAlert, text: 'text-warning' },
  expired: { icon: CircleX, text: 'text-violation' },
  unknown: { icon: CircleHelp, text: 'text-fg-2' },
}
const ORDER: DocumentKind[] = ['insurance', 'registration_fitness', 'puc']

/** An Indian number plate: white for private vehicles, yellow for the ones that work for money. */
export function IndianPlate({ text, yellow, className }: { text: string; yellow?: boolean; className?: string }) {
  return (
    <span className={cx('inline-flex items-stretch overflow-hidden rounded-[7px] border-[2.5px] border-asphalt', yellow ? 'bg-plate-yellow' : 'bg-white', className)}>
      <span aria-hidden className="flex items-end bg-signblue px-1 pb-0.5 text-[9px] font-[760] text-white">
        IND
      </span>
      <span className="numeral px-2.5 py-1 text-[30px] leading-none tracking-[0.03em] whitespace-nowrap text-asphalt">{text}</span>
    </span>
  )
}

/** Live page: the camera reads a plate, the papers are checked, and an expired one becomes a fine for an officer to approve. */
export function PlateCheck({ read, hint }: { read: PlateRead | null; hint: string }) {
  const { events } = useEventsState()
  const [open, setOpen] = useState(false)
  const event = read?.event ? (events.find((e) => e.id === read.event!.id) ?? read.event) : null
  return (
    <section aria-labelledby="plate-h" className="panel p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="plate-h" className="panel-title flex items-center gap-2">
          <ScanLine aria-hidden className="size-[18px]" />
          Plate check
        </h2>
        <ProvenanceBadge kind="simulated" size="sm" title="The papers come from a made-up register, not from the real Vahan service." />
      </div>
      {read ? (
        <div key={read.plate + read.check.checked_at} aria-live="polite" className="animate-rise">
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            {read.picture ? <img src={read.picture} alt="The plate as the camera sees it" className="h-[46px] rounded-[6px] border border-line" /> : null}
            <IndianPlate text={read.plate} yellow={needsFitness(read.check.vehicle_cls)} />
            <span className="text-[14.5px] text-fg-2">{VEHICLE_LABEL[read.check.vehicle_cls]}</span>
          </div>
          <ul className="mt-3 space-y-1.5">
            {ORDER.map((k) => read.check.documents.find((d) => d.kind === k)!).map((d) => {
              const { icon: Icon, text } = LOOK[d.status]
              const { head, ago } = docSays(d, read.check.checked_at)
              return (
                <li key={d.kind} className="flex items-center gap-2 text-[14.5px]">
                  <Icon aria-hidden className={cx('size-[18px] shrink-0', text)} strokeWidth={2.4} />
                  <span className="min-w-0 flex-1 truncate">{docLabel(d.kind, read.check.vehicle_cls)}</span>
                  <span className={cx('font-[680] whitespace-nowrap', text)}>{d.status === 'expired' ? `${head} ${ago}` : head}</span>
                </li>
              )
            })}
          </ul>
          {event ? (
            <div className="mt-3 flex items-center justify-between gap-3 rounded-[8px] bg-ink-3/70 px-3 py-2">
              <p className="min-w-0 text-[14px] leading-tight">
                <span className="numeral mr-2 text-[26px]">{fineTotal(finesFor(event))}</span>
                {event.review.status === 'pending' ? 'waits for an officer' : event.review.status === 'approved' ? 'approved' : 'rejected'}
              </p>
              <Button size="sm" variant="primary" onClick={() => setOpen(true)}>
                Open
              </Button>
            </div>
          ) : (
            <p className="mt-3 rounded-[8px] bg-safe/9 px-3 py-2.5 text-[14.5px] font-[640] text-safe">Papers in order. Nothing happens.</p>
          )}
        </div>
      ) : (
        <p className="mt-3 text-[14.5px] leading-snug text-fg-2">{hint}</p>
      )}
      <Dialog open={open && !!event} onClose={() => setOpen(false)} title="Expired papers" hideTitle width={980}>
        {event ? <EventDetail event={event} inDialog /> : null}
      </Dialog>
    </section>
  )
}
