/** Real pictures of every violation, to look at and to test. The second tab is the queue an officer works through. */
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowRight, CirclePlay, ScanSearch } from 'lucide-react'
import type { TrazeEvent } from '../api/types'
import { ReviewQueue } from '../components/events/ReviewQueue'
import { RoadSign, type SignName } from '../components/signs/RoadSign'
import { Segmented } from '../components/ui/primitives'
import { FlowSteps } from '../components/flow/FlowSteps'
import { LANES } from '../content/flow'
import oneway from '../content/oneway.json'
import samples from '../content/samples.json'
import tests from '../content/test-results.json'
import { isSure } from '../lib/boardPolicy'
import { CLIPS, loadClip } from '../lib/clips'
import { cx } from '../lib/cx'
import { photoFines, rupees } from '../lib/fines'
import { labelOf } from '../lib/label'
import { useEventsState } from '../store/events'

const SAMPLE_URL = `${import.meta.env.BASE_URL}samples/`

type Kind = 'no_helmet' | 'triple_riding' | 'phone_use' | 'wrong_side' | 'overspeed' | 'papers' | 'crash'

const KINDS: { kind: Kind; sign: SignName; name: string; how: string; fine: string }[] = [
  { kind: 'no_helmet', sign: 'helmet', name: 'No helmet', how: 'Our helmet model looks at every head on the bike, the rider and the people behind.', fine: '₹1,000, section 194D' },
  { kind: 'triple_riding', sign: 'triple', name: 'Three on a bike', how: 'One model looks at the whole bike, another counts the heads.', fine: '₹1,000, section 194C' },
  { kind: 'phone_use', sign: 'phone', name: 'Phone', how: 'Our phone model looks for a phone in the hand or at the ear. Experimental.', fine: '₹1,000 to ₹5,000, section 184' },
  { kind: 'wrong_side', sign: 'wrong-side', name: 'Wrong side', how: 'The camera watches which way the traffic goes and learns the direction of the road by itself. Who rides against it is marked.', fine: '₹1,000 to ₹5,000, section 184' },
  { kind: 'overspeed', sign: 'speed', name: 'Speed', how: 'Lane lines have a known length, so pixels become metres. Metres in a second give the speed.', fine: 'No fine. The board tells the rider' },
  { kind: 'papers', sign: 'documents', name: 'Insurance and FC', how: 'The camera reads the number plate. The number gives the papers, and the papers say what has run out.', fine: 'Insurance ₹2,000, section 196. FC ₹2,000 to ₹5,000, section 192' },
  { kind: 'crash', sign: 'crash', name: 'Crash', how: 'Our crash model looks at every vehicle. When it finds a crash, TRAZEAI calls the nearest ambulance by itself.', fine: 'No fine' },
]

const CARD = 'group flex h-full flex-col overflow-hidden rounded-[10px] border-2 border-line bg-ink-1 transition-colors hover:border-asphalt'
const DO = 'mt-auto flex items-center gap-1.5 pt-2 text-[14.5px] font-[680] text-asphalt'

/** A close picture. Clicking it runs the models on it. */
function SampleCard({ s, papers }: { s: (typeof samples)[number]; papers?: boolean }) {
  const fines = photoFines(s.found.map((f) => f.type) as Parameters<typeof photoFines>[0])
  return (
    <Link to={`/app/${papers ? 'documents' : 'test'}?sample=${s.name}`} className={CARD}>
      <img src={`${SAMPLE_URL}${s.name}.jpg`} alt="" loading="lazy" className="aspect-[4/5] w-full object-cover" />
      <span className="flex flex-1 flex-col gap-1 p-3">
        {s.plate ? (
          <>
            <img src={`${SAMPLE_URL}${s.name}-plate.webp`} alt="The number plate" loading="lazy" className="h-11 w-fit rounded-[4px] border border-line" />
            <span className="text-[15px] font-[700]">{s.plate}</span>
          </>
        ) : (
          <span className="text-[13.5px] text-fg-2">Plate not readable</span>
        )}
        <span className="text-[14px] leading-snug text-fg-2">{!papers && fines.length ? `Fine from ${rupees(fines.reduce((n, f) => n + f.amount, 0))}` : null}</span>
        <span className={DO}>
          <ScanSearch aria-hidden className="size-4" /> {papers ? 'Check its papers' : 'Test it'}
        </span>
      </span>
    </Link>
  )
}

/** A moment in one of the road videos. Clicking it plays that moment. */
function VideoCard({ e, second }: { e: TrazeEvent; second: number }) {
  const clip = CLIPS.find((c) => c.cameraId === e.camera_id)
  const [text, colour] = labelOf(e)
  const box = e.evidence.subject_box
  return (
    <Link to={`/app/live?source=${clip?.key}&t=${Math.max(0, second - 2).toFixed(1)}`} className={CARD}>
      <span className="relative block aspect-video overflow-hidden">
        <img src={e.evidence.snapshot_url} alt="" loading="lazy" className="size-full object-cover" />
        {box ? (
          <span aria-hidden className="absolute rounded-[3px] border-3" style={{ borderColor: colour, left: `${box[0] * 100}%`, top: `${box[1] * 100}%`, width: `${(box[2] - box[0]) * 100}%`, height: `${(box[3] - box[1]) * 100}%` }} />
        ) : null}
      </span>
      <span className="flex flex-1 flex-col gap-1 p-3">
        <span className="text-[17px] font-[720]">{text}</span>
        <span className="text-[14px] text-fg-2">
          {clip?.name}, second {Math.round(second)}
        </span>
        <span className={DO}>
          <CirclePlay aria-hidden className="size-4" /> Watch it in the video
        </span>
      </span>
    </Link>
  )
}

const CRASH_PICTURES = [['06', 'Before'], ['15', 'The model finds the crash'], ['24', 'After']] as const

const ONEWAY_URL = `${import.meta.env.BASE_URL}oneway/`

/** A wrong-way rider in a public video. The box turns red when the rule was sure. */
function OneWayCard({ c, n }: { c: (typeof oneway)[number]; n: number }) {
  const [playing, setPlaying] = useState(false)
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-[10px] border-2 border-line bg-ink-1">
      <div className="relative aspect-video bg-black">
        {playing ? (
          <video src={`${ONEWAY_URL}${c.name}.mp4`} autoPlay muted loop playsInline controls aria-label={`Clip ${n}: a rider against the traffic`} className="size-full" />
        ) : (
          <button type="button" onClick={() => setPlaying(true)} aria-label={`Play clip ${n}`} className="group block size-full">
            <img src={`${ONEWAY_URL}${c.name}.webp`} alt="" loading="lazy" className="size-full object-cover" />
            <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[14.5px] font-[700] text-asphalt group-hover:bg-asphalt group-hover:text-white">
              <CirclePlay aria-hidden className="size-4.5" /> Play
            </span>
          </button>
        )}
      </div>
      <p className="p-3 text-[14px] leading-snug text-fg-2">
        <b className="font-[700] text-fg">Clip {n}.</b> Sure after {c.at} s. The direction came from {c.learned} vehicles.
      </p>
    </article>
  )
}

function Examples() {
  const [params, setParams] = useSearchParams()
  const { events } = useEventsState()
  const now = KINDS.find((k) => k.kind === params.get('kind')) ?? KINDS[0]

  const [seconds, setSeconds] = useState<Record<string, number>>({})

  useEffect(() => {
    void Promise.all(CLIPS.map(loadClip)).then((all) => setSeconds(Object.fromEntries(all.flatMap((c) => ('file' in c ? (c.file.events ?? []) : [])).map((v) => [v.id, v.t]))))
  }, [])

  const inVideo = events.filter((e) => e.type === now.kind && CLIPS.some((c) => c.cameraId === e.camera_id) && e.confidence >= 0.65).sort((a, b) => b.confidence - a.confidence)
  const close = now.kind === 'papers' ? samples.filter((s) => s.plate) : samples.filter((s) => s.kind === now.kind || s.found.some((f) => f.type === now.kind && s.kind !== 'no_helmet' && now.kind !== 'no_helmet'))

  return (
    <div className="space-y-5">
      <div role="tablist" aria-label="Violation" className="flex gap-2 overflow-x-auto pb-1 max-sm:-mx-4 max-sm:px-4">
        {KINDS.map((k) => (
          <button
            key={k.kind}
            type="button"
            role="tab"
            aria-selected={k === now}
            onClick={() => setParams({ kind: k.kind }, { replace: true })}
            className={cx(
              'flex shrink-0 items-center gap-2.5 rounded-[10px] border-2 py-2 pr-4 pl-2.5 text-[16px] font-[680] transition-colors',
              k === now ? 'border-asphalt bg-asphalt text-white' : 'border-line bg-ink-1 hover:border-asphalt',
            )}
          >
            <RoadSign name={k.sign} className="size-8" />
            {k.name}
          </button>
        ))}
      </div>

      <section aria-label={now.name} className="panel p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
          <div className="max-w-[70ch]">
            <h2 className="font-display text-[26px] leading-tight font-[700]">{now.name}</h2>
            <p className="mt-1.5 text-[16px] leading-snug">{now.how}</p>
          </div>
          <p className="rounded-[8px] bg-ink-2 px-3.5 py-2 text-[14.5px]">
            <span className="text-fg-2">Fine: </span>
            <b className="font-[680]">{now.fine}</b>
          </p>
        </div>

        {close.length ? (
          <>
            <ul className="mt-5 grid grid-cols-2 gap-3.5 sm:grid-cols-[repeat(auto-fill,minmax(172px,1fr))]">
              {close.map((s) => (
                <li key={s.name}>
                  <SampleCard s={s} papers={now.kind === 'papers'} />
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[13.5px] text-fg-2">
              Real road camera pictures from Tamil Nadu, used with permission. Faces are blurred. The number under each plate is what our OCR read.
            </p>
          </>
        ) : null}

        {now.kind === 'wrong_side' ? (
          <>
            <h3 className="mt-6 text-[18px] font-[700]">{oneway.length} real riders our rule found. Play them and check</h3>
            <p className="mt-1 max-w-[80ch] text-[15px] leading-snug text-fg-2">
              The green arrow is the direction the system learned. The box turns red when it is sure. In {tests.wrong_side.minutes} minutes of this video it found {tests.wrong_side.caught[0]} of {tests.wrong_side.caught[1]} such riders and raised{' '}
              {tests.wrong_side.right[1] - tests.wrong_side.right[0] || 'no'} false alarms.
            </p>
            <ul className="mt-3 grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
              {oneway.map((c, i) => (
                <li key={c.name}>
                  <OneWayCard c={c} n={i + 1} />
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[13.5px] text-fg-2">Video: CATTAC wrong-way cycling, Apache 2.0. Heads and plates are blurred.</p>
          </>
        ) : null}

        {inVideo.length ? (
          <>
            {close.length || now.kind === 'wrong_side' ? <h3 className="mt-7 text-[18px] font-[700]">In our road videos</h3> : null}
            <ul className={cx('grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3', close.length || now.kind === 'wrong_side' ? 'mt-3' : 'mt-5')}>
              {inVideo.map((e) => (
                <li key={e.id}>
                  <VideoCard e={e} second={seconds[e.id] ?? 0} />
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {now.kind === 'crash' ? (
          <>
            <ul className="mt-5 grid gap-3.5 sm:grid-cols-3">
              {CRASH_PICTURES.map(([n, label]) => (
                <li key={n}>
                  <Link to="/app/crash" className={CARD}>
                    <img src={`${import.meta.env.BASE_URL}crash/jilin/${n}.jpg`} alt="" loading="lazy" className="aspect-video w-full object-cover" />
                    <span className="p-3 text-[15.5px] font-[680]">{label}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[13.5px] text-fg-2">Real video from Wikimedia Commons, public domain. Our crash model never saw it in training. On the crash page it runs live.</p>
          </>
        ) : null}

        <div className="mt-7 border-t border-line pt-5">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h3 className="text-[20px] font-[700]">What our pipeline does here</h3>
            <Link to="/app/architecture" className="link text-[15px] font-[640]">See the whole architecture</Link>
          </div>
          <FlowSteps steps={LANES.find((l) => l.id === now.kind)!.steps} />
        </div>

        <p className="mt-6 border-t border-line pt-4">
          <Link to={now.kind === 'crash' ? '/app/crash' : now.kind === 'papers' ? '/app/documents' : close.length ? '/app/test' : '/app/live'} className="link inline-flex items-center gap-1.5 text-[16px] font-[680]">
            {now.kind === 'crash' ? 'Run the crash model' : now.kind === 'papers' ? 'From a picture to the insurance' : close.length ? 'Upload your own photo' : 'Open the live page'}
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        </p>
      </section>
    </div>
  )
}

export default function ViolationsPage() {
  const [params, setParams] = useSearchParams()
  const { events } = useEventsState()
  const view = params.get('view') === 'queue' ? 'queue' : 'pictures'
  const waiting = events.filter((e) => e.review.status === 'pending' && isSure(e)).length
  return (
    <div className="space-y-4">
      <Segmented<'pictures' | 'queue'>
        label="View"
        value={view}
        onChange={(v) => setParams(v === 'queue' ? { view: 'queue' } : {}, { replace: true })}
        options={[
          { value: 'pictures', label: 'Real pictures' },
          { value: 'queue', label: <>Review queue <span className="tabular text-fg-3">{waiting}</span></> },
        ]}
      />
      {view === 'queue' ? <ReviewQueue /> : <Examples />}
    </div>
  )
}
