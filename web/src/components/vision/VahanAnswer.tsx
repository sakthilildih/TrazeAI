/**
 * What happens after the number is read. The numbers in our pictures are real, so this demo never says that one of these
 * vehicles has no insurance: the visitor picks an answer, and sees what TRAZEAI would do with it.
 */
import { useState } from 'react'
import { BadgeCheck, ShieldAlert, ShieldCheck, ShieldX, type LucideIcon } from 'lucide-react'
import { cx } from '../../lib/cx'
import { ProvenanceBadge, Segmented } from '../ui/primitives'

type Answer = 'expired' | 'soon' | 'valid'

const SAYS: Record<Answer, { icon: LucideIcon; tone: string; head: string; date: string; next: string; fine?: string }> = {
  expired: { icon: ShieldX, tone: 'border-violation/50 bg-violation/7 text-violation', head: 'Expired', date: 'Ended 88 days ago', next: 'Needs to be renewed. The owner gets a message, and the fine waits for an officer.', fine: '₹2,000, section 196' },
  soon: { icon: ShieldAlert, tone: 'border-warning/45 bg-warning/8 text-warning', head: '12 days left', date: 'Ends soon', next: 'The owner gets a message to renew in time. No fine.' },
  valid: { icon: ShieldCheck, tone: 'border-safe/40 bg-safe/7 text-safe', head: 'Valid', date: '5 months left', next: 'Everything is fine. Nothing happens.' },
}

export function VahanAnswer({ plate, large }: { plate: string; large?: boolean }) {
  const [answer, setAnswer] = useState<Answer>('expired')
  const s = SAYS[answer]
  const Icon = s.icon
  return (
    <div className="mt-3 rounded-[10px] border border-line bg-ink-2 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h4 className={cx('font-[680]', large ? 'text-[17px]' : 'text-[14.5px]')}>If Vahan says the insurance is</h4>
        <ProvenanceBadge kind="simulated" size="sm" title="This demo has no access to Vahan. These are example answers." />
      </div>
      <div className="mt-2">
        <Segmented<Answer>
          label="Example answer"
          value={answer}
          onChange={setAnswer}
          options={[
            { value: 'expired', label: 'Expired' },
            { value: 'soon', label: 'Ends soon' },
            { value: 'valid', label: 'Valid' },
          ]}
        />
      </div>
      <div aria-live="polite" className="mt-3 grid gap-2.5 sm:grid-cols-2">
        <div className={cx('rounded-[10px] border-2 p-3', s.tone)}>
          <p className="flex items-center gap-2 text-[14.5px] font-[640] text-fg">
            <Icon aria-hidden className={cx('size-6', s.tone.split(' ')[2])} /> Insurance
          </p>
          <p className="mt-1 text-[22px] leading-tight font-[760]">{s.head}</p>
          <p className="text-[13.5px] text-fg-2">{s.date}</p>
        </div>
        <div className="rounded-[10px] border-2 border-line bg-ink-1 p-3">
          <p className="flex items-center gap-2 text-[14.5px] font-[640]">
            <BadgeCheck aria-hidden className="size-6 text-fg-2" /> FC
          </p>
          <p className="mt-1 text-[17px] leading-tight font-[700]">Not needed for a bike</p>
          <p className="text-[13.5px] text-fg-2">Autos, buses and trucks need one</p>
        </div>
      </div>
      <p className="mt-2.5 text-[14.5px] leading-snug font-[620]">{s.next}</p>
      {s.fine ? <p className="mt-0.5 text-[14.5px]">Fine: <b className="font-[700]">{s.fine}</b></p> : null}
      <p className="mt-1.5 text-[13px] leading-snug text-fg-2">Example answers. We have not looked up {plate}: only the government&apos;s Vahan service knows its papers.</p>
    </div>
  )
}
