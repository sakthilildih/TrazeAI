import { Ambulance, BellRing, Check, FileSearch, MonitorDot, MoveUpRight, ScanText, UserCheck, Vote, type LucideIcon } from 'lucide-react'
import type { FlowStep } from '../../content/flow'

const ICON: Record<string, LucideIcon> = { votes: Vote, officer: UserCheck, ocr: ScanText, vahan: FileSearch, against: MoveUpRight, board: MonitorDot, alert: BellRing, yes: Check, ambulance: Ambulance }

const FLOW_URL = `${import.meta.env.BASE_URL}flow/`

/** A picture of one step, or its sign on a dark field. */
export function StepPicture({ step }: { step: FlowStep }) {
  const Icon = ICON[step.id] ?? Check
  return step.picture ? (
    <img src={`${FLOW_URL}${step.picture}.webp`} alt="" loading="lazy" className="aspect-[16/10] w-full object-cover" />
  ) : (
    <span aria-hidden className="flex aspect-[16/10] w-full items-center justify-center bg-asphalt">
      <Icon className="size-14 text-white" strokeWidth={1.8} />
    </span>
  )
}

/** The steps of one violation, in order. */
export function FlowSteps({ steps }: { steps: FlowStep[] }) {
  return (
    <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
      {steps.map((s, i) => (
        <li key={s.id} className="overflow-hidden rounded-[10px] border-2 border-line bg-ink-1">
          <div className="relative">
            <StepPicture step={s} />
            <span aria-hidden className="numeral absolute top-2 left-2 flex size-8 items-center justify-center rounded-full bg-asphalt text-[17px] text-white ring-2 ring-white">
              {i + 1}
            </span>
          </div>
          <div className="p-3">
            <h4 className="text-[16px] leading-tight font-[700]">{s.title}</h4>
            <p className="mt-1 text-[14px] leading-snug text-fg-2">{s.text}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}
