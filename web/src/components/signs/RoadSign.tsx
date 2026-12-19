import type { ReactNode } from 'react'
import { cx } from '../../lib/cx'

/**
 * The checks drawn as Indian road signs (IRC:67 shapes and colours): a blue disc tells you what
 * you must do, a red ring what you must not, a red triangle warns, and a blue square informs.
 */
export type SignName = 'helmet' | 'triple' | 'speed' | 'wrong-side' | 'phone' | 'crossing' | 'walker' | 'crash' | 'plate' | 'documents' | 'board'

const BLUE = '#0b57c4'
const RED = '#d3202a'
const INK = '#20242b'

function Ring({ children, slash = true }: { children: ReactNode; slash?: boolean }) {
  return (
    <>
      <circle cx="60" cy="60" r="58" fill="#fff" />
      {children}
      <circle cx="60" cy="60" r="50.5" fill="none" stroke={RED} strokeWidth="11" />
      {slash ? <path d="M25 25 95 95" stroke={RED} strokeWidth="9.5" /> : null}
    </>
  )
}

function Scooter({ fill = INK }: { fill?: string }) {
  return (
    <g fill={fill}>
      <circle cx="38" cy="81" r="8.5" fill="none" stroke={fill} strokeWidth="5" />
      <circle cx="84" cy="81" r="8.5" fill="none" stroke={fill} strokeWidth="5" />
      <path d="M27 69.5c0-5.5 4-8.5 9-8.5h24c3 0 4 2 4 4v6.5h8.5L78.5 52h-4.5a2.6 2.6 0 0 1 0-5.2h9.5c2 0 2.8 1.5 2.3 3.2L80 77.5c-.5 1.6-1.5 2.5-3.2 2.5H50.5C50 71 45 68 38.5 68S27 73 26.5 78z" />
    </g>
  )
}

/** Someone walking, about 58 units tall. */
function Walker() {
  return (
    <>
      <circle cx="60.5" cy="39.5" r="5.6" />
      <path d="M56 47.5c3-2 7.5-1.5 9 1l4.5 8 6 3.2a2.3 2.3 0 0 1-2.2 4l-6.8-3.5a3 3 0 0 1-1.2-1.2l-1.6-2.8-1.2 8.3 6.3 7.5c.5.6.8 1.3.9 2l1.7 10.5h-5.6l-1.7-9.3-7.2-7.7-2.7 7.4a4 4 0 0 1-.8 1.3l-8.2 8.3-3.8-3.9 7.4-7.8 4.3-12 1.3-8.3-3.2 2.3-1.7 7a2.3 2.3 0 0 1-4.4-1l1.9-8c.1-.6.5-1.1 1-1.5z" />
    </>
  )
}

const ART: Record<SignName, ReactNode> = {
  plate: (
    <>
      <rect x="3" y="3" width="114" height="114" rx="13" fill={BLUE} />
      <rect x="8.5" y="8.5" width="103" height="103" rx="9" fill="none" stroke="#fff" strokeWidth="2.5" />
      <rect x="17" y="40" width="86" height="40" rx="5" fill="#fff" />
      <text x="60" y="68" textAnchor="middle" fontSize="23" fontWeight="800" textLength="72" lengthAdjust="spacingAndGlyphs" fill={INK}>TN 01</text>
    </>
  ),
  helmet: (
    <>
      <circle cx="60" cy="60" r="58" fill={BLUE} />
      <circle cx="60" cy="60" r="53.5" fill="none" stroke="#fff" strokeWidth="2.5" />
      <path d="M29 72c-3-27 10-43 33-43 19 0 31 12.5 31 30.5V73c0 4-2.5 7-7 7H68l-8 9H35.5c-3.5 0-5.5-2-5.8-5.5z" fill="#fff" />
      <path d="M67 48h24.5c1.4 4 2 8 2 12.5H67c-5 0-8-2.5-8-6.3S62 48 67 48z" fill={BLUE} />
      <path d="M40 89.5h14" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  triple: (
    <Ring>
      <g transform="translate(0 3)">
        <Scooter />
        {/* three people, back to front */}
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(${33 + i * 14.5} 0)`}>
            <circle cx="4" cy="26" r="6.3" fill={INK} />
            <path d="M-2.5 42c0-5 2.8-8 6.5-8s6.5 3 6.5 8v19h-13z" fill={INK} />
          </g>
        ))}
        <path d="M68 41l11 8" stroke={INK} strokeWidth="5" strokeLinecap="round" />
      </g>
    </Ring>
  ),
  speed: (
    <Ring slash={false}>
      <text x="60" y="80" textAnchor="middle" fill={INK} fontSize="56" fontWeight="800" style={{ fontFamily: 'var(--font-display)', fontStretch: '82%' }}>
        40
      </text>
    </Ring>
  ),
  'wrong-side': (
    <>
      <circle cx="60" cy="60" r="58" fill="#fff" />
      <circle cx="60" cy="60" r="55" fill={RED} />
      <rect x="23" y="49" width="74" height="22" rx="2" fill="#fff" />
    </>
  ),
  phone: (
    <Ring>
      <g transform="rotate(14 60 60)">
        <rect x="42" y="25" width="36" height="70" rx="7" fill={INK} />
        <rect x="47" y="34" width="26" height="46" rx="1.5" fill="#fff" />
        <circle cx="60" cy="87.5" r="3" fill="#fff" />
      </g>
    </Ring>
  ),
  crossing: (
    <>
      <rect x="3" y="3" width="114" height="114" rx="9" fill={BLUE} />
      <rect x="7.5" y="7.5" width="105" height="105" rx="6" fill="none" stroke="#fff" strokeWidth="2.5" />
      <path d="M60 19 105 98H15z" fill="#fff" stroke="#fff" strokeWidth="4" strokeLinejoin="round" />
      <g fill={INK}>
        <Walker />
        {[25, 41, 57, 73, 88].map((x) => (
          <path key={x} d={`M${x} 89.5h8l1.2 5h-11z`} />
        ))}
      </g>
    </>
  ),
  walker: (
    <>
      <path d="M60 8 116 106H4z" fill="#fff" stroke="#fff" strokeWidth="8" strokeLinejoin="round" />
      <path d="M60 14 109 101H11z" fill="#fff" stroke={RED} strokeWidth="10.5" strokeLinejoin="round" />
      <g fill={INK} transform="translate(60 69) scale(.98) translate(-60 -64)">
        <Walker />
      </g>
    </>
  ),
  crash: (
    <>
      <path d="M60 8 116 106H4z" fill="#fff" stroke="#fff" strokeWidth="8" strokeLinejoin="round" />
      <path d="M60 14 109 101H11z" fill="#fff" stroke={RED} strokeWidth="10.5" strokeLinejoin="round" />
      <g fill={INK}>
        {/* a two-wheeler on its side and the impact above it */}
        <path d="m62 34 3.2 10 8.8-5.2-3 9.7 10.5.5-9.3 5.2 5 7.3-9.8-2.2-1.2 8.2-5.5-7.3-7.4 5 2.3-9-9.6-1 8.3-5.4-5.6-7.7 9.7 2.4z" />
        <g transform="translate(60.5 82.5) rotate(-9) scale(.62) translate(-60 -70)">
          <Scooter />
        </g>
      </g>
    </>
  ),
  documents: (
    <>
      <rect x="3" y="3" width="114" height="114" rx="9" fill={BLUE} />
      <rect x="7.5" y="7.5" width="105" height="105" rx="6" fill="none" stroke="#fff" strokeWidth="2.5" />
      <path d="M33 22h38l17 17v59H33z" fill="#fff" />
      <path d="M71 22v17h17z" fill={BLUE} opacity=".35" />
      <path d="M42 49h37M42 60h37M42 71h20" stroke={INK} strokeWidth="5" />
      <path d="m60 83 7 7 14-16" fill="none" stroke="#0a8f55" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  board: (
    <>
      <rect x="2" y="22" width="116" height="76" rx="7" fill="#14171c" />
      <rect x="8" y="28" width="104" height="64" rx="2" fill="#050608" />
      <text x="60" y="56" textAnchor="middle" fill="#ffb01f" fontSize="25" fontWeight="800" style={{ fontFamily: 'var(--font-display)', fontStretch: '78%' }}>
        SLOW
      </text>
      <text x="60" y="82" textAnchor="middle" fill="#ffb01f" fontSize="25" fontWeight="800" style={{ fontFamily: 'var(--font-display)', fontStretch: '78%' }}>
        DOWN
      </text>
    </>
  ),
}

export function RoadSign({ name, className }: { name: SignName; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" aria-hidden className={cx('shrink-0', className)}>
      {ART[name]}
    </svg>
  )
}
