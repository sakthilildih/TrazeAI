import { Cite } from '../../components/content/ProjectContent'
import { RoadSign } from '../../components/signs/RoadSign'
import { ExperimentalBadge, ProvenanceBadge } from '../../components/ui/primitives'
import { MODULES, type Module } from '../../content/project'
import { cx } from '../../lib/cx'
import { Lead, Section, Title, Wide } from './Section'

const byCode = (...codes: string[]) => codes.map((c) => MODULES.find((m) => m.code === c)!)

/** Grouped by what happens after a check fires, which is what decides how a rider is treated. */
const GROUPS = [
  { title: 'A person reviews these before any fine', checks: byCode('F1', 'F2', 'F4', 'F5') },
  { title: 'These become feedback and safer roads, never fines', checks: byCode('F3', 'F6') },
  { title: 'These go to the control room', checks: byCode('F7', 'F8') },
]

/**
 * One check as a road sign on its pole. On a wide screen the poles stand on the ground line shared
 * by their row; on a phone the sign stands beside its text.
 */
function Check({ m }: { m: Module }) {
  return (
    <li className="grid grid-cols-[84px_1fr] gap-x-5 sm:flex sm:flex-col">
      <div className="relative flex flex-col items-start border-asphalt sm:border-b-[3px]">
        <RoadSign name={m.sign} className="relative z-10 size-[84px] sm:size-[clamp(104px,9vw,132px)]" />
        <div className="relative -mt-1 flex w-[84px] flex-1 justify-center max-sm:min-h-[44px] sm:h-[58px] sm:w-[clamp(104px,9vw,132px)] sm:flex-none">
          <span aria-hidden className="h-full w-[7px] bg-[linear-gradient(90deg,#8b949f,#bcc3cb_45%,#7c8590)] sm:w-[9px]" />
          <span className="absolute top-2.5 rounded-[3px] border-[2px] border-asphalt bg-white px-1.5 text-[14px] leading-[21px] font-[760] text-asphalt" style={{ fontStretch: '82%' }}>
            {m.code}
          </span>
        </div>
      </div>
      <div className="flex flex-col max-sm:pb-9">
        <h4 className="text-[20px] leading-tight font-[740] text-asphalt sm:mt-4" style={{ fontStretch: '104%' }}>
          {m.name}
        </h4>
        <p className="mt-2 text-[16px] leading-[1.5] text-fg-2">{m.body}</p>
        {m.why ? (
          <p className="mt-3 text-[15px] leading-[1.45] font-[560] text-asphalt">
            {m.why.text}
            <Cite n={m.why.cite} />
          </p>
        ) : null}
        {m.outcome === 'experimental' ? <ExperimentalBadge className="mt-3 self-start" /> : null}
        {m.outcome === 'simulated' ? <ProvenanceBadge kind="simulated" className="mt-3 self-start" title="Uses a simulated Vahan service with fake records in this demo." /> : null}
      </div>
    </li>
  )
}

function Group({ title, checks, className }: { title: string; checks: Module[]; className?: string }) {
  return (
    <div className={className}>
      <h3 className="max-w-[26ch] text-[clamp(19px,1.6vw,23px)] leading-[1.2] font-[720] text-asphalt lg:min-h-[2.4em]" style={{ fontStretch: '108%' }}>
        {title}
      </h3>
      <ul className={cx('mt-8 grid gap-x-8 border-asphalt max-sm:border-b-[3px] sm:grid-cols-2 sm:gap-y-12', checks.length > 2 && 'lg:grid-cols-4')}>
        {checks.map((m) => (
          <Check key={m.code} m={m} />
        ))}
      </ul>
    </div>
  )
}

export function Checks() {
  return (
    <Section id="checks">
      <Wide>
        <Title id="checks-h">Nine checks on one ordinary camera.</Title>
        <Lead className="text-fg-2">
          Each check follows a vehicle or a person across many frames and speaks up only when enough of them agree. What happens next depends on the check, so they are grouped
          that way here.
        </Lead>
        <Group {...GROUPS[0]} className="mt-12 sm:mt-16" />
        <div className="mt-14 grid gap-x-8 gap-y-14 sm:mt-20 sm:gap-y-20 lg:grid-cols-2">
          <Group {...GROUPS[1]} />
          <Group {...GROUPS[2]} />
        </div>
      </Wide>
    </Section>
  )
}
