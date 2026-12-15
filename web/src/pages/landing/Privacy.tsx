import { useEffect, useState } from 'react'
import blurred from '../../assets/stills/evidence-blurred.webp'
import clear from '../../assets/stills/evidence-clear.webp'
import { PlateText } from '../../components/ui/primitives'
import { LEGAL_BASIS } from '../../content/project'
import { cx } from '../../lib/cx'
import { Lead, Section, Title, Wide } from './Section'

const REASONS = ['Check the evidence before deciding', 'The plate reading looks wrong', 'Requested by a supervisor']
const SECONDS = 10

const RULES: [string, string][] = [
  ['Blurred unless there is a reason', 'Faces and plates are blurred on screen and in every export. Lists show only the state and district.'],
  ['Every look is logged', 'Revealing evidence needs a role and a reason, and lasts 60 seconds. Every message on the board is logged too, and can be taken back.'],
  ['A person decides', 'No fine goes out without a human approval. Speed and pedestrian data are for feedback and road design.'],
  ['No face recognition, ever', 'Nobody is identified by their face, nobody is followed from camera to camera, and evidence is deleted after a set period.'],
]

interface LogLine {
  id: number
  time: string
  text: string
}

/** Lets a visitor reveal a drawn rider the way a reviewer would: with a reason, for a short time, on the record. */
function RevealDemo() {
  const [reason, setReason] = useState(REASONS[0])
  const [left, setLeft] = useState(0)
  const [log, setLog] = useState<LogLine[]>([])
  const open = left > 0

  useEffect(() => {
    if (!open) return
    const t = window.setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    return () => window.clearInterval(t)
  }, [open])

  const reveal = () => {
    setLeft(SECONDS)
    const time = new Date().toLocaleTimeString('en-GB', { hour12: false })
    setLog((l) => [{ id: (l[0]?.id ?? 0) + 1, time, text: `You revealed the evidence. Reason: ${reason.toLowerCase()}.` }, ...l].slice(0, 3))
  }

  return (
    <div className="overflow-hidden rounded-[14px] border-[2.5px] border-asphalt bg-white">
      <div className="relative bg-asphalt">
        <img src={blurred} alt={open ? '' : 'Drawn evidence picture of a rider without a helmet. The face is blurred.'} width={1000} height={800} loading="lazy" className="block aspect-[5/4] w-full object-cover" />
        <img
          src={clear}
          alt={open ? 'The same picture with the face visible.' : ''}
          width={1000}
          height={800}
          loading="lazy"
          className={cx('absolute inset-0 size-full object-cover transition-opacity duration-300', open ? 'opacity-100' : 'opacity-0')}
        />
        <PlateText className="absolute bottom-4 left-4 !text-[17px]">{open ? 'TN 74 XX 0000' : 'TN 74 •• ••••'}</PlateText>
        {open ? <p className="absolute right-4 bottom-4 rounded-[6px] bg-marigold px-2.5 py-1 text-[15px] font-[700] text-asphalt">Blurs again in {left} s</p> : null}
      </div>
      <div className="p-5">
        <fieldset disabled={open} className="space-y-1.5 disabled:opacity-55">
          <legend className="mb-2 text-[16px] font-[740] text-asphalt">Why do you need to see this rider?</legend>
          {REASONS.map((r) => (
            <label key={r} className="flex min-h-8 cursor-pointer items-center gap-2.5 text-[15.5px] text-fg">
              <input type="radio" name="demo-reason" checked={reason === r} onChange={() => setReason(r)} className="size-[18px] accent-asphalt" />
              {r}
            </label>
          ))}
        </fieldset>
        <button
          type="button"
          onClick={open ? () => setLeft(0) : reveal}
          className="mt-4 inline-flex h-11 items-center rounded-[var(--radius-control)] bg-asphalt px-5 text-[16px] font-[680] text-white transition-colors hover:bg-asphalt-3"
        >
          {open ? 'Blur again now' : `Reveal for ${SECONDS} seconds`}
        </button>
        <div className="mt-5 min-h-[92px] border-t border-line pt-4" aria-live="polite">
          <p className="text-[15px] font-[680] text-asphalt">Audit log</p>
          {log.length ? (
            <ul className="mt-1.5 space-y-1 text-[14.5px] leading-snug text-fg-2">
              {log.map((l) => (
                <li key={l.id}>
                  <span className="tabular mr-2 font-[620] text-asphalt">{l.time}</span>
                  {l.text}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1.5 text-[14.5px] text-fg-2">Nobody has looked yet. Reveal the picture and your look is written here.</p>
          )}
        </div>
      </div>
    </div>
  )
}

export function Privacy() {
  return (
    <Section id="privacy">
      <Wide>
        <div className="grid gap-x-20 gap-y-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,500px)]">
          <div>
            <Title id="privacy-h">It watches the riding, not the rider.</Title>
            <Lead className="text-fg-2">Built to catch dangerous riding, not to watch people. Try looking at this rider the way a reviewer would.</Lead>
            <dl className="mt-12 grid gap-x-10 gap-y-9 sm:grid-cols-2">
              {RULES.map(([term, text]) => (
                <div key={term}>
                  <dt className="text-[19px] leading-tight font-[740] text-asphalt" style={{ fontStretch: '104%' }}>
                    {term}
                  </dt>
                  <dd className="mt-2 text-[16px] leading-[1.5] text-fg-2">{text}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-12 max-w-[70ch] text-[14.5px] leading-[1.55] text-fg-2">
              <span className="font-[680] text-asphalt">Legal basis.</span> {LEGAL_BASIS.slice(0, 3).join('; ')}. Not giving way at a crossing falls under {LEGAL_BASIS[3]}.
            </p>
          </div>
          <RevealDemo />
        </div>
      </Wide>
    </Section>
  )
}
