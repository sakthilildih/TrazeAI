import { ExternalLink } from 'lucide-react'
import type { CrashDetails } from '../../api/types'
import { cx } from '../../lib/cx'
import { VEHICLE_LABEL } from '../../lib/format'
import { CASHLESS, payerFor } from '../../lib/treatment'
import { PlateText, ProvenanceBadge, StatusPill } from '../ui/primitives'

/** The number plates answer the hospital's first question: who pays. */
export function WhoPays({
  vehicles,
  examples,
}: {
  vehicles: CrashDetails['vehicles']
  /** The pictures show real vehicles, so it must be clear that these records are not theirs. */
  examples?: boolean
}) {
  return (
    <section aria-labelledby="pay-h" className="panel flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 id="pay-h" className="panel-title">
          Who pays the hospital
        </h2>
        <ProvenanceBadge kind="simulated" size="sm" title="The insurance check is a simulated Vahan service with fake records." />
      </div>
      <p className="mt-2 text-[15px] leading-snug text-fg">
        <strong className="font-[680]">Not the patient.</strong> Each victim gets up to {CASHLESS.limit} of treatment without paying, for {CASHLESS.days} days. The
        plates show who settles the bill.
      </p>
      {examples ? <p className="mt-3 text-[13.5px] font-[620] text-sim">Example records, not those of the vehicles in the pictures.</p> : null}
      <ul className={cx('space-y-2.5', examples ? 'mt-2' : 'mt-4')}>
        {vehicles.map((v) => {
          const p = payerFor(v.documents)
          return (
            <li key={v.track_id} className="rounded-[8px] border border-line p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <span className="flex items-center gap-2.5 text-[15px] font-[660]">
                  {VEHICLE_LABEL[v.cls]}
                  {v.plate ? <PlateText className="text-[12px]">{v.plate.masked}</PlateText> : <span className="text-[13px] font-normal text-fg-2">plate not read</span>}
                </span>
                <StatusPill tone={p.insured == null ? 'neutral' : p.insured ? 'safe' : 'violation'}>{p.status}</StatusPill>
              </div>
              <p className="mt-1.5 text-[14px] text-fg-2">{p.pays}</p>
            </li>
          )
        })}
      </ul>
      <p className="mt-auto pt-4 text-[13px] leading-snug text-fg-2">
        The police decide who was at fault. Rule:{' '}
        <a href={CASHLESS.url} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1">
          {CASHLESS.name} <ExternalLink aria-hidden className="size-3 shrink-0" />
        </a>
      </p>
    </section>
  )
}
