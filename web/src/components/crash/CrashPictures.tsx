import { useEffect, useState } from 'react'
import type { EvidenceMoment } from '../../api/types'
import { cx } from '../../lib/cx'

const STEP_MS = 1500

/** A crash in three pictures. They play once, then each can be chosen. */
export function CrashPictures({ moments, credit }: { moments: EvidenceMoment[]; credit?: string }) {
  const last = moments.length - 1
  const [at, setAt] = useState(() => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? last : 0))
  const [playing, setPlaying] = useState(true)

  useEffect(() => {
    if (!playing || at >= last) return
    const t = window.setTimeout(() => setAt(at + 1), STEP_MS)
    return () => window.clearTimeout(t)
  }, [at, last, playing])

  return (
    <figure className="@container">
      <div className="relative aspect-video overflow-hidden rounded-[8px] bg-ink-3">
        {moments.map((m, i) => (
          <div key={m.url} className={cx('absolute inset-0', i !== at && 'invisible')}>
            <img src={m.url} alt={`${m.label}. Real CCTV picture, people and plates blurred.`} className="size-full object-cover" />
            {m.box ? (
              <div
                aria-hidden
                className="absolute rounded-[3px] border-3 border-violation-mark shadow-[0_0_0_2px_rgb(255_255_255/0.85)]"
                style={{ left: `${m.box[0] * 100}%`, top: `${m.box[1] * 100}%`, width: `${(m.box[2] - m.box[0]) * 100}%`, height: `${(m.box[3] - m.box[1]) * 100}%` }}
              >
                <span className="absolute bottom-full left-[-3px] mb-1 bg-violation-mark px-2 py-0.5 text-[14px] font-bold whitespace-nowrap text-white max-sm:text-[12px]">
                  {m.mark}
                </span>
              </div>
            ) : null}
          </div>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="Moments of the crash">
        {moments.map((m, i) => (
          <button
            key={m.url}
            type="button"
            aria-pressed={i === at}
            onClick={() => {
              setPlaying(false)
              setAt(i)
            }}
            className={cx(
              'flex flex-col gap-1.5 rounded-[8px] border-2 bg-ink-1 p-1 text-left text-[14px] leading-tight font-[640] @lg:flex-row @lg:items-center @lg:gap-2.5',
              i === at ? 'border-asphalt' : 'border-line hover:border-line-strong',
            )}
          >
            <img src={m.url} alt="" className="aspect-video w-full rounded-[5px] object-cover @lg:w-[84px]" />
            <span className="px-1 pb-1 @lg:p-0">{m.label}</span>
          </button>
        ))}
      </div>
      <figcaption className="mt-2 text-[13px] leading-snug text-fg-2">
        <span className="font-[620] text-fg">Real CCTV pictures from a public dataset, people and plates blurred.</span> The alert, the place and the
        marks are staged for this demo.{credit ? ` ${credit}.` : ''}
      </figcaption>
    </figure>
  )
}
