import { Gavel } from 'lucide-react'
import type { TrazeEvent } from '../../api/types'
import { fineTotal, finesFor, rupees } from '../../lib/fines'
import { cx } from '../../lib/cx'
import { ProvenanceBadge } from '../ui/primitives'

/** What the law asks for this case, and where it stands. Nothing is sent before an officer says yes. */
export function FineBox({ event }: { event: TrazeEvent }) {
  const fines = finesFor(event)
  if (!fines.length) return null
  const { status } = event.review
  const sent = event.audit.some((a) => a.action === 'echallan')
  const says =
    status === 'pending'
      ? 'Waits for an officer. Nothing is sent before that.'
      : status === 'rejected'
        ? 'Rejected. No fine.'
        : sent
          ? 'Approved. The fine goes to the owner of the vehicle.'
          : 'Approved. A warning only, as set for this board.'
  return (
    <section aria-label="Fine" className={cx('rounded-[10px] border-2 p-4', status === 'approved' && sent ? 'border-safe bg-safe/6' : status === 'rejected' ? 'border-line bg-ink-2' : 'border-marigold bg-marigold-3/60')}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="panel-title flex items-center gap-2">
          <Gavel aria-hidden className="size-[18px]" />
          Fine
        </h3>
        <ProvenanceBadge kind="simulated" size="sm" title="This demo does not send real fines." />
      </div>
      <p className={cx('numeral mt-2 text-[46px] leading-none', status === 'rejected' && 'text-fg-3 line-through')}>{fineTotal(fines)}</p>
      <ul className="mt-2.5 space-y-1 text-[14.5px]">
        {fines.map((f) => (
          <li key={f.section + f.why} className="flex flex-wrap justify-between gap-x-4">
            <span className="font-[640]">{f.why}</span>
            <span className="tabular text-fg-2">
              {rupees(f.amount)}
              {f.upTo ? ` to ${rupees(f.upTo)}` : ''}, section {f.section}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[14.5px] leading-snug font-[620]">{says}</p>
      <p className="mt-1.5 text-[12.5px] leading-snug text-fg-2">First offence, Motor Vehicles Act 1988 as changed in 2019. The state can set its own amount.</p>
    </section>
  )
}
