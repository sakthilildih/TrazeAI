import type { ReactNode } from 'react'
import type { LedKind, LedMessage } from '../../api/types'
import { cx } from '../../lib/cx'
import { LedBoard } from './LedBoard'

const ROWS = 29
const TEXT_COLS_WITH_PHOTO = 96
const PHOTO_COLS = 34
const TEXT_COLS = TEXT_COLS_WITH_PHOTO + PHOTO_COLS

/** Pictograms for the photo panel when the message has no snapshot (as on a full-colour VMS). */
function Pictogram({ kind, speedLimit }: { kind: LedKind; speedLimit?: number }) {
  if (kind === 'speed')
    return (
      <svg viewBox="0 0 100 100" className="size-[78%]" aria-hidden>
        <circle cx="50" cy="50" r="44" fill="#f4f4f0" stroke="#e0262c" strokeWidth="12" />
        <text x="50" y="63" textAnchor="middle" fontSize="38" fontWeight="800" fill="#111" fontFamily="'Archivo Variable', sans-serif" style={{ fontStretch: '75%' }}>
          {speedLimit ?? 40}
        </text>
      </svg>
    )
  if (kind === 'yield')
    return (
      <svg viewBox="0 0 100 100" className="size-[78%]" aria-hidden>
        <rect x="6" y="6" width="88" height="88" rx="8" fill="#1f5fbf" />
        <path d="M50 16 L86 80 L14 80 Z" fill="#f4f4f0" />
        <circle cx="52" cy="38" r="5" fill="#111" />
        <path d="M50 45 L44 60 L38 72 M48 55 L58 62 L60 74 M50 46 L60 52" stroke="#111" strokeWidth="5" strokeLinecap="round" fill="none" />
        <path d="M26 76 h48" stroke="#111" strokeWidth="3" strokeDasharray="6 4" />
      </svg>
    )
  if (kind === 'hazard')
    return (
      <svg viewBox="0 0 100 100" className="size-[78%]" aria-hidden>
        <path d="M50 8 L94 88 L6 88 Z" fill="#f4f4f0" stroke="#e0262c" strokeWidth="9" strokeLinejoin="round" />
        <rect x="45" y="36" width="10" height="28" rx="3" fill="#111" />
        <circle cx="50" cy="74" r="6" fill="#111" />
      </svg>
    )
  if (kind === 'violation')
    return (
      <svg viewBox="0 0 100 100" className="size-[70%]" aria-hidden>
        <circle cx="50" cy="50" r="44" fill="none" stroke="#ff3b2f" strokeWidth="9" />
        <rect x="44" y="24" width="12" height="34" rx="4" fill="#ff3b2f" />
        <circle cx="50" cy="72" r="7" fill="#ff3b2f" />
      </svg>
    )
  // positive: rider helmet with a tick
  return (
    <svg viewBox="0 0 100 100" className="size-[80%]" aria-hidden>
      <path d="M18 62 C18 36 34 20 54 20 C74 20 86 36 86 54 L86 64 L50 64 L44 72 L22 72 C19 72 18 68 18 62 Z" fill="#2cf08f" />
      <path d="M52 40 L84 40 L84 54 L52 54 C48 54 46 51 46 47 C46 43 48 40 52 40 Z" fill="#06130c" />
      <path d="M26 84 l8 8 l16 -18" stroke="#2cf08f" strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/**
 * The LED board in its housing: a matte steel bezel with four fixing bolts. Red dot-matrix text,
 * plus an optional full-colour photo panel (violation snapshot or a pictogram), as on a
 * full-colour LED screen. One loud element per screen.
 */
export function LedSign({
  message,
  photoPanel = false,
  photo,
  photoKey,
  speedLimit,
  caption,
  badge,
  className,
}: {
  message: Pick<LedMessage, 'lines' | 'tone' | 'kind'>
  /** Reserve the full-colour panel (board policy photo is not "off"). */
  photoPanel?: boolean
  /** Snapshot content for violations; the panel shows a pictogram otherwise. */
  photo?: ReactNode
  /** Changes when the photo changes, to replay the entrance transition. */
  photoKey?: string
  speedLimit?: number
  caption?: ReactNode
  /** Small provenance tag shown on the bezel (e.g. a demo value on the board). */
  badge?: ReactNode
  className?: string
}) {
  return (
    <figure className={cx('m-0', className)}>
      <div className="relative rounded-[12px] bg-[linear-gradient(180deg,#30363a_0%,#1b1f22_55%,#15181a_100%)] p-[9px] shadow-[inset_0_1px_0_rgb(255_255_255/0.09),inset_0_-1px_0_rgb(0_0_0/0.6),0_18px_44px_rgb(0_0_0/0.5)] ring-1 ring-black/70">
        {(['left-[4px] top-[4px]', 'right-[4px] top-[4px]', 'left-[4px] bottom-[4px]', 'right-[4px] bottom-[4px]'] as const).map((pos) => (
          <span
            key={pos}
            aria-hidden
            className={`absolute ${pos} size-[5px] rounded-full bg-[radial-gradient(circle_at_35%_35%,#8a9298,#3a4044)] shadow-[0_0_0_1px_rgb(0_0_0/0.5)]`}
          />
        ))}
        {badge ? <div className="absolute -top-2.5 right-5 z-10">{badge}</div> : null}
        <div
          className="grid overflow-hidden rounded-[4px] bg-black ring-1 ring-black"
          style={{ gridTemplateColumns: photoPanel ? `${PHOTO_COLS}fr ${TEXT_COLS_WITH_PHOTO}fr` : '1fr' }}
        >
          {photoPanel ? (
            <div className="relative overflow-hidden border-r-[3px] border-black bg-[#050607]">
              <div key={photoKey ?? message.kind} className="animate-photo-in absolute inset-0 flex items-center justify-center">
                {photo ?? <Pictogram kind={message.kind} speedLimit={speedLimit} />}
              </div>
              {/* full-colour LED pixel grid */}
              <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle,transparent_52%,rgb(0_0_0/0.62)_64%)] bg-[length:4px_4px]" />
            </div>
          ) : null}
          <LedBoard lines={message.lines} tone={message.tone} cols={photoPanel ? TEXT_COLS_WITH_PHOTO : TEXT_COLS} rows={ROWS} />
        </div>
      </div>
      {caption ? <figcaption className="mt-2.5 text-[13px] leading-snug text-fg-2">{caption}</figcaption> : null}
    </figure>
  )
}
