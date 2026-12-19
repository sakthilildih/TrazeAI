/** Real pictures of every violation, to look at and to test. The second tab is the queue an officer works through. */
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowRight, CirclePlay, ScanSearch } from 'lucide-react'
import type { EvidenceMoment, TrazeEvent } from '../api/types'
import { ReviewQueue } from '../components/events/ReviewQueue'
import { RoadSign, type SignName } from '../components/signs/RoadSign'
import { ProvenanceBadge, Segmented } from '../components/ui/primitives'
import samples from '../content/samples.json'
import { isSure } from '../lib/boardPolicy'
import { CLIPS, CLOSE_CAMERA, loadClip, loadCrashPictures } from '../lib/clips'
import { cx } from '../lib/cx'
import { docLabel } from '../lib/documents'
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
  { kind: 'crash', sign: 'crash', name: 'Crash', how: 'An officer says yes, and the nearest ambulance gets the call and the place.', fine: 'No fine' },
]

const CARD = 'group flex h-full flex-col overflow-hidden rounded-[10px] border-2 border-line bg-ink-1 transition-colors hover:border-asphalt'
const DO = 'mt-auto flex items-center gap-1.5 pt-2 text-[14.5px] font-[680] text-asphalt'

/** A close picture. Clicking it runs the models on it. */
function SampleCard({ s, note }: { s: (typeof samples)[number]; note?: string }) {
  const fines = photoFines(s.found.map((f) => f.type) as Parameters<typeof photoFines>[0])
  return (
    <Link to={`/app/test?sample=${s.name}`} className={CARD}>
      <img src={`${SAMPLE_URL}${s.name}.jpg`} alt="" loading="lazy" className="aspect-[4/5] w-full object-cover" />
      <span className="flex flex-1 flex-col gap-1 p-3">
        {s.plate ? <img src={`${SAMPLE_URL}${s.name}-plate.webp`} alt={`Number plate ${s.plate}`} loading="lazy" className="h-9 w-fit rounded-[4px] border border-line" /> : <span className="text-[13.5px] text-fg-2">Plate not readable</span>}
        <span className="text-[14px] leading-snug text-fg-2">{note ?? (fines.length ? `Fine from ${rupees(fines.reduce((n, f) => n + f.amount, 0))}` : null)}</span>
        <span className={DO}>
          <ScanSearch aria-hidden className="size-4" /> Test it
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

function Examples() {
  const [params, setParams] = useSearchParams()
  const { events } = useEventsState()
  const [crash, setCrash] = useState<EvidenceMoment[] | null>(null)
  const now = KINDS.find((k) => k.kind === params.get('kind')) ?? KINDS[0]

  const [seconds, setSeconds] = useState<Record<string, number>>({})

  useEffect(() => {
    void loadCrashPictures().then(setCrash)
    void Promise.all(CLIPS.map(loadClip)).then((all) => setSeconds(Object.fromEntries(all.flatMap((c) => ('file' in c ? (c.file.events ?? []) : [])).map((v) => [v.id, v.t]))))
  }, [])

  const expired = useMemo(() => {
    const out = new Map<string, string>()
    for (const e of events) {
      if (e.camera_id !== CLOSE_CAMERA) continue
      const gone = e.documents?.documents.filter((d) => d.status === 'expired' && (d.kind === 'insurance' || d.kind === 'registration_fitness')) ?? []
      if (gone.length) out.set(e.id.slice(4, e.id.lastIndexOf('-')), `${gone.map((d) => docLabel(d.kind, 'two_wheeler')).join(' and ')} expired`)
    }
    return out
  }, [events])

  const inVideo = events.filter((e) => e.type === now.kind && CLIPS.some((c) => c.cameraId === e.camera_id) && e.confidence >= 0.65).sort((a, b) => b.confidence - a.confidence)
  const close = now.kind === 'papers' ? samples.filter((s) => expired.has(s.name)) : samples.filter((s) => s.kind === now.kind || s.found.some((f) => f.type === now.kind && s.kind !== 'no_helmet' && now.kind !== 'no_helmet'))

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
              k === now ? 'border-asphalt bg-marigold text-asphalt' : 'border-line bg-ink-1 hover:border-asphalt',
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
                  <SampleCard s={s} note={now.kind === 'papers' ? expired.get(s.name) : undefined} />
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[13.5px] text-fg-2">
              Real road camera pictures from Tamil Nadu, used with permission. The number plates are invented to protect the riders.
              {now.kind === 'papers' ? <ProvenanceBadge kind="simulated" size="sm" className="ml-2" title="The papers come from a made-up register, not from the real Vahan service." /> : null}
            </p>
          </>
        ) : null}

        {inVideo.length ? (
          <>
            {close.length ? <h3 className="mt-7 text-[18px] font-[700]">In our road videos</h3> : null}
            <ul className={cx('grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3', close.length ? 'mt-3' : 'mt-5')}>
              {inVideo.map((e) => (
                <li key={e.id}>
                  <VideoCard e={e} second={seconds[e.id] ?? 0} />
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {now.kind === 'crash' ? (
          crash ? (
            <>
              <ul className="mt-5 grid gap-3.5 sm:grid-cols-3">
                {crash.map((m) => (
                  <li key={m.url} className={CARD}>
                    <img src={m.url} alt="" loading="lazy" className="aspect-video w-full object-cover" />
                    <span className="p-3 text-[15.5px] font-[680]">{m.label}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[13.5px] text-fg-2">Real CCTV pictures from a public dataset, people and plates blurred. Our crash model is not ready, so the alert in this demo is staged.</p>
            </>
          ) : (
            <p className="mt-5 text-[15px] text-fg-2">Our crash model is not ready, so the alert in this demo is staged.</p>
          )
        ) : null}

        <p className="mt-6 border-t border-line pt-4">
          <Link to={now.kind === 'crash' ? '/app/crash' : now.kind === 'papers' ? '/app/documents' : close.length ? '/app/test' : '/app/live'} className="link inline-flex items-center gap-1.5 text-[16px] font-[680]">
            {now.kind === 'crash' ? 'See how the ambulance is called' : now.kind === 'papers' ? 'Check any number plate' : close.length ? 'Upload your own photo' : 'Open the live page'}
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
