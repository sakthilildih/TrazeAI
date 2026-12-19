import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { ImageUp, Loader } from 'lucide-react'
import { api } from '../api'
import type { DocumentCheck, DocumentKind } from '../api/types'
import { IndianPlate } from '../components/events/PlateCheck'
import { Boxes, PlateCut, says } from '../components/vision/PhotoParts'
import { VahanAnswer } from '../components/vision/VahanAnswer'
import { Button, PlateText, ProvenanceBadge, StatusPill } from '../components/ui/primitives'
import { LEGAL_BASIS } from '../content/project'
import samples from '../content/samples.json'
import { cx } from '../lib/cx'
import { docLabel, docSays, needsFitness } from '../lib/documents'
import { VEHICLE_LABEL } from '../lib/format'
import { useAsync } from '../lib/hooks'
import { DOC_TONE } from '../lib/tones'
import { SURE } from '../vision/rules'
import { usePhotoCheck } from '../vision/usePhotoCheck'

const SAMPLE_URL = `${import.meta.env.BASE_URL}samples/`
const KINDS: DocumentKind[] = ['insurance', 'registration_fitness', 'puc']
const PICTURES = samples.filter((s) => s.plate)

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: ReactNode }) {
  return (
    <li className="flex gap-3.5">
      <span aria-hidden className={cx('numeral flex size-8 shrink-0 items-center justify-center rounded-full text-[17px]', done ? 'bg-asphalt text-white' : 'border-2 border-line-strong text-fg-3')}>
        {n}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <h3 className={cx('text-[16.5px] font-[700]', !done && 'text-fg-3')}>{title}</h3>
        {done ? <div className="animate-rise">{children}</div> : null}
      </div>
    </li>
  )
}

/** A picture from the road goes in. My models find the plate and read it, then the papers are checked. All of it runs here. */
function PictureToPapers() {
  const [params, setParams] = useSearchParams()
  const wanted = params.get('sample')
  const sample = params.has('own') ? null : (PICTURES.find((s) => s.name === wanted) ?? PICTURES[5])
  const { state, check } = usePhotoCheck()
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!sample) return
    let alive = true
    void fetch(`${SAMPLE_URL}${sample.name}.jpg`)
      .then((r) => r.blob())
      .then((b) => alive && check(b))
    return () => {
      alive = false
    }
  }, [sample, check])

  const result = state.at === 'done' ? state.result : null
  const plate = result ? ([...result.bikes.flatMap((b) => b.plate ?? []), ...result.plates].sort((a, b) => Number(b.valid) - Number(a.valid) || b.sure - a.sure)[0] ?? null) : null
  const readable = !!plate?.valid && plate.sure >= SURE.read
  const url = state.at === 'empty' ? null : state.url

  return (
    <section aria-labelledby="check-h" className="panel p-5 sm:p-6">
      <h2 id="check-h" className="font-display text-[24px] leading-tight font-[700]">
        From a road picture to the insurance
      </h2>
      <p className="mt-1 text-[15px] text-fg-2">Pick a picture. My models find the plate and read the number, live in your browser.</p>
      <ul aria-label="Pictures" className="mt-4 flex gap-2.5 overflow-x-auto p-0.5 pb-2">
        {PICTURES.map((s, i) => (
          <li key={s.name} className="shrink-0">
            <button
              type="button"
              aria-label={`Picture ${i + 1}`}
              aria-pressed={s === sample}
              onClick={() => setParams({ sample: s.name }, { replace: true })}
              className={cx('block overflow-hidden rounded-[8px] ring-2', s === sample ? 'ring-asphalt' : 'ring-transparent hover:ring-line-strong')}
            >
              <img src={`${SAMPLE_URL}${s.name}.jpg`} alt="" loading="lazy" className="h-[104px] w-[84px] object-cover" />
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-4 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div>
          <input ref={input} type="file" accept="image/*" className="sr-only" aria-label="Choose a photo" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setParams({ own: '1' }, { replace: true }); void check(f) } }} />
          {url ? (
            <div className="relative mx-auto w-fit overflow-hidden rounded-[10px] bg-black">
              <img src={url} alt="The picture being checked" className="block max-h-[560px] max-w-full" />
              {result ? <Boxes result={result} /> : null}
              {state.at === 'working' ? (
                <p role="status" className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-black/78 px-4 py-3 text-[15px] font-[620] text-white">
                  <Loader aria-hidden className="size-5 shrink-0 animate-spin" />
                  {says(state.progress)}
                </p>
              ) : null}
            </div>
          ) : null}
          <Button icon={ImageUp} className="mt-3" onClick={() => input.current?.click()}>
            Use your own photo
          </Button>
          {state.at === 'failed' ? <p role="alert" className="mt-2 text-[15px] text-violation">{state.why}</p> : null}
        </div>
        <ol aria-live="polite" className="space-y-5">
          <Step n={1} title="My model finds the number plate" done={!!result}>
            {plate && url && result ? <PlateCut url={url} plate={plate} width={result.width} className="mt-2 h-[84px] max-w-full" /> : <p className="mt-1 text-[15px] text-fg-2">No plate found in this picture.</p>}
          </Step>
          <Step n={2} title="OCR reads the number" done={!!plate}>
            {plate && readable ? (
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <IndianPlate text={plate.text} />
                <span className="tabular text-[14.5px] text-fg-2">{Math.round(plate.sure * 100)}% sure</span>
              </div>
            ) : (
              <p className="mt-1 text-[15px] text-fg-2">Not clear enough to read. TRAZEAI does not guess a number.</p>
            )}
          </Step>
          <Step n={3} title="The number goes to Vahan, the answer comes back" done={readable}>
            {plate ? <VahanAnswer plate={plate.text} large /> : null}
          </Step>
        </ol>
      </div>
      <p className="mt-4 border-t border-line pt-3 text-[13.5px] text-fg-2">Real road camera pictures from Tamil Nadu, used with permission. Faces are blurred.</p>
    </section>
  )
}

const TILE: Record<DocumentKind, string> = { insurance: 'No insurance', registration_fitness: 'No FC or registration', puc: 'No pollution certificate' }

/** Vehicles seen today whose papers have run out. */
function SeenToday() {
  const flags = useAsync('doc-flags', () => api.listDocumentFlags())
  const [kind, setKind] = useState<DocumentKind>('insurance')
  const expired = useMemo(() => {
    const by: Record<DocumentKind, DocumentCheck[]> = { insurance: [], registration_fitness: [], puc: [] }
    for (const c of flags.data ?? []) for (const d of c.documents) if (d.status === 'expired') by[d.kind].push(c)
    return by
  }, [flags.data])

  return (
    <section aria-labelledby="seen-h" className="panel overflow-hidden">
      <div className="px-5 pt-5 sm:px-6">
        <h2 id="seen-h" className="panel-title">
          Seen on the road today with expired papers
        </h2>
        <p className="mt-0.5 text-[14px] text-fg-2">Made-up vehicles. With the real Vahan service this list fills itself from the plates the cameras read.</p>
      </div>
      <div role="group" aria-label="Which papers" className="grid grid-cols-3 gap-2.5 p-5 sm:gap-3 sm:px-6">
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
            className={cx(
              'rounded-[10px] border-2 px-3 py-3 text-left transition-colors sm:px-4',
              kind === k ? 'border-asphalt bg-ink-3/70' : 'border-line bg-ink-1 hover:border-line-strong hover:bg-ink-2',
            )}
          >
            <span className="numeral block text-[32px] leading-none text-fg">{flags.data ? expired[k].length : '…'}</span>
            <span className="mt-1.5 block text-[14px] leading-tight font-[620] text-fg">{TILE[k]}</span>
          </button>
        ))}
      </div>
      <ul className="max-h-[420px] overflow-y-auto border-t border-line">
        {expired[kind].map((c, i) => {
          const doc = c.documents.find((d) => d.kind === kind)!
          return (
            <li key={`${c.plate_masked}-${i}`} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-line px-5 py-3 last:border-0 sm:px-6">
              <PlateText className={cx('w-[118px] justify-center', needsFitness(c.vehicle_cls) && '!bg-plate-yellow')}>{c.plate_masked}</PlateText>
              <span className="w-[120px] text-[15px] font-[600]">{VEHICLE_LABEL[c.vehicle_cls]}</span>
              <span className="tabular text-[14px] text-fg-2">
                {docLabel(kind, c.vehicle_cls)} {docSays(doc, c.checked_at).date.replace(/^E/, 'e')}
              </span>
              <StatusPill tone={DOC_TONE.expired} className="ml-auto !py-0.5 text-[12.5px]">
                {docSays(doc, c.checked_at).ago}
              </StatusPill>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default function DocumentsPage() {
  return (
    <div className="space-y-5">
      <p className="hatch-sim rounded-[10px] border border-sim/50 px-5 py-3.5 text-[15px] leading-snug">
        <ProvenanceBadge kind="simulated" size="sm" className="mr-2.5" />
        The number plates are real and my models read them. The papers are example answers: the real check needs access to Vahan, the government's vehicle database.
      </p>
      <PictureToPapers />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <SeenToday />
        <section aria-labelledby="why-h" className="panel p-5 sm:p-6">
          <h2 id="why-h" className="panel-title">
            Why it matters
          </h2>
          <p className="numeral mt-3 text-[64px] leading-none text-violation">22%</p>
          <p className="mt-2 text-[16px] leading-snug">
            or so of road accidents involve a vehicle without insurance. When one of them hits somebody, no insurer pays.
          </p>
          <p className="mt-1.5 text-[13px] text-fg-2">Supreme Court of India, 4 August 2026, 2026 INSC 793.</p>
          <h3 className="mt-6 text-[15px] font-[680]">Who needs an FC?</h3>
          <p className="mt-1 text-[15px] leading-snug text-fg-2">
            Autos, buses and trucks need a fitness certificate. Private bikes and cars do not: their registration is valid for 15 years.
          </p>
          <h3 className="mt-6 text-[15px] font-[680]">Is checking by camera allowed?</h3>
          <ul className="mt-1.5 space-y-1 text-[14px] leading-snug text-fg-2">
            {LEGAL_BASIS.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
