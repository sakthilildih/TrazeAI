/** Give a photo, and our own models say what is wrong in it. They run in this browser: the photo is sent nowhere. */
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Bike, CircleCheck, CircleX, ImageUp, Loader, Lock, ScanLine } from 'lucide-react'
import { api } from '../api'
import { IndianPlate } from '../components/events/PlateCheck'
import { LedPanel } from '../components/led/LedMatrix'
import { Button, ProvenanceBadge } from '../components/ui/primitives'
import samples from '../content/samples.json'
import { cx } from '../lib/cx'
import { docLabel, docSays } from '../lib/documents'
import { fineTotal, photoFines, rupees } from '../lib/fines'
import { useAsync } from '../lib/hooks'
import { ledForEvent } from '../lib/led'
import { checkPhoto, openPhoto } from '../vision/client'
import { SURE, violationsOf } from '../vision/rules'
import type { Box, PhotoResult, PhotoViolation, Progress, SeenBike, SeenPlate } from '../vision/types'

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

type State =
  | { at: 'empty' }
  | { at: 'working'; url: string; progress: Progress | null }
  | { at: 'done'; url: string; result: PhotoResult }
  | { at: 'failed'; url: string | null; why: string }

function Boxes({ result }: { result: PhotoResult }) {
  const { width, height } = result
  const line = Math.max(width, height) / 260
  const rect = ([x1, y1, x2, y2]: Box, colour: string, key: string, label?: string) => (
    <g key={key}>
      <rect x={x1} y={y1} width={x2 - x1} height={y2 - y1} rx={line} fill="none" stroke={colour} strokeWidth={line} />
      {label ? (
        <>
          <rect x={x1} y={Math.max(0, y1 - line * 8)} width={label.length * line * 4.1 + line * 4} height={line * 8} rx={line} fill={colour} />
          <text x={x1 + line * 2} y={Math.max(0, y1 - line * 8) + line * 6} fontSize={line * 6.4} fontWeight={700} fill="#fff">
            {label}
          </text>
        </>
      ) : null}
    </g>
  )
  return (
    <svg viewBox={`0 0 ${width} ${height}`} aria-hidden className="absolute inset-0 size-full">
      {result.bikes.flatMap((b, i) => [
        rect(b.box, violationsOf(b).length ? '#d9303a' : '#12a065', `b${i}`),
        ...b.heads.map((h, j) => (h.helmet || h.bare >= SURE.bare ? rect(h.box, h.helmet ? '#12a065' : '#d9303a', `h${i}-${j}`, h.helmet ? 'Helmet' : 'No helmet') : null)),
        b.phone ? rect(b.phone.box, '#d9303a', `p${i}`, 'Phone') : null,
        b.plate ? rect(b.plate.box, '#0b57c4', `n${i}`) : null,
      ])}
      {result.plates.map((p, i) => rect(p.box, '#0b57c4', `o${i}`))}
    </svg>
  )
}

function Papers({ plate }: { plate: SeenPlate }) {
  const demo = plate.text.startsWith('TN 00 ')
  const check = useAsync(`test-${plate.text}`, () => (demo ? api.lookupDocuments(plate.text) : Promise.resolve(null)))
  if (!demo) return <p className="mt-3 text-[14px] leading-snug text-fg-2">Insurance and FC: not asked. Only Vahan knows a real number, and this demo has no access to it.</p>
  const c = !check.loading && !check.error ? check.data : null
  if (!c) return null
  return (
    <div className="mt-3 rounded-[8px] bg-ink-2 p-3">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-[14.5px] font-[680]">Its papers</h4>
        <ProvenanceBadge kind="simulated" size="sm" title="From a made-up register, not from the real Vahan service." />
      </div>
      <ul className="mt-1.5 grid gap-x-5 gap-y-1 text-[14px] sm:grid-cols-2">
        {c.documents.map((d) => (
          <li key={d.kind} className="flex justify-between gap-3">
            <span>{docLabel(d.kind, c.vehicle_cls)}</span>
            <span className={cx('font-[680]', d.status === 'expired' ? 'text-violation' : d.status === 'valid' ? 'text-safe' : 'text-warning')}>{docSays(d, c.checked_at).head}</span>
          </li>
        ))}
      </ul>
    </div>
  )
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
            {readable ? <Papers plate={plate} /> : null}
          </>
        ) : (
          <p className="mt-1.5 text-[14.5px] text-fg-2">No plate seen in this photo.</p>
        )}
      </div>

      {fines.length ? (
        <div className="mt-4 rounded-[10px] border-2 border-marigold bg-marigold-3/60 p-4">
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

/** The plate cut out of the photo, as the models got it. */
function PlateCut({ url, plate, width }: { url: string; plate: SeenPlate; width: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const img = new Image()
    img.onload = () => {
      const c = ref.current
      if (!c) return
      const [x1, y1, x2, y2] = plate.box.map((v) => (v * img.naturalWidth) / width)
      c.height = 92
      c.width = Math.round((92 * (x2 - x1)) / (y2 - y1))
      c.getContext('2d')?.drawImage(img, x1, y1, x2 - x1, y2 - y1, 0, 0, c.width, c.height)
    }
    img.src = url
  }, [url, plate, width])
  return <canvas ref={ref} role="img" aria-label="The plate cut out of the photo" className="h-[46px] rounded-[6px] border border-line" />
}

const says = (p: Progress | null) =>
  !p ? 'Opening the photo…' : p.step === 'models' ? `Loading our models, once only: ${Math.round((100 * p.loaded) / p.total)}%` : p.step === 'riders' ? 'Looking at the riders…' : 'Reading the number plate…'

export default function TestPage() {
  const [params, setParams] = useSearchParams()
  const sample = params.get('sample')
  const [state, setState] = useState<State>({ at: 'empty' })
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const run = useRef(0)

  const check = useCallback(async (file: Blob) => {
    const mine = ++run.current
    const url = URL.createObjectURL(file)
    const set = (s: State) => mine === run.current && setState(s)
    set({ at: 'working', url, progress: null })
    let bitmap: ImageBitmap
    try {
      bitmap = await openPhoto(file)
    } catch {
      return set({ at: 'failed', url: null, why: 'This file is not a photo the browser can open. Use a JPG or PNG.' })
    }
    try {
      set({ at: 'done', url, result: await checkPhoto(bitmap, (progress) => set({ at: 'working', url, progress })) })
    } catch (e) {
      set({ at: 'failed', url, why: e instanceof Error ? e.message : 'The models could not run in this browser.' })
    }
  }, [])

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
          className={cx('panel p-4 transition-colors', over && 'bg-marigold-3')}
        >
          <input ref={input} type="file" accept="image/*" className="sr-only" aria-label="Choose a photo" onChange={(e) => { own(e.target.files?.[0]); e.target.value = '' }} />
          {url ? (
            <div className="relative mx-auto w-fit overflow-hidden rounded-[10px] bg-black">
              <img src={url} alt="The photo being checked" className="block max-h-[min(66vh,640px)] max-w-full" />
              {result ? <Boxes result={result} /> : null}
              {state.at === 'working' ? (
                <p role="status" className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-black/78 px-4 py-3 text-[15px] font-[620] text-white">
                  <Loader aria-hidden className="size-5 shrink-0 animate-spin" />
                  {says(state.progress)}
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
          Our models learned from this kind: one bike, from near, in daylight. Click one to test it now. Real road camera pictures from Tamil Nadu, used with permission. The number plates are invented to protect the riders.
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
            className={cx('block w-full overflow-hidden rounded-[8px] ring-2 transition-shadow', current === s.name ? 'ring-marigold' : 'ring-transparent hover:ring-asphalt')}
          >
            <img src={`${SAMPLE_URL}${s.name}.jpg`} alt="" loading="lazy" className="aspect-[4/5] w-full object-cover object-center" />
          </button>
        </li>
      ))}
    </ul>
  )
}
