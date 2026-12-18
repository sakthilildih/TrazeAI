import { useEffect, useState } from 'react'
import { Camera, Cpu, MonitorDot, Moon, Zap, type LucideIcon } from 'lucide-react'
import { Wiring } from '../components/hardware/Wiring'
import { StatusPill } from '../components/ui/primitives'
import { HARDWARE_SOURCES, HARDWARE_STEPS, NEED_FPS, PARTS, RDK_SPEED, WIRE_KIND, WIRING, type PartId, type WireKind } from '../content/hardware'
import { cx } from '../lib/cx'
import { useReducedMotion } from '../lib/hooks'

const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`

const BUY: { id: PartId; icon: LucideIcon }[] = [
  { id: 'camera', icon: Camera },
  { id: 'rdk', icon: Cpu },
  { id: 'lamp', icon: Moon },
  { id: 'board', icon: MonitorDot },
]
const TOTAL = BUY.reduce((a, b) => a + (PARTS[b.id].price ?? 0), 0)

function Line({ kind, className }: { kind: WireKind; className?: string }) {
  return (
    <span
      aria-hidden
      className={cx('inline-block h-[5px] w-7 shrink-0 rounded-full', className)}
      style={{ background: kind === 'air' ? `repeating-linear-gradient(90deg, ${WIRE_KIND.air.colour} 0 4px, transparent 4px 8px)` : WIRE_KIND[kind].colour }}
    />
  )
}

/** The wiring with the story told in five steps. It plays by itself until someone picks something. */
function Story() {
  const reduced = useReducedMotion()
  const [step, setStep] = useState(0)
  const [part, setPart] = useState<PartId | null>(null)
  const [auto, setAuto] = useState(true)
  const playing = auto && !reduced

  useEffect(() => {
    if (!playing) return
    const id = window.setInterval(() => setStep((s) => (s + 1) % HARDWARE_STEPS.length), 5200)
    return () => window.clearInterval(id)
  }, [playing])

  const p = part ? PARTS[part] : null
  const s = HARDWARE_STEPS[step]
  return (
    <section aria-label="How the parts are wired" className="on-dark overflow-hidden rounded-[var(--radius-panel)] bg-asphalt text-white">
      <div role="tablist" aria-label="Steps" className="flex overflow-x-auto border-b border-white/12">
        {HARDWARE_STEPS.map((x, i) => {
          const on = !part && i === step
          return (
            <button
              key={x.title}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => {
                setAuto(false)
                setPart(null)
                setStep(i)
              }}
              className={cx(
                'relative flex h-14 min-w-max flex-1 items-center justify-center gap-2.5 px-4 text-[15.5px] font-[680] transition-colors',
                on ? 'bg-marigold text-asphalt' : 'text-white/82 hover:bg-white/8 hover:text-white',
              )}
            >
              {i < 4 ? <span className="numeral text-[21px]">{i + 1}</span> : <Zap aria-hidden className="size-[18px]" strokeWidth={2.4} />}
              {x.title}
            </button>
          )
        })}
      </div>
      <div aria-live="polite" className="flex min-h-[104px] flex-wrap items-center gap-x-8 gap-y-3 px-5 py-4 sm:px-6">
        <div className="min-w-0 flex-1 basis-[420px]">
          <h2 className="text-[22px] leading-tight font-[740]">{p ? p.name : s.title}</h2>
          <p className="mt-1 max-w-[76ch] text-[16.5px] leading-snug text-white/85">{p ? p.does : s.text}</p>
        </div>
        {p ? (
          <ul className="flex flex-wrap items-center gap-2 text-[14.5px] font-[600] lg:max-w-[46%] lg:justify-end">
            {p.price ? <li className="numeral mr-2 text-[30px] text-marigold">{rupees(p.price)}</li> : null}
            {p.facts.map((f) => (
              <li key={f} className="rounded-[7px] bg-white/11 px-2.5 py-1">
                {f}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <div className="px-2 pb-2 sm:px-3">
        <Wiring
          step={step}
          part={part}
          onPart={(id) => {
            setAuto(false)
            setPart(id)
          }}
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/12 px-5 py-3.5 text-[14px] text-white/85 sm:px-6">
        {(Object.keys(WIRE_KIND) as WireKind[]).map((k) => (
          <span key={k} className="inline-flex items-center gap-2">
            <Line kind={k} />
            {WIRE_KIND[k].label}
          </span>
        ))}
        <span className="ml-auto text-white/70 max-lg:ml-0">Click a part to see what it does. Ports are moved a little to keep the drawing clear.</span>
      </div>
    </section>
  )
}

function Price() {
  return (
    <section aria-labelledby="price-h" className="panel p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <h2 id="price-h" className="font-display text-[26px] leading-tight font-[700]">
          About ₹{Math.round(TOTAL / 1000)},000 for one road
        </h2>
        <p className="text-[14.5px] text-fg-2">Online prices, December 2026. Pole, power, internet, small parts and fitting are extra.</p>
      </div>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {BUY.map(({ id, icon: Icon }) => (
          <li key={id} className="rounded-[10px] border border-line bg-ink-2 p-4">
            <Icon aria-hidden className="size-7 text-asphalt" strokeWidth={1.9} />
            <p className="numeral mt-3 text-[34px] leading-none">{rupees(PARTS[id].price ?? 0)}</p>
            <p className="mt-2 text-[15px] leading-snug font-[620]">{PARTS[id].name}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

function WireTable() {
  return (
    <section aria-labelledby="wires-h" className="panel overflow-hidden">
      <h2 id="wires-h" className="px-5 pt-5 pb-4 font-display text-[26px] leading-tight font-[700] sm:px-6">
        Wire by wire
      </h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-[15px]">
          <thead className="border-y border-line bg-ink-2 text-[13.5px] text-fg-2">
            <tr>
              <th className="py-2.5 pr-3 pl-5 font-[640] sm:pl-6">From</th>
              <th className="px-3 py-2.5 font-[640]">To</th>
              <th className="px-3 py-2.5 font-[640]">Cable</th>
              <th className="px-3 py-2.5 pr-5 font-[640] sm:pr-6">What it carries</th>
            </tr>
          </thead>
          <tbody>
            {WIRING.map((w) => (
              <tr key={w.from + w.to} className="border-b border-line last:border-0">
                <td className="py-3 pr-3 pl-5 font-[640] sm:pl-6">
                  <span className="flex items-center gap-3">
                    <Line kind={w.kind} className="ring-1 ring-black/15" />
                    {w.from}
                  </span>
                </td>
                <td className="px-3 py-3 font-[640]">{w.to}</td>
                <td className="px-3 py-3 text-fg-2">{w.cable}</td>
                <td className="px-3 py-3 pr-5 text-fg-2 sm:pr-6">{w.carries}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Speed() {
  const most = 80
  return (
    <section aria-labelledby="speed-h" className="panel p-5 sm:p-6">
      <h2 id="speed-h" className="font-display text-[26px] leading-tight font-[700]">
        Is the RDK X3 fast enough?
      </h2>
      <p className="mt-1.5 text-[16px] leading-snug text-fg-2">
        TRAZEAI looks at {NEED_FPS} pictures a second. That leaves time for about {Math.floor(RDK_SPEED[0].fps - NEED_FPS)} more close looks at heads and plates every second.
      </p>
      <dl className="mt-5 space-y-4">
        {RDK_SPEED.map((r) => (
          <div key={r.what}>
            <dt className="flex flex-wrap items-baseline justify-between gap-x-4 text-[15.5px]">
              <span className="font-[640]">
                {r.what} <span className="font-[480] text-fg-2">with {r.model}</span>
              </span>
              <span className="tabular font-[700]">{Math.round(r.fps)} pictures a second</span>
            </dt>
            <dd aria-hidden className="relative mt-1.5 h-3 rounded-full bg-ink-3">
              <span className="absolute inset-y-0 left-0 rounded-full bg-safe-mark" style={{ width: `${(r.fps / most) * 100}%` }} />
              <span className="absolute -inset-y-1 w-[3px] bg-asphalt" style={{ left: `${(NEED_FPS / most) * 100}%` }} />
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 flex items-center gap-2 text-[14px] text-fg-2">
        <span aria-hidden className="h-4 w-[3px] bg-asphalt" />
        What we need. Measured by the maker of the board, not by us.
      </p>
    </section>
  )
}

export default function HardwarePage() {
  return (
    <div className="space-y-5">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[16px] text-fg">
        <StatusPill tone="info">Planned setup</StatusPill>
        The software is built and runs on a laptop today. These parts are the next step.
      </p>
      <Story />
      <Price />
      <WireTable />
      <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        <Speed />
        <section aria-labelledby="src-h" className="panel p-5 sm:p-6">
          <h2 id="src-h" className="panel-title">
            Where these facts come from
          </h2>
          <ul className="mt-3 space-y-2.5 text-[15px]">
            {HARDWARE_SOURCES.map((s) => (
              <li key={s.href}>
                <a href={s.href} target="_blank" rel="noreferrer" className="link">
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[14.5px] leading-snug text-fg-2">Our own models have not run on an RDK X3 yet.</p>
        </section>
      </div>
    </div>
  )
}
