import { Cctv, Cpu, ScanLine } from 'lucide-react'
import { DATA_GAPS, DATASETS, RECOGNITION, SOURCES } from '../../content/project'
import { cx } from '../../lib/cx'

/**
 * The builder's SP recognition image. Put one jpg, png or webp file in src/assets/recognition/
 * and it appears beside the prior-work disclosure. With no file there, nothing renders.
 */
const RECOGNITION_SRC: string | undefined = Object.values(
  import.meta.glob<string>('../../assets/recognition/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG,WEBP}', { eager: true, import: 'default' }),
)[0]

/** PRD section 3, copied exactly. Do not edit the wording. */
export function PriorWorkDisclosure({ className }: { className?: string }) {
  return (
    <div className={cx('space-y-4 text-[16px] leading-[1.65] text-fg-2', className)}>
      <p>
        I was a member of the student team from Rajalakshmi Engineering College that built <strong className="text-fg">Kaaval AI</strong>{' '}
        with the Kanniyakumari District Police. It was launched in June 2026 at the Nagercoil Collectorate roundabout, covered by
        13+ news outlets, and I was recognised by SP Dr R. Stalin IPS. I have since left that team.
      </p>
      <p>
        <strong className="text-fg">
          TRAZEAI is a new system that I designed and built on my own. It shares no code and no data with Kaaval AI.
        </strong>{' '}
        Kaaval AI is cited only as field evidence that camera-plus-LED-board enforcement on ordinary CCTV works, and that police will
        adopt it. Its numbers are not presented as TRAZEAI&apos;s results.
      </p>
    </div>
  )
}

/** Shown next to the disclosure only, with a caption that says what it was for. */
export function PriorWorkRecognition({ className }: { className?: string }) {
  if (!RECOGNITION_SRC) return null
  return (
    <figure className={cx('rounded-[10px] border border-line bg-ink-2 p-3', className)}>
      <a
        href={RECOGNITION_SRC}
        target="_blank"
        rel="noreferrer"
        className="block overflow-hidden rounded-[6px] bg-ink-0 ring-1 ring-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-info"
      >
        <img src={RECOGNITION_SRC} alt={RECOGNITION.alt} loading="lazy" className="mx-auto max-h-[440px] w-full object-contain" />
        <span className="sr-only"> (opens the full-size image in a new tab)</span>
      </a>
      <figcaption className="px-1 pt-3 pb-1 text-[13.5px] leading-snug text-fg-2">
        <span className="block font-semibold text-fg">{RECOGNITION.title}</span>
        <span className="mt-1 block">{RECOGNITION.note}</span>
      </figcaption>
    </figure>
  )
}

export function DataCredits({ compact }: { compact?: boolean }) {
  return (
    <div>
      <div className="overflow-x-auto rounded-[10px] border border-line">
        <table className={cx('w-full border-collapse text-left text-[14px]', compact ? '[&_td]:break-words' : 'min-w-[760px]')}>
          <caption className="sr-only">Public datasets used for training and evaluation, with licences</caption>
          <thead>
            <tr className="border-b border-line bg-ink-2 text-[13px] text-fg-2">
              <th scope="col" className="px-4 py-2.5 font-semibold">Need</th>
              <th scope="col" className="px-4 py-2.5 font-semibold">Dataset</th>
              {!compact ? (
                <th scope="col" className="px-4 py-2.5 font-semibold">What it gives</th>
              ) : null}
              <th scope="col" className="px-4 py-2.5 font-semibold">Licence or access</th>
            </tr>
          </thead>
          <tbody>
            {DATASETS.map((d) => (
              <tr key={d.name} className="border-b border-line last:border-0 align-top">
                <td className="px-4 py-2.5 text-fg-2">{d.need}</td>
                <td className="px-4 py-2.5 font-semibold text-fg">{d.name}</td>
                {!compact ? <td className="px-4 py-2.5 text-fg-2">{d.gives}</td> : null}
                <td className="px-4 py-2.5 text-fg-2">{d.licence}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 max-w-[78ch] text-[14px] leading-relaxed text-fg-2">
        <span className="font-semibold text-fg">Known gaps, stated honestly.</span> {DATA_GAPS}
      </p>
    </div>
  )
}

export function SourceList({ className }: { className?: string }) {
  return (
    <ol className={cx('space-y-2 text-[14.5px] leading-snug text-fg-2 [.on-dark_&]:text-white/80', className)}>
      {SOURCES.map((s) => (
        <li key={s.id} id={`source-${s.id}`} className="flex scroll-mt-24 gap-2.5 rounded-[4px] target:bg-marigold target:px-2 target:py-1 target:text-asphalt">
          <span className="tabular w-5 shrink-0 text-right font-semibold">{s.id}</span>
          {s.url ? (
            <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline decoration-1 underline-offset-[3px] hover:decoration-2">
              {s.text}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ) : (
            <span>{s.text}</span>
          )}
        </li>
      ))}
    </ol>
  )
}

/** Footnote marker that jumps to the numbered source. */
export function Cite({ n }: { n: number }) {
  return (
    <sup className="relative -top-[0.1em] ml-1 align-top font-sans text-[14px] leading-none font-semibold tracking-normal" style={{ fontStretch: '100%' }}>
      <a
        href={`#source-${n}`}
        className="rounded-[3px] px-0.5 text-info no-underline hover:underline [.on-dark_&]:text-marigold [.on-yellow_&]:text-asphalt"
        aria-label={`Source ${n}`}
      >
        [{n}]
      </a>
    </sup>
  )
}

/**
 * Cost: what is known. ANPR price is cited; TRAZEAI reuses installed CCTV. No invented TRAZEAI
 * cost-per-junction figure is shown.
 */
export function CostComparison() {
  return (
    <div className="grid gap-px overflow-hidden rounded-[12px] border border-line bg-line md:grid-cols-2">
      <div className="bg-ink-1 p-6">
        <div className="flex items-center gap-2.5 text-fg-2">
          <Cctv aria-hidden className="size-5 text-safe" />
          <span className="text-[15px] font-semibold text-fg">TRAZEAI on ordinary CCTV</span>
        </div>
        <p className="numeral mt-5 text-[56px] text-fg">0</p>
        <p className="mt-1 text-[14px] text-fg-2">new cameras: it adds software to CCTV the city already has</p>
        <ul className="mt-5 space-y-2.5 text-[14.5px] leading-snug text-fg-2">
          <li className="flex gap-2.5">
            <Cpu aria-hidden className="mt-0.5 size-4 shrink-0 text-fg-3" />
            Runs on a laptop CPU, an Apple Silicon Mac or an edge box.
          </li>
          <li className="flex gap-2.5">
            <ScanLine aria-hidden className="mt-0.5 size-4 shrink-0 text-fg-3" />
            Watches helmets for every seat, triple riding, speed, wrong side, pedestrians and crashes, and reads plates across
            the whole track.
          </li>
        </ul>
      </div>
      <div className="bg-ink-1 p-6">
        <div className="flex items-center gap-2.5 text-fg-2">
          <ScanLine aria-hidden className="size-5 text-fg-3" />
          <span className="text-[15px] font-semibold text-fg">Dedicated ANPR camera</span>
        </div>
        <p className="numeral mt-5 text-[56px] text-fg">
          ₹40,000
          <Cite n={5} />
        </p>
        <p className="mt-1 text-[14px] text-fg-2">per camera, before installation and power</p>
        <ul className="mt-5 space-y-2.5 text-[14.5px] leading-snug text-fg-2">
          <li className="flex gap-2.5">
            <Cctv aria-hidden className="mt-0.5 size-4 shrink-0 text-fg-3" />
            New hardware at every junction to be covered.
          </li>
          <li className="flex gap-2.5">
            <ScanLine aria-hidden className="mt-0.5 size-4 shrink-0 text-fg-3" />
            Built to read number plates.
          </li>
        </ul>
      </div>
    </div>
  )
}
