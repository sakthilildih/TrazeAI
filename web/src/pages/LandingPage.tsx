import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import {
  Ambulance,
  Check,
  Cctv,
  CircleCheck,
  EyeOff,
  FileText,
  FlaskConical,
  Gavel,
  Hand,
  Hospital,
  Lock,
  Minus,
  MonitorDot,
  Pause,
  Play,
  ScanFace,
  ScanLine,
  Siren,
  UserCheck,
  Waypoints,
  type LucideIcon,
} from 'lucide-react'
import { Simulation } from '../sim/simulation'
import { useReducedMotion } from '../lib/hooks'
import { cx } from '../lib/cx'
import { LEGAL_BASIS, MODULES, NOT_AFFILIATED, OUTCOME_LABEL, type Module } from '../content/project'
import { VideoOverlayPlayer } from '../components/video/VideoOverlayPlayer'
import { LedSign } from '../components/led/LedSign'
import { Logo } from '../components/shell/Logo'
import { Cite, CostComparison, DataCredits, PriorWorkDisclosure, PriorWorkRecognition, SourceList } from '../components/content/ProjectContent'
import { ExperimentalBadge, PlateText, ProvenanceBadge } from '../components/ui/primitives'
import type { LedKind, LedTone, TrazeEvent } from '../api/types'
import { EvidenceFrame } from '../components/events/EvidenceFrame'

const NAV = [
  ['problem', 'Problem'],
  ['modules', 'What it does'],
  ['pipeline', 'How it works'],
  ['crash', 'Crash response'],
  ['privacy', 'Privacy'],
  ['cost', 'Cost'],
  ['credits', 'Data'],
] as const

/** Illustration-only example events for the board's photo panel (no real data). */
function exampleEvent(id: string, type: 'no_helmet' | 'triple_riding', riders: number): TrazeEvent {
  const base = {
    id,
    camera_id: 'example',
    ts: '2026-12-15T09:41:07+05:30',
    confidence: 0.9,
    track_id: 1,
    vehicle: { cls: 'two_wheeler' as const, plate: { masked: 'TN 74 •• ••••', read_confidence: 0.9, frames_voted: 12 } },
    evidence: { snapshot_url: '', clip_url: null, plate_crop_url: null, blurred: true as const },
    review: { status: 'pending' as const },
    votes: { frames: 12, agreeing: 12 },
    documents: null,
    audit: [],
  }
  return type === 'no_helmet'
    ? { ...base, type, details: { seat: 'pillion1', helmet_state: 'no_helmet', riders_on_vehicle: riders } }
    : { ...base, type, details: { riders, min_frames: 10 } }
}

const EXAMPLES: { lines: string[]; tone: LedTone; kind: LedKind; event?: TrazeEvent }[] = [
  { lines: ['VIOLATION', 'NO HELMET', 'TN 74 •• 3597'], tone: 'red', kind: 'violation', event: exampleEvent('example-a', 'no_helmet', 2) },
  { lines: ['YOUR SPEED 52', 'SLOW DOWN'], tone: 'amber', kind: 'speed' },
  { lines: ['VIOLATION', 'TRIPLE RIDING', 'TN 09 •• 1184'], tone: 'red', kind: 'violation', event: exampleEvent('example-b', 'triple_riding', 3) },
  { lines: ['THANK YOU FOR', 'WEARING A HELMET'], tone: 'green', kind: 'nudge' },
]

function Section({ id, title, lead, children, className }: { id: string; title: ReactNode; lead?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className={cx('mx-auto max-w-[1280px] px-8 py-24 xl:px-12', className)}>
      <h2 id={`${id}-h`} className="max-w-[24ch] font-display text-[clamp(30px,2.7vw,46px)] leading-[1.06] font-[680] tracking-[-0.01em] text-fg">
        {title}
      </h2>
      {lead ? <p className="mt-4 max-w-[64ch] text-[18px] leading-relaxed text-fg-2">{lead}</p> : null}
      <div className="mt-12">{children}</div>
    </section>
  )
}

/* ------------------------------------------------------------------- hero */

function Hero() {
  const reduced = useReducedMotion()
  const [playing, setPlaying] = useState(!reduced)
  const [msg, setMsg] = useState(0)
  const [sim] = useState(() => new Simulation({ seed: 11, scripted: true, warmup: 24, featuredDistrict: '74' }))

  useEffect(() => {
    if (reduced) return
    const t = window.setInterval(() => setMsg((m) => (m + 1) % EXAMPLES.length), 3600)
    return () => window.clearInterval(t)
  }, [reduced])

  return (
    <section aria-labelledby="hero-h" className="relative mx-auto grid max-w-[1440px] items-center gap-12 px-8 pt-10 pb-20 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] xl:px-12 xl:pt-14">
      <div className="max-w-[620px]">
        <p className="text-[15px] text-fg-2">Entry for the CoERS IIT Madras Road Safety Hackathon 2027, Theme 02</p>
        <h1 id="hero-h" className="mt-5 font-display text-[clamp(44px,4.5vw,78px)] leading-[1.0] font-[720] tracking-[-0.015em] text-fg">
          Road safety from the CCTV cameras cities already have.
        </h1>
        <p className="mt-6 max-w-[52ch] text-[19px] leading-[1.55] text-fg-2">
          TRAZEAI watches ordinary traffic cameras for the risks that kill two-wheeler riders and pedestrians. A person
          reviews every violation before any fine, and a crash alert is designed to reach the control room within seconds.
        </p>
        <div className="mt-9 flex flex-wrap items-center gap-3">
          <Link
            to="/app/live"
            className="inline-flex h-12 items-center gap-2.5 rounded-[var(--radius-control)] bg-fg px-6 text-[16px] font-bold text-ink-0 transition-colors hover:bg-white"
          >
            <MonitorDot aria-hidden className="size-5" />
            Open control room
          </Link>
          <a
            href="#pipeline"
            className="inline-flex h-12 items-center rounded-[var(--radius-control)] border border-line-strong px-5 text-[16px] font-semibold text-fg transition-colors hover:border-fg-3 hover:bg-ink-2"
          >
            See how it works
          </a>
        </div>
        <ul className="mt-10 grid max-w-[560px] gap-3 text-[15px] text-fg-2 sm:grid-cols-3">
          {[
            [Cctv, 'No ANPR camera needed'],
            [ScanFace, 'No face recognition'],
            [UserCheck, 'A person approves every fine'],
          ].map(([Icon, text]) => {
            const I = Icon as LucideIcon
            return (
              <li key={text as string} className="flex items-start gap-2.5">
                <I aria-hidden className="mt-0.5 size-[18px] shrink-0 text-safe" />
                <span>{text as string}</span>
              </li>
            )
          })}
        </ul>
      </div>

      <div className="min-w-0">
        <div className="relative">
          <VideoOverlayPlayer mode="simulation" sim={sim} paused={!playing} cameraName="Demo Camera 01" speedLimitKmh={40} compact />
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="absolute top-2.5 left-1/2 inline-flex h-8 -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/65 px-3 text-[13px] font-semibold text-fg ring-1 ring-white/15 backdrop-blur hover:bg-black/80"
          >
            {playing ? <Pause aria-hidden className="size-3.5" /> : <Play aria-hidden className="size-3.5" />}
            {playing ? 'Pause simulation' : 'Play simulation'}
          </button>
        </div>
        <div className="mt-5 grid items-end gap-5 sm:grid-cols-[minmax(0,1fr)_180px]">
          <LedSign
            message={EXAMPLES[msg]}
            photoPanel
            photoKey={String(msg)}
            speedLimit={40}
            photo={(() => {
              const ev = EXAMPLES[msg].event
              return ev ? <EvidenceFrame variant="board" event={ev} revealed={false} plateText={null} cameraName="" blurFaces blurPlate /> : undefined
            })()}
          />
          <div className="space-y-2 pb-1 text-[14px] leading-snug text-fg-2">
            <p className="font-semibold text-fg">Example messages</p>
            <p>Instant public feedback at the junction: the unsafe act and a partly masked plate, faces blurred. Photos here are illustrations.</p>
            {reduced ? (
              <button type="button" className="link text-[14px]" onClick={() => setMsg((m) => (m + 1) % EXAMPLES.length)}>
                Next message
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  )
}

/* ---------------------------------------------------------------- problem */

function DeathsBar() {
  const segs = [
    { pct: 46.2, label: 'Two-wheeler riders and pillions', cls: 'bg-road', text: 'text-ink-0' },
    { pct: 20.6, label: 'Pedestrians', cls: 'zebra bg-ink-3', text: 'text-fg' },
    { pct: 33.2, label: 'Everyone else', cls: 'bg-ink-3', text: 'text-fg-2' },
  ]
  return (
    <figure className="m-0">
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: segs.map((s) => `${s.pct}fr`).join(' ') }}>
        {segs.map((s) => (
          <div key={s.label} className="min-w-0">
            <p className="numeral text-[clamp(40px,4.4vw,72px)] text-fg">
              {s.pct}%{s.label !== 'Everyone else' ? <Cite n={1} /> : null}
            </p>
            <p className="mt-2 mb-4 max-w-[26ch] text-[15px] leading-snug text-fg-2">{s.label}</p>
          </div>
        ))}
      </div>
      <div
        className="grid h-14 gap-[3px] overflow-hidden rounded-[6px]"
        style={{ gridTemplateColumns: segs.map((s) => `${s.pct}fr`).join(' ') }}
        role="img"
        aria-label="Share of road deaths in India, 2024: two-wheeler riders and pillions 46.2%, pedestrians 20.6%, everyone else 33.2%."
      >
        {segs.map((s) => (
          <div key={s.label} className={cx('h-full', s.cls)} />
        ))}
      </div>
      <figcaption className="mt-3 text-[13.5px] text-fg-3">
        Share of road deaths in India, 2024. Everyone else is the remainder (100% minus the two cited shares).
      </figcaption>
    </figure>
  )
}

function Stat({ value, cite, children, className }: { value: string; cite: number; children: ReactNode; className?: string }) {
  return (
    <div className={cx('border-t border-line-strong pt-6', className)}>
      <p className="numeral text-[clamp(44px,4vw,64px)] text-fg">
        {value}
        <Cite n={cite} />
      </p>
      <p className="mt-3 max-w-[40ch] text-[16px] leading-relaxed text-fg-2">{children}</p>
    </div>
  )
}

function Problem() {
  return (
    <Section
      id="problem"
      title="Riders and pedestrians are more than two-thirds of India's road deaths."
      lead="The people TRAZEAI is built to protect are the ones most often killed. Every figure on this page comes from the cited source below it."
    >
      <DeathsBar />
      <div className="mt-20 grid gap-x-10 gap-y-14 md:grid-cols-6">
        <Stat value="77,539" cite={2} className="md:col-span-2">
          two-wheeler riders and pillions died in 2023. About 70% of them were not wearing a helmet.
        </Stat>
        <Stat value="42%" cite={3} className="md:col-span-2">
          lower risk of death when riders wear a helmet, and about 69% lower risk of head injury.
        </Stat>
        <Stat value="9,432" cite={2} className="md:col-span-2">
          deaths from wrong-side driving in 2023, 5.5% of the total. Over-speeding is linked to about 70% of crashes.
        </Stat>
        <Stat value="36.3" cite={1} className="md:col-span-3">
          deaths per 100 crashes in 2024, up from 21.6 in 2005. Crashes are getting deadlier, so slow detection and slow
          response cost lives.
        </Stat>
        <Stat value="54%" cite={4} className="md:col-span-3">
          of vehicles on Indian roads are uninsured, most of them two-wheelers. Toll-plaza e-Detection never checks
          two-wheelers, because they pay no tolls.
        </Stat>
      </div>
    </Section>
  )
}

/* ---------------------------------------------------------------- modules */

function OutcomeTag({ outcome }: { outcome: Module['outcome'] }) {
  if (outcome === 'simulated') return <ProvenanceBadge kind="simulated" size="sm" title="Uses a simulated Vahan service with fake records in this demo." />
  if (outcome === 'experimental') return <ExperimentalBadge />
  const icon: Record<string, LucideIcon> = {
    review: UserCheck,
    feedback: MonitorDot,
    engineering: Waypoints,
    alert: Siren,
    public: MonitorDot,
  }
  const Icon = icon[outcome]
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-fg-2">
      <Icon aria-hidden className="size-4 text-fg-3" />
      {OUTCOME_LABEL[outcome]}
    </span>
  )
}

function Modules() {
  return (
    <Section
      id="modules"
      title="Nine checks on one ordinary camera."
      lead="Each check runs on tracks, not single frames: a decision is made only when enough frames agree. Codes F1 to F9 match the project's requirements document."
    >
      <ol className="grid overflow-hidden rounded-[12px] border border-line bg-line [gap:1px] md:grid-cols-2 xl:grid-cols-3">
        {MODULES.map((m) => (
          <li key={m.code} className="flex flex-col bg-ink-0 p-6 xl:p-7">
            <div className="flex items-baseline gap-3">
              <span className="numeral text-[26px] text-fg-3">{m.code}</span>
              <h3 className="font-display text-[21px] leading-tight font-[650] text-fg">{m.name}</h3>
            </div>
            <p className="mt-3 flex-1 text-[15.5px] leading-relaxed text-fg-2">{m.body}</p>
            <div className="mt-5">
              <OutcomeTag outcome={m.outcome} />
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-6 max-w-[80ch] text-[15px] leading-relaxed text-fg-2">
        Underneath all nine: vehicle and person detection (YOLO11 with UVH-26 weights), tracking (ByteTrack), a four-point
        calibration that turns pixels into metres, a rider counter for the helmet rate, and plate reading voted across the
        whole track.
      </p>
    </Section>
  )
}

/* --------------------------------------------------------------- pipeline */

const STEPS: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: Cctv, title: 'Camera', body: 'An existing CCTV stream (RTSP) or a video file. No new hardware on the pole.' },
  { icon: ScanLine, title: 'Detect and track', body: 'Every vehicle and person is detected and tracked; calibration gives speed and distance in metres.' },
  { icon: Waypoints, title: 'Modules', body: 'F1 to F9 look at each track. A decision needs agreement across many frames.' },
  { icon: UserCheck, title: 'Human review', body: 'A reviewer sees blurred evidence, reveals it only when needed, and approves or rejects.' },
  { icon: Siren, title: 'Alert and LED board', body: 'Crash alerts go to the control room. The LED board at the junction gives instant public feedback.' },
]

function BoardExplainer() {
  return (
    <div className="mt-16 grid gap-10 border-t border-line pt-12 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
      <div>
        <h3 className="font-display text-[clamp(24px,2vw,32px)] leading-tight font-[680] text-fg">
          The LED board is instant public feedback at the junction.
        </h3>
        <p className="mt-4 max-w-[62ch] text-[17px] leading-relaxed text-fg-2">
          The moment a rider is seen without a helmet, riding three on one bike or speeding, the board beside the camera
          shows the unsafe act and the plate for a few seconds. Riders who comply get positive messages. Fines are optional:
          the police choose the response, from a board warning to an SMS to an e-challan, and every fine still needs a person
          to approve it.
        </p>
      </div>
      <div className="space-y-4 text-[15.5px] leading-relaxed text-fg-2">
        <p>
          Public screens like this are already in use. A pilot screen at Bengaluru&apos;s Trinity Circle shows plates with
          pending challans and expired documents, and also highlights compliant vehicles
          <Cite n={6} />. Similar screens run in Jaipur
          <Cite n={7} /> and Gurugram
          <Cite n={8} />.
        </p>
        <p>
          Those boards show challan and document status from ANPR cameras. TRAZEAI shows the unsafe act itself, such as no
          helmet, triple riding or speeding, as it happens, on ordinary CCTV, plus document status from the simulated Vahan
          module.
        </p>
      </div>
    </div>
  )
}

function Pipeline() {
  return (
    <Section id="pipeline" title="From camera to a decision a person signs off." lead="Five steps, in order. Nothing becomes a fine without the fourth.">
      <ol className="relative grid gap-10 lg:grid-cols-5 lg:gap-6">
        <span aria-hidden className="absolute top-[27px] right-[10%] left-[10%] hidden h-[3px] lg:block" style={{ backgroundImage: 'repeating-linear-gradient(90deg, var(--color-road) 0 26px, transparent 26px 46px)', opacity: 0.5 }} />
        {STEPS.map((s, i) => (
          <li key={s.title} className="relative">
            <div className="relative flex size-14 items-center justify-center rounded-full border border-line-strong bg-ink-1">
              <s.icon aria-hidden className="size-6 text-fg" />
              <span className="numeral absolute -top-1.5 -right-1.5 flex size-6 items-center justify-center rounded-full bg-fg text-[14px] text-ink-0">
                {i + 1}
              </span>
            </div>
            <h3 className="mt-5 font-display text-[20px] font-[650] text-fg">{s.title}</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-fg-2">{s.body}</p>
          </li>
        ))}
      </ol>
      <BoardExplainer />
    </Section>
  )
}

/* ------------------------------------------------------------ crash chain */

const CHAIN: { icon: LucideIcon; title: string; body: string; tone: string }[] = [
  {
    icon: Siren,
    title: 'Crash detected',
    body: 'Signals such as a sudden stop, a fallen two-wheeler, a person down or a crowd forming are combined into one score. A video classifier cuts false alarms.',
    tone: 'text-violation',
  },
  {
    icon: MonitorDot,
    title: 'Alert in the control room',
    body: 'Designed to arrive within 5 seconds of detection, with a snapshot, a 10-second clip, the place and the time. One click to confirm.',
    tone: 'text-warning',
  },
  {
    icon: Hospital,
    title: 'Nearest trauma centre',
    body: 'Distance and travel time to the nearest trauma centres on OpenStreetMap, with a route for the ambulance.',
    tone: 'text-info',
  },
  {
    icon: FileText,
    title: 'Pre-filled report',
    body: 'Time, place, vehicles, plates and each vehicle’s insurance status, ready for the first responder.',
    tone: 'text-safe',
  },
]

function CrashChain() {
  const covered: [string, boolean, string][] = [
    ['Crash detection', true, 'F7 signals and classifier'],
    ['Emergency alerts', true, 'Dispatch to 108, 112 and police is simulated'],
    ['Ambulance routing', true, 'Nearest trauma centre and route'],
    ['First-responder tools', true, 'Clip, location, report with insurance status'],
    ['Trauma-care readiness', false, 'On the roadmap: a camera cannot measure it'],
    ['Vehicle occupant protection', false, 'Out of scope'],
  ]
  return (
    <Section
      id="crash"
      title="When there is a crash, the chain starts on its own."
      lead="The post-crash part of protecting riders and pedestrians (Theme 03 bridge). Real 108, 112 and police integrations need government access, so they are simulated and labelled."
    >
      <ol className="grid gap-px overflow-hidden rounded-[12px] border border-line bg-line lg:grid-cols-4">
        {CHAIN.map((c, i) => (
          <li key={c.title} className="relative bg-ink-1 p-6">
            <div className="flex items-center gap-3">
              <span className="numeral text-[22px] text-fg-3">{i + 1}</span>
              <c.icon aria-hidden className={cx('size-6', c.tone)} />
            </div>
            <h3 className="mt-4 font-display text-[20px] font-[650] text-fg">{c.title}</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-fg-2">{c.body}</p>
          </li>
        ))}
      </ol>
      <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <h3 className="font-display text-[20px] font-[650] text-fg">What Theme 03 items are covered</h3>
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {covered.map(([item, yes, note]) => (
              <li key={item} className="flex items-center gap-3 py-3 text-[15px]">
                {yes ? (
                  <CircleCheck aria-hidden className="size-5 shrink-0 text-safe" />
                ) : (
                  <Minus aria-hidden className="size-5 shrink-0 text-fg-3" />
                )}
                <span className="w-[230px] shrink-0 font-semibold text-fg">
                  {item}
                  <span className="sr-only">{yes ? ': covered' : ': not covered'}</span>
                </span>
                <span className="text-fg-2">{note}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col justify-center gap-4 rounded-[12px] border border-line bg-ink-1 p-7">
          <Ambulance aria-hidden className="size-8 text-info" />
          <p className="text-[17px] leading-relaxed text-fg">
            In the control room, a staged crash on the simulated camera walks through the whole chain: alert, acknowledge,
            simulated dispatch, nearest trauma centres on the map, and a printable report.
          </p>
          <Link to="/app/live" className="link w-fit text-[15.5px] font-semibold">
            Try it in the control room
          </Link>
        </div>
      </div>
    </Section>
  )
}

/* ---------------------------------------------------------------- privacy */

function Privacy() {
  const items: { icon: LucideIcon; title: string; body: ReactNode }[] = [
    {
      icon: EyeOff,
      title: 'Blurred by default',
      body: (
        <>
          Faces and plates are blurred on screen and in every export. Lists show only the state and district:{' '}
          <PlateText className="text-[12px]">TN 74 •• ••••</PlateText>. The board shows a partly masked plate and blurred
          faces unless police policy says otherwise.
        </>
      ),
    },
    {
      icon: Lock,
      title: 'Everything is logged',
      body: 'Unblurring needs a role and a reason and lasts 60 seconds. Every board display is logged, and an officer can retract one as a false alarm.',
    },
    { icon: Hand, title: 'A person decides', body: 'A human approves every violation before any fine. Speed and pedestrian data are feedback and engineering data, not fines.' },
    { icon: ScanFace, title: 'No face recognition, ever', body: 'No identifying people, and no tracking anyone across cameras. Evidence is kept only for the configured retention period.' },
  ]
  return (
    <Section id="privacy" title="Enforcement, not surveillance." lead="Built to catch dangerous behaviour on the road, not to watch people.">
      <div className="grid gap-x-10 gap-y-10 md:grid-cols-2 xl:grid-cols-4">
        {items.map((it) => (
          <div key={it.title}>
            <it.icon aria-hidden className="size-7 text-safe" />
            <h3 className="mt-4 font-display text-[20px] font-[650] text-fg">{it.title}</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-fg-2">{it.body}</p>
          </div>
        ))}
      </div>
      <div className="mt-12 flex items-start gap-3 border-t border-line pt-6 text-[14.5px] leading-relaxed text-fg-2">
        <Gavel aria-hidden className="mt-0.5 size-5 shrink-0 text-fg-3" />
        <p>
          Legal basis: {LEGAL_BASIS.slice(0, 3).join('; ')}. Failure to give way at crossings refers to {LEGAL_BASIS[3]}.
        </p>
      </div>
    </Section>
  )
}

/* ------------------------------------------------------------------- page */

export default function LandingPage() {
  useEffect(() => {
    document.title = 'TRAZEAI: road safety from ordinary CCTV'
  }, [])
  return (
    <div className="min-h-screen bg-ink-0 text-fg">
      <a href="#main" className="sr-only-focusable fixed top-2 left-2 z-[100] rounded-md bg-fg px-3 py-2 font-semibold text-ink-0">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-line bg-ink-0/88 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-8 px-8 xl:px-12">
          <a href="#main" className="rounded-md" aria-label="TRAZEAI, top of page">
            <Logo />
          </a>
          <nav aria-label="Sections" className="hidden flex-1 lg:block">
            <ul className="flex items-center gap-1">
              {NAV.map(([id, label]) => (
                <li key={id}>
                  <a href={`#${id}`} className="rounded-md px-3 py-2 text-[14.5px] font-medium text-fg-2 transition-colors hover:bg-ink-2 hover:text-fg">
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <Link
            to="/app/live"
            className="ml-auto inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] bg-fg px-4 text-[14.5px] font-bold text-ink-0 transition-colors hover:bg-white"
          >
            Open control room
          </Link>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="outline-none">
        <Hero />
        <div className="border-t border-line">
          <Problem />
        </div>
        <div className="border-t border-line bg-ink-1/40">
          <Modules />
        </div>
        <div className="border-t border-line">
          <Pipeline />
        </div>
        <div className="border-t border-line bg-ink-1/40">
          <CrashChain />
        </div>
        <div className="border-t border-line">
          <Privacy />
        </div>
        <div className="border-t border-line bg-ink-1/40">
          <Section
            id="cost"
            title="Software on cameras that are already there."
            lead="Dedicated enforcement cameras are expensive, and every junction needs its own. TRAZEAI adds the checks to CCTV that is already installed."
          >
            <CostComparison />
          </Section>
        </div>
        <div className="border-t border-line">
          <Section
            id="credits"
            title="Built only on public datasets."
            lead="All training and evaluation uses openly available datasets, credited with their licences. The system records no new footage and uses no police data."
          >
            <DataCredits />
          </Section>
        </div>
        <div className="border-t border-line bg-ink-1/40">
          <Section id="prior-work" title="Prior work, disclosed." lead="In the builder's own words, from the project's requirements document.">
            <div className="grid items-start gap-10 xl:grid-cols-[minmax(0,78ch)_minmax(0,380px)]">
              <div className="max-w-[78ch] border-l-[3px] border-line-strong pl-6">
                <PriorWorkDisclosure />
              </div>
              <PriorWorkRecognition />
            </div>
          </Section>
        </div>
        <section aria-labelledby="cta-h" className="border-t border-line">
          <div className="mx-auto flex max-w-[1280px] flex-col items-start gap-6 px-8 py-24 xl:px-12">
            <h2 id="cta-h" className="max-w-[22ch] font-display text-[clamp(34px,3.2vw,54px)] leading-[1.04] font-[700] tracking-[-0.01em]">
              See the control room running on a simulated camera.
            </h2>
            <p className="max-w-[60ch] text-[18px] leading-relaxed text-fg-2">
              Live view, review queue, crash alerts, pedestrian safety, analytics and the calibration tool. It runs on demo data
              and is marked DEMO DATA throughout: nothing in it is a measured result.
            </p>
            <Link
              to="/app/live"
              className="inline-flex h-12 items-center gap-2.5 rounded-[var(--radius-control)] bg-fg px-6 text-[16px] font-bold text-ink-0 transition-colors hover:bg-white"
            >
              <MonitorDot aria-hidden className="size-5" />
              Open control room
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-ink-1">
        <div className="mx-auto grid max-w-[1280px] gap-12 px-8 py-14 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:px-12">
          <div>
            <h2 className="panel-title">Sources</h2>
            <SourceList className="mt-4" />
          </div>
          <div className="space-y-4 text-[14px] leading-relaxed text-fg-2">
            <Logo />
            <p>TRAZEAI is a solo entry by Sakthivel R to the CoERS IIT Madras Road Safety Hackathon 2027.</p>
            <p>{NOT_AFFILIATED}</p>
            <p className="flex items-center gap-2">
              <FlaskConical aria-hidden className="size-4 text-fg-3" />
              Accuracy for every module will be published from public test sets.
            </p>
            <p className="flex items-center gap-2">
              <Check aria-hidden className="size-4 text-fg-3" />
              Map data in the control room: OpenStreetMap contributors.
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
