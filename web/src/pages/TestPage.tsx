/** Give a photo, and our own models say what is wrong in it. They run in this browser: the photo is sent nowhere. */
import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Bike, CircleCheck, CircleX, ImageUp, Loader, Lock, ScanLine } from 'lucide-react'
import { IndianPlate } from '../components/events/PlateCheck'
import { Boxes, PlateCut, says } from '../components/vision/PhotoParts'
import { VahanAnswer } from '../components/vision/VahanAnswer'
import { LedPanel } from '../components/led/LedMatrix'
import { Button, ProvenanceBadge } from '../components/ui/primitives'
import samples from '../content/samples.json'
import { cx } from '../lib/cx'
import { fineTotal, photoFines, rupees } from '../lib/fines'
import { ledForEvent } from '../lib/led'
import { SURE, violationsOf } from '../vision/rules'
import { usePhotoCheck } from '../vision/usePhotoCheck'
import type { PhotoViolation, Progress, SeenBike } from '../vision/types'

const SAMPLE_URL = `${import.meta.env.BASE_URL}samples/`
const GROUPS = [
  { kind: 'no_helmet', label: 'No helmet' },
  { kind: 'triple_riding', label: 'Three on a bike' },
  { kind: 'phone_use', label: 'Phone in the hand' },
  { kind: 'ok', label: 'All good' },
]

const SAYS: Record<PhotoViolation['type'], (n: number) => string> = {
  no_helmet: (n) => (n > 1 ? `${n} people without a helmet` : 'No helmet'),
  triple_riding: () => 'Three on a two-wheeler',
  phone_use: () => 'Phone while riding',
}

function BikeCard({ bike, url, width, n }: { bike: SeenBike; url: string; width: number; n: number | null }) {
  const found = violationsOf(bike)
  const fines = photoFines(found.map((v) => v.type))
  const plate = bike.plate
  const readable = !!plate?.valid && plate.sure >= SURE.read
  return (
    <article className="panel p-5">
      {n ? <p className="mb-1 text-[13.5px] font-[640] text-fg-2">Two-wheeler {n}</p> : null}
      {found.length ? (
        <ul className="space-y-1.5">
          {found.map((v) => (
            <li key={v.type} className="flex items-center gap-2.5 text-violation">
              <CircleX aria-hidden className="size-6 shrink-0" strokeWidth={2.4} />
              <span className="text-[21px] leading-tight font-[740]">{SAYS[v.type](v.count)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-2.5 text-safe">
          <CircleCheck aria-hidden className="size-6" strokeWidth={2.4} />
          <span className="text-[21px] leading-tight font-[740]">Nothing wrong found</span>
        </p>
      )}

      <div className="mt-4 border-t border-line pt-4">
        <h3 className="flex items-center gap-2 text-[14.5px] font-[680]">
          <ScanLine aria-hidden className="size-[18px]" />
          Number plate
        </h3>
        {plate ? (
          <>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <PlateCut url={url} plate={plate} width={width} />
              {readable ? <IndianPlate text={plate.text} /> : <span className="text-[14.5px] text-fg-2">Found, but not clear enough to read.</span>}
            </div>
            {readable ? <VahanAnswer plate={plate.text} /> : null}
          </>
        ) : (
          <p className="mt-1.5 text-[14.5px] text-fg-2">No plate seen in this photo.</p>
        )}
      </div>

      {fines.length ? (
        <div className="mt-4 rounded-[10px] border-2 border-asphalt bg-ink-2 p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[14.5px] font-[680]">Fine under the law</h3>
            <ProvenanceBadge kind="simulated" size="sm" title="This demo does not send real fines." />
          </div>
          <p className="numeral mt-1.5 text-[42px] leading-none">{fineTotal(fines)}</p>
          <ul className="mt-2 space-y-0.5 text-[14px]">
            {fines.map((f) => (
              <li key={f.why} className="flex flex-wrap justify-between gap-x-4">
                <span>{f.why}</span>
                <span className="tabular text-fg-2">
                  {rupees(f.amount)}
                  {f.upTo ? ` to ${rupees(f.upTo)}` : ''}, section {f.section}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[14px] font-[620]">An officer decides. Nothing is sent before that.</p>
        </div>
      ) : null}
    </article>
  )
}

export default function TestPage() {
  const [params, setParams] = useSearchParams()
  const sample = params.get('sample')
  const { state, check } = usePhotoCheck()
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!sample || !samples.some((s) => s.name === sample)) return
    let alive = true
    void fetch(`${SAMPLE_URL}${sample}.jpg`)
      .then((r) => r.blob())
      .then((b) => alive && check(b))
    return () => {
      alive = false
    }
  }, [sample, check])

  const own = (file: File | undefined) => {
    if (!file) return
    setParams({}, { replace: true })
    void check(file)
  }
  const drop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    own(e.dataTransfer.files[0])
  }

  const result = state.at === 'done' ? state.result : null
  const board = useMemo(() => {
    const worst = result?.bikes.flatMap(violationsOf)[0]
    return worst ? ledForEvent(worst.type, 'led-01', { plate: null, speedKmh: null, eventId: 'test' }) : null
  }, [result])
  const url = state.at === 'empty' ? null : state.url

  return (
    <div className="space-y-6">
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section
          aria-label="Photo"
          onDragOver={(e) => {
            e.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={drop}
          className={cx('panel p-4 transition-colors', over && 'bg-ink-3/70')}
        >
          <input ref={input} type="file" accept="image/*" className="sr-only" aria-label="Choose a photo" onChange={(e) => { own(e.target.files?.[0]); e.target.value = '' }} />
          {url ? (
            <div className="relative mx-auto w-fit overflow-hidden rounded-[10px] bg-black">
              <img src={url} alt="The photo being checked" className="block max-h-[min(66vh,640px)] max-w-full" />
              {result ? <Boxes result={result} /> : null}
              {state.at === 'working' ? (
                <p role="status" className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-black/78 px-4 py-3 text-[15px] font-[620] text-white">
                  <Loader aria-hidden className="size-5 shrink-0 animate-spin" />
                  <Steps progress={state.progress} />
                </p>
              ) : null}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="flex min-h-[340px] w-full flex-col items-center justify-center gap-3 rounded-[10px] border-[2.5px] border-dashed border-line-strong bg-ink-2 px-6 text-center hover:border-asphalt"
            >
              <ImageUp aria-hidden className="size-12" strokeWidth={1.7} />
              <span className="font-display text-[24px] font-[700]">Drop a photo here, or click to choose one</span>
              <span className="max-w-[44ch] text-[15px] text-fg-2">One bike, seen from near, with its number plate in the picture.</span>
            </button>
          )}
          <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2">
            {url ? (
              <Button variant="primary" icon={ImageUp} onClick={() => input.current?.click()}>
                Upload another photo
              </Button>
            ) : null}
            <p className="flex items-center gap-1.5 text-[14px] text-fg-2">
              <Lock aria-hidden className="size-4" />
              The photo stays on this device. The models run in your browser.
            </p>
          </div>
        </section>

        <div aria-live="polite" className="space-y-4">
          {state.at === 'failed' ? <p role="alert" className="panel p-5 text-[16px] text-violation">{state.why}</p> : null}
          {result && url ? (
            <>
              {result.bikes.map((b, i) => (
                <BikeCard key={i} bike={b} url={url} width={result.width} n={result.bikes.length > 1 ? i + 1 : null} />
              ))}
              {!result.bikes.length ? (
                <div className="panel p-5">
                  <p className="text-[19px] font-[720]">No two-wheeler with riders found</p>
                  <p className="mt-1 text-[15px] text-fg-2">Try a photo like the ones below: one bike, seen from near.</p>
                  {result.plates.filter((p) => p.valid && p.sure >= SURE.read).map((p) => (
                    <p key={p.text} className="mt-3"><IndianPlate text={p.text} /></p>
                  ))}
                </div>
              ) : null}
              {board ? (
                <div>
                  <LedPanel content={{ lines: board.lines, tone: board.tone, kind: board.kind, photo: null, panel: false, speedLimit: 40 }} />
                  <p className="mt-1.5 text-[13.5px] text-fg-2">What the LED board at the junction would say.</p>
                </div>
              ) : null}
              <p className="text-[13.5px] text-fg-2">
                Checked in {(result.ms / 1000).toFixed(1)} s on this device&apos;s {result.device === 'webgpu' ? 'graphics chip' : 'processor'}. The models can be wrong, so an officer always looks first.
              </p>
            </>
          ) : state.at !== 'failed' ? (
            <div className="panel p-5 sm:p-6">
              <h2 className="font-display text-[22px] font-[700]">What our models say about a photo</h2>
              <ul className="mt-3 space-y-2 text-[16px]">
                {['Who wears no helmet', 'Three people on one bike', 'A phone in the hand', 'The number plate, and the number on it', 'The fine for it, and what the LED board shows'].map((t) => (
                  <li key={t} className="flex items-center gap-2.5">
                    <Bike aria-hidden className="size-5 shrink-0 text-fg-2" />
                    {t}
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-[14.5px] leading-snug text-fg-2">Speed and wrong side need a video, not one photo. See them on the <Link to="/app/live" className="link">Live page</Link>.</p>
            </div>
          ) : null}
        </div>
      </div>

      <section aria-labelledby="like-h" className="panel p-5 sm:p-6">
        <h2 id="like-h" className="font-display text-[22px] font-[700]">
          Upload photos like these
        </h2>
        <p className="mt-1 max-w-[80ch] text-[15px] leading-snug text-fg-2">
          Our models learned from this kind: one bike, from near, in daylight. Click one to test it now. Real road camera pictures from Tamil Nadu, used with permission. The number plates are the real ones, and faces are blurred.
        </p>
        <div className="mt-4 space-y-5">
          {GROUPS.map((g) => (
            <div key={g.kind}>
              <h3 className="text-[15.5px] font-[700]">{g.label}</h3>
              <SampleRow kind={g.kind} current={sample} onPick={(name) => { setParams({ sample: name }, { replace: true }); window.scrollTo({ top: 0, behavior: 'smooth' }) }} />
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

const STEPS = ['Finding the two-wheeler…', 'Looking at each rider…', 'Checking helmets, phone and rider count…', 'Reading the number plate…', 'Working out the fine…']

function Steps({ progress }: { progress: Progress | null }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setI((n) => Math.min(n + 1, STEPS.length - 1)), 700)
    return () => clearInterval(t)
  }, [])
  return <>{progress?.step === 'models' ? says(progress) : STEPS[i]}</>
}

function SampleRow({ kind, current, onPick }: { kind: string; current: string | null; onPick: (name: string) => void }) {
  return (
    <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2.5">
      {samples.filter((s) => s.kind === kind).map((s, i) => (
        <li key={s.name}>
          <button
            type="button"
            onClick={() => onPick(s.name)}
            aria-label={`Test picture ${i + 1}`}
            aria-pressed={current === s.name}
            className={cx('block w-full overflow-hidden rounded-[8px] ring-2 transition-shadow', current === s.name ? 'ring-asphalt' : 'ring-transparent hover:ring-line-strong')}
          >
            <img src={`${SAMPLE_URL}${s.name}.jpg`} alt="" loading="lazy" className="aspect-[4/5] w-full object-cover object-center" />
          </button>
        </li>
      ))}
    </ul>
  )
}
