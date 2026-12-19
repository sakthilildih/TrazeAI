/** The technical flow diagram: one trunk, two branches, seven checks, one officer, three outputs. With real pictures. */
import { useState } from 'react'
import { Ambulance, ArrowDown, ArrowRight, Check, Database, MonitorDot, ReceiptIndianRupee, UserCheck, Vote, type LucideIcon } from 'lucide-react'
import { FlowSteps } from '../components/flow/FlowSteps'
import { BRANCHES, MODELS, TRUNK, type Branch, type Node } from '../content/architecture'
import { LANES, type LaneId } from '../content/flow'
import { cx } from '../lib/cx'

const FLOW_URL = `${import.meta.env.BASE_URL}flow/`
const CROP = BRANCHES.filter((b) => b.from === 'crop')
const TRACK = BRANCHES.filter((b) => b.from === 'track')

const ENDS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: MonitorDot, title: 'LED board', text: 'The surest alerts, without waiting' },
  { icon: ReceiptIndianRupee, title: 'Fine', text: 'With picture and section of the law' },
  { icon: Ambulance, title: 'Ambulance', text: 'Called by itself after a crash. Simulated' },
]

function Box({ node, dark }: { node: Node; dark?: boolean }) {
  return (
    <>
      <img src={`${FLOW_URL}${node.picture}.webp`} alt="" className="aspect-[16/10] w-full object-cover" />
      <span className="block p-3">
        <span className="block text-[16px] leading-tight font-[720]">{node.title}</span>
        <span className={cx('mt-1 inline-block rounded-[5px] px-1.5 py-0.5 text-[13px] leading-snug font-[680]', dark ? 'bg-asphalt text-white' : 'bg-ink-3 text-asphalt')}>{node.tech}</span>
        {node.facts.map((f) => (
          <span key={f} className="mt-1 block text-[13.5px] leading-snug text-fg-2">
            {f}
          </span>
        ))}
      </span>
    </>
  )
}

/** The line that splits into one arrow for each box below it. */
function Split({ n }: { n: number }) {
  return (
    <div aria-hidden className="hidden lg:block">
      <div className="mx-auto h-5 w-[3px] bg-asphalt" />
      <div className="grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {Array.from({ length: n }, (_, i) => (
          <div key={i} className="relative h-6">
            <span className={cx('absolute top-0 h-[3px] bg-asphalt', i === 0 ? 'right-0 left-1/2' : i === n - 1 ? 'right-1/2 left-0' : 'inset-x-0')} />
            <span className="absolute top-0 left-1/2 h-4 w-[3px] -translate-x-1/2 bg-asphalt" />
            <span className="absolute bottom-0 left-1/2 size-0 -translate-x-1/2 border-x-[7px] border-t-[9px] border-x-transparent border-t-asphalt" />
          </div>
        ))}
      </div>
    </div>
  )
}

function Down() {
  return <ArrowDown aria-hidden className="mx-auto my-2 size-8 text-asphalt" strokeWidth={3} />
}

function Lanes({ title, text, branches, open, onOpen }: { title: string; text: string; branches: Branch[]; open: LaneId; onOpen: (l: LaneId) => void }) {
  return (
    <div>
      <div className="mx-auto w-fit max-w-full rounded-[10px] border-[3px] border-asphalt bg-asphalt px-5 py-2.5 text-center text-white">
        <p className="text-[17px] font-[720]">{title}</p>
        <p className="text-[14px] text-white/85">{text}</p>
      </div>
      <Split n={branches.length} />
      <ArrowDown aria-hidden className="mx-auto my-2 size-7 lg:hidden" strokeWidth={3} />
      <ul className={cx('grid gap-3 sm:grid-cols-2', branches.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
        {branches.map((b) => (
          <li key={b.lane}>
            <button
              type="button"
              aria-pressed={open === b.lane}
              onClick={() => onOpen(b.lane)}
              className={cx('flex h-full w-full flex-col overflow-hidden rounded-[10px] border-[3px] bg-ink-1 text-left', open === b.lane ? 'border-asphalt' : 'border-line hover:border-line-strong')}
            >
              <Box node={b.node} />
              <span className="mt-auto block w-full space-y-2 border-t-2 border-dashed border-line-strong bg-ink-2 p-3 text-[13.5px] leading-snug">
                <span className="block">
                  <b className="font-[700]">Output: </b>
                  {b.output}
                </span>
                <span className="flex gap-1.5">
                  <Vote aria-hidden className="mt-px size-4 shrink-0" />
                  <span>
                    <b className="font-[700]">Rule: </b>
                    {b.rule}
                  </span>
                </span>
                <span className="flex gap-1.5 text-safe">
                  <Check aria-hidden className="mt-px size-4 shrink-0" strokeWidth={3} />
                  <span className="font-[620]">{b.result}</span>
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function ArchitecturePage() {
  const [open, setOpen] = useState<LaneId>('no_helmet')
  const lane = LANES.find((l) => l.id === open)!
  return (
    <div className="space-y-6">
      <section aria-labelledby="flow-h" className="panel p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
          <h2 id="flow-h" className="font-display text-[26px] leading-tight font-[700]">
            9 AI models, 7 rules, one officer
          </h2>
          <p className="text-[15px] text-fg-2">5 models I trained myself. Click a check to see its steps.</p>
        </div>

        <ol className="mt-5 grid gap-x-7 gap-y-3 sm:grid-cols-2 lg:grid-cols-5">
          {TRUNK.map((n, i) => (
            <li key={n.title} className="relative rounded-[10px] border-[3px] border-asphalt bg-ink-1">
              <div className="overflow-hidden rounded-[7px]">
                <Box node={n} dark />
              </div>
              {i < TRUNK.length - 1 ? <ArrowRight aria-hidden className="absolute top-[24%] -right-[29px] hidden size-7 lg:block" strokeWidth={3.4} /> : null}
            </li>
          ))}
        </ol>
        <Down />

        <div className="space-y-7">
          <Lanes title="Path A: every enlarged bike" text="4 checks look at the people, the phone and the plate" branches={CROP} open={open} onOpen={setOpen} />
          <Lanes title="Path B: every tracked vehicle" text="3 checks look at how it moves, and at crashes" branches={TRACK} open={open} onOpen={setOpen} />
        </div>
        <Down />

        <div className="grid items-stretch gap-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1.5fr)]">
          <div className="rounded-[10px] border-[3px] border-asphalt p-4">
            <Database aria-hidden className="size-8" />
            <p className="mt-1.5 text-[17px] font-[720]">Event</p>
            <p className="text-[14px] leading-snug text-fg-2">Type, time, track ID, score, votes and 3 pictures. Faces are blurred with YuNet.</p>
          </div>
          <ArrowRight aria-hidden className="size-8 self-center justify-self-center max-lg:rotate-90" strokeWidth={3} />
          <div className="rounded-[10px] border-[3px] border-asphalt bg-ink-2 p-4">
            <UserCheck aria-hidden className="size-8" />
            <p className="mt-1.5 text-[17px] font-[720]">Officer on the dashboard</p>
            <p className="text-[14px] leading-snug">Yes or no. Every click is written down.</p>
          </div>
          <ArrowRight aria-hidden className="size-8 self-center justify-self-center max-lg:rotate-90" strokeWidth={3} />
          <ul className="on-dark grid gap-2">
            {ENDS.map((e) => (
              <li key={e.title} className="flex items-center gap-3 rounded-[10px] bg-asphalt px-4 py-2.5 text-white">
                <e.icon aria-hidden className="size-6 shrink-0 text-white" />
                <span className="text-[14px] leading-snug">
                  <b className="block text-[15.5px] font-[700]">{e.title}</b>
                  {e.text}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-live="polite" aria-labelledby="steps-h" className="panel p-5 sm:p-6">
        <h2 id="steps-h" className="mb-3 font-display text-[22px] font-[700]">
          {lane.name}, step by step
        </h2>
        <FlowSteps key={lane.id} steps={lane.steps} />
      </section>

      <section aria-labelledby="models-h" className="panel p-5 sm:p-6">
        <h2 id="models-h" className="font-display text-[22px] font-[700]">
          The 9 models
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-[14.5px]">
            <thead>
              <tr className="border-y border-line text-[13px] text-fg-2">
                {['Model', 'What it does', 'Network', 'Input, pixels', 'Learned from', 'Trained by'].map((h) => (
                  <th key={h} scope="col" className="py-2 pr-4 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {MODELS.map((m) => (
                <tr key={m.name} className="border-b border-line last:border-0">
                  <th scope="row" className="py-2.5 pr-4 font-[700]">{m.name}</th>
                  <td className="py-2.5 pr-4">{m.job}</td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">{m.net}</td>
                  <td className="tabular py-2.5 pr-4">{m.input}</td>
                  <td className="py-2.5 pr-4 text-fg-2">{m.data}</td>
                  <td className="py-2.5">{m.ours ? <span className="rounded-[5px] bg-asphalt px-2 py-0.5 text-[13px] font-[700] text-white">Me</span> : <span className="text-fg-2">Ready made</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="rounded-[10px] bg-ink-3/70 p-4">
            <h3 className="text-[16.5px] font-[700]">Why zoom, and how it differs from SAHI</h3>
            <p className="mt-1 text-[14.5px] leading-snug">SAHI cuts the whole frame into tiles and runs the model on all of them. TRAZEAI cuts only where a bike is. A small phone or head becomes large, and empty road costs nothing.</p>
          </div>
          <div className="rounded-[10px] bg-ink-2 p-4">
            <h3 className="text-[16.5px] font-[700]">What it is built with</h3>
            <p className="mt-1 text-[14.5px] leading-snug">Engine: Python, PyTorch, OpenCV. Dashboard: React and TypeScript. The test and crash pages run my models in the browser with ONNX Runtime on WebGPU. The crash check is the newest one and still gives false alarms, so it stays experimental.</p>
          </div>
        </div>
        <p className="mt-4 text-[13.5px] text-fg-2">The wide pictures are from public road videos, the close ones from a road camera in Tamil Nadu, used with permission. Faces are blurred.</p>
      </section>
    </div>
  )
}
