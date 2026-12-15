import { useId, type ReactNode } from 'react'
import type { Seat, TrazeEvent } from '../../api/types'
import { createRng, hashString } from '../../lib/rng'
import { osdStamp } from '../../lib/format'
import { cx } from '../../lib/cx'

/**
 * Mock evidence: an SVG illustration standing in for the blurred snapshot the engine would store.
 * Heads and the plate are blurred unless `revealed`. Always watermarked as an illustration.
 */

const HORIZON = 96
const RED = '#ff6259'
const AMBER = '#f7b23b'
const BLUE = '#5da9ff'

/** Perspective dash segments between bottom point a and vanishing point b. */
function dashes(a: [number, number], b: [number, number], wBottom: number, count = 9, duty = 0.5) {
  const out: string[] = []
  for (let k = 0; k < count; k++) {
    const t0 = 1 - Math.pow(0.7, k)
    const t1 = 1 - Math.pow(0.7, k + 1)
    const tm = t0 + (t1 - t0) * duty
    const P = (t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, wBottom * (1 - t)] as const
    const [x0, y0, w0] = P(t0)
    const [x1, y1, w1] = P(tm)
    out.push(`M${x0 - w0 / 2},${y0}L${x0 + w0 / 2},${y0}L${x1 + w1 / 2},${y1}L${x1 - w1 / 2},${y1}Z`)
  }
  return out
}

function Box({
  x,
  y,
  w,
  h,
  colour,
  label,
  dashed,
  labelBelow,
}: {
  x: number
  y: number
  w: number
  h: number
  colour: string
  label?: string
  dashed?: boolean
  labelBelow?: boolean
}) {
  const tw = label ? label.length * 6.1 + 12 : 0
  const ly = labelBelow ? y + h + 3 : y - 17
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={colour} fillOpacity={0.06} stroke={colour} strokeWidth={2} strokeDasharray={dashed ? '5 4' : undefined} rx={2} />
      {label ? (
        <g>
          <rect x={x} y={ly} width={tw} height={15} rx={3} fill={colour} />
          <text x={x + 6} y={ly + 11} fontSize={10.5} fontWeight={700} fill="#0d1215" fontFamily="'Atkinson Hyperlegible Next Variable', sans-serif">
            {label}
          </text>
        </g>
      ) : null}
    </g>
  )
}

interface Head {
  x: number
  y: number
  r: number
  helmet: boolean
  helmetColour: string
  seat: Seat
}

function HeadShape({ h, front }: { h: Head; front: boolean }) {
  if (h.helmet)
    return (
      <g>
        <circle cx={h.x} cy={h.y} r={h.r + 3} fill={h.helmetColour} />
        <path d={`M${h.x - h.r - 3},${h.y + 3} Q${h.x},${h.y + h.r + 8} ${h.x + h.r + 3},${h.y + 3}`} fill="none" stroke="#0b0d0e" strokeOpacity={0.55} strokeWidth={3} />
        {front ? <rect x={h.x - h.r + 1} y={h.y - 4} width={2 * h.r - 2} height={10} rx={5} fill="#141a1d" opacity={0.85} /> : null}
        <ellipse cx={h.x - h.r * 0.35} cy={h.y - h.r * 0.45} rx={h.r * 0.35} ry={h.r * 0.2} fill="#fff" opacity={0.28} />
      </g>
    )
  return (
    <g>
      <circle cx={h.x} cy={h.y} r={h.r} fill="#8d5f43" />
      <path d={`M${h.x - h.r},${h.y + (front ? -2 : 4)} A${h.r},${h.r} 0 0 1 ${h.x + h.r},${h.y + (front ? -2 : 4)} Z`} fill="#17120f" />
      {front ? (
        <g fill="#2a1d16">
          <circle cx={h.x - h.r * 0.35} cy={h.y + 2} r={1.6} />
          <circle cx={h.x + h.r * 0.35} cy={h.y + 2} r={1.6} />
        </g>
      ) : null}
    </g>
  )
}

export function EvidenceFrame({
  event,
  revealed,
  plateText,
  cameraName,
  className,
  children,
  variant = 'evidence',
  blurFaces,
  blurPlate,
}: {
  event: TrazeEvent
  revealed: boolean
  plateText: string | null
  cameraName: string
  className?: string
  children?: ReactNode
  /** board: tight crop on the subject for the LED board's photo panel (no boxes, no OSD). */
  variant?: 'evidence' | 'board'
  blurFaces?: boolean
  blurPlate?: boolean
}) {
  const facesBlurred = blurFaces ?? !revealed
  const plateBlurred = blurPlate ?? !revealed
  const board = variant === 'board'
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const id = (n: string) => `${uid}-${n}`
  const rng = createRng(hashString(event.id))
  const cls = event.vehicle?.cls ?? (event.type === 'near_miss' ? event.details.vehicle_cls : 'car')
  const front = event.type === 'wrong_side'
  const pedestrianScene = event.type === 'near_miss' || event.type === 'fail_to_yield'
  const bodyColour = rng.pick(['#3b4a5c', '#5a2f2f', '#2f3a33', '#4a4a4f', '#6b5b3e', '#283b52'])
  const shirts = ['#7d8fa3', '#b86b4b', '#4f7a5d', '#c9b26b', '#8a6fb0', '#a14848', '#d6d6d0']
  const helmetColours = ['#dfe4e8', '#c8463c', '#2f63c9', '#202326', '#d9b21f']
  const plateShown = !(blurPlate ?? !revealed) && plateText ? plateText : (event.vehicle?.plate?.masked ?? 'TN •• •• ••••')
  const ts = new Date(event.ts).getTime()

  // riders for two-wheeler scenes
  const ridersN =
    event.type === 'triple_riding'
      ? event.details.riders
      : event.type === 'no_helmet'
        ? event.details.riders_on_vehicle
        : cls === 'two_wheeler'
          ? rng.int(1, 2)
          : 0
  const bareSeat: Seat | null = event.type === 'no_helmet' ? event.details.seat : null
  const seats: Seat[] = (['rider', 'pillion1', 'pillion2'] as Seat[]).slice(0, Math.max(1, Math.min(3, ridersN)))
  const headLayout: Record<number, { x: number; y: number; r: number }[]> = {
    1: [{ x: 320, y: 128, r: 19 }],
    2: [
      { x: 323, y: 106, r: 17 },
      { x: 316, y: 140, r: 19 },
    ],
    3: [
      { x: 326, y: 92, r: 16 },
      { x: 309, y: 118, r: 17 },
      { x: 331, y: 147, r: 19 },
    ],
  }
  const heads: Head[] =
    cls === 'two_wheeler'
      ? seats.map((seat, i) => {
          const p = headLayout[seats.length][i]
          const helmet =
            event.type === 'triple_riding' ? seat === 'rider' : bareSeat ? seat !== bareSeat : rng.chance(0.85)
          return { ...p, seat, helmet, helmetColour: rng.pick(helmetColours) }
        })
      : []
  // in rear view the rearmost seat is nearest the camera and drawn last
  const drawOrder = front ? [...heads].reverse() : heads

  const tone =
    event.type === 'overspeed' || pedestrianScene ? AMBER : event.type === 'document_expired' ? BLUE : RED

  const vehicleBox =
    cls === 'two_wheeler'
      ? { x: 272, y: (heads[0]?.y ?? 128) - 26, w: 96, h: 330 - ((heads[0]?.y ?? 128) - 26) }
      : cls === 'bus' || cls === 'truck'
        ? { x: 178, y: 96, w: 284, h: 230 }
        : cls === 'three_wheeler'
          ? { x: 238, y: 132, w: 164, h: 182 }
          : { x: 214, y: 186, w: 212, h: 132 }

  let label = ''
  if (event.type === 'overspeed') label = `${event.details.speed_kmh} km/h`
  else if (event.type === 'wrong_side') label = 'Wrong side'
  else if (event.type === 'triple_riding') label = `Triple riding (${event.details.riders})`
  else if (event.type === 'phone_use') label = 'Phone use (experimental)'
  else if (event.type === 'near_miss') label = `PET ${event.details.pet_s.toFixed(2)} s`
  else if (event.type === 'fail_to_yield') label = 'Did not give way'
  else if (event.type === 'document_expired') label = 'Plate read'
  else if (event.type === 'crash') label = 'Possible crash'

  const bareHead = bareSeat ? heads.find((h) => h.seat === bareSeat) : null
  const phoneHead = event.type === 'phone_use' ? heads[0] : null

  return (
    <div className={cx(board ? 'relative size-full overflow-hidden' : 'relative overflow-hidden rounded-[10px] bg-black ring-1 ring-line', className)}>
      <svg
        viewBox={board ? '178 72 284 258' : '0 0 640 360'}
        preserveAspectRatio={board ? 'xMidYMid slice' : undefined}
        className={board ? 'block size-full' : 'block h-auto w-full'}
        role="img"
        aria-label={
          board
            ? `Board photo (illustration), ${facesBlurred ? 'faces blurred' : 'faces visible'}`
            : `Illustrated evidence frame${revealed ? ', plate and faces revealed' : ', plate and faces blurred'}`
        }
      >
        <defs>
          <linearGradient id={id('road')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2b353a" />
            <stop offset="1" stopColor="#1b2226" />
          </linearGradient>
          <radialGradient id={id('lamp')}>
            <stop offset="0" stopColor="#e9f0ff" stopOpacity="0.5" />
            <stop offset="1" stopColor="#e9f0ff" stopOpacity="0" />
          </radialGradient>
          <filter id={id('blur')} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="6.5" />
          </filter>
          <filter id={id('glow')} x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
          <pattern id={id('hatch')} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(135)">
            <rect width="8" height="8" fill="#16121f" />
            <rect width="4" height="8" fill="#bba2ff" fillOpacity="0.22" />
          </pattern>
        </defs>

        {/* scene */}
        <rect width="640" height="360" fill="#0f1619" />
        <path d="M400,96 L400,44 L452,44 L452,96 Z M470,96 L470,20 L540,20 L540,96 Z M560,96 L560,58 L640,58 L640,96 Z M0,96 L0,50 L70,50 L70,96 Z M90,96 L90,30 L150,30 L150,96 Z" fill="#141c20" />
        <circle cx="560" cy="34" r="70" fill={`url(#${id('lamp')})`} />
        <path d={`M-40,360 L680,360 L372,${HORIZON} L268,${HORIZON} Z`} fill={`url(#${id('road')})`} />
        <path d={`M-40,360 L268,${HORIZON} L0,${HORIZON} L0,360 Z`} fill="#1b2327" />
        <path d={`M680,360 L372,${HORIZON} L640,${HORIZON} L640,360 Z`} fill="#1b2327" />
        {dashes([-40, 360], [268, HORIZON], 9, 12, 0.5).map((d, i) => (
          <path key={`k${i}`} d={d} fill={i % 2 ? '#0b0f11' : '#9a8740'} />
        ))}
        {dashes([150, 360], [298, HORIZON], 6).map((d, i) => (
          <path key={`l${i}`} d={d} fill="#e9ede8" opacity={0.62} />
        ))}
        {dashes([490, 360], [342, HORIZON], 6).map((d, i) => (
          <path key={`r${i}`} d={d} fill="#e9ede8" opacity={0.62} />
        ))}
        {pedestrianScene
          ? Array.from({ length: 12 }, (_, i) => {
              const x0 = -20 + i * 58
              return <path key={`z${i}`} d={`M${x0},352 L${x0 + 32},352 L${x0 + 30},328 L${x0 + 4},328 Z`} fill="#e9ede8" opacity={0.72} />
            })
          : null}

        {/* subject vehicle */}
        <ellipse cx="320" cy={cls === 'two_wheeler' ? 324 : 318} rx={cls === 'two_wheeler' ? 46 : 120} ry="9" fill="#000" opacity="0.5" />
        {cls === 'two_wheeler' ? (
          <g>
            {/* legs */}
            <path d="M294,232 L284,296 L296,300 L304,240 Z M346,232 L356,296 L344,300 L336,240 Z" fill="#23262b" />
            <rect x="279" y="294" width="20" height="9" rx="3" fill="#0c0d0e" />
            <rect x="341" y="294" width="20" height="9" rx="3" fill="#0c0d0e" />
            <rect x="309" y="266" width="22" height="56" rx="10" fill="#0b0d0e" />
            <path d="M288,262 L294,230 Q320,220 346,230 L352,262 Z" fill={bodyColour} />
            {front ? (
              <g>
                <circle cx="320" cy="236" r="9" fill="#fff6d8" />
                <circle cx="320" cy="236" r="16" fill="#fff3c4" opacity="0.6" filter={`url(#${id('glow')})`} />
              </g>
            ) : (
              <g>
                <rect x="306" y="252" width="28" height="7" rx="3" fill="#ff3b2f" />
                <rect x="302" y="249" width="36" height="12" rx="5" fill="#ff3b2f" opacity="0.55" filter={`url(#${id('glow')})`} />
              </g>
            )}
            {/* riders: torsos then heads */}
            {drawOrder.map((h, i) => {
              const shirt = shirts[(hashString(event.id + h.seat) >>> 0) % shirts.length]
              const tw = h.r * 3
              return <rect key={`t${i}`} x={h.x - tw / 2} y={h.y + h.r - 2} width={tw} height={232 - (h.y + h.r - 2) + 6} rx={h.r * 0.9} fill={shirt} />
            })}
            <g filter={facesBlurred ? `url(#${id('blur')})` : undefined}>
              {drawOrder.map((h, i) => (
                <HeadShape key={`h${i}`} h={h} front={front} />
              ))}
            </g>
            {phoneHead ? <rect x={phoneHead.x + phoneHead.r - 2} y={phoneHead.y - 6} width="7" height="13" rx="1.5" fill="#0a0c0e" stroke="#59636b" strokeWidth="1" /> : null}
          </g>
        ) : cls === 'three_wheeler' ? (
          <g>
            <path d="M248,150 Q320,124 392,150 L398,252 L242,252 Z" fill="#191b1c" />
            <rect x="272" y="166" width="96" height="44" rx="6" fill="#0d1215" />
            <rect x="242" y="250" width="156" height="44" rx="6" fill="#d8b21b" />
            <rect x="248" y="262" width="14" height="10" rx="2" fill="#ff3b2f" />
            <rect x="378" y="262" width="14" height="10" rx="2" fill="#ff3b2f" />
            <rect x="244" y="290" width="26" height="26" rx="6" fill="#0b0d0e" />
            <rect x="370" y="290" width="26" height="26" rx="6" fill="#0b0d0e" />
          </g>
        ) : cls === 'bus' || cls === 'truck' ? (
          <g>
            <rect x="182" y="100" width="276" height="206" rx="10" fill={cls === 'bus' ? '#7a2e2a' : '#3d4a3a'} />
            <rect x="198" y="118" width="244" height="80" rx="6" fill="#0d1215" />
            <rect x="196" y="254" width="26" height="16" rx="3" fill="#ff3b2f" />
            <rect x="418" y="254" width="26" height="16" rx="3" fill="#ff3b2f" />
            <rect x="190" y="300" width="36" height="24" rx="5" fill="#0b0d0e" />
            <rect x="414" y="300" width="36" height="24" rx="5" fill="#0b0d0e" />
          </g>
        ) : (
          <g>
            <path d="M220,300 L224,216 Q232,196 260,192 L380,192 Q408,196 416,216 L420,300 Q420,312 408,312 L232,312 Q220,312 220,300 Z" fill={bodyColour} />
            <path d="M246,216 L262,200 L378,200 L394,216 Z" fill="#0d1215" />
            <rect x="226" y="232" width="30" height="13" rx="3" fill="#ff3b2f" />
            <rect x="384" y="232" width="30" height="13" rx="3" fill="#ff3b2f" />
            <rect x="222" y="286" width="196" height="16" rx="5" fill="#000" opacity="0.28" />
            <rect x="228" y="302" width="26" height="20" rx="4" fill="#0b0d0e" />
            <rect x="386" y="302" width="26" height="20" rx="4" fill="#0b0d0e" />
          </g>
        )}

        {/* number plate */}
        {(() => {
          const py = cls === 'two_wheeler' ? (front ? 250 : 270) : cls === 'bus' || cls === 'truck' ? 270 : cls === 'three_wheeler' ? 262 : 258
          return (
            <g>
              <rect x="290" y={py} width="60" height="17" rx="2" fill="#f1f2ee" stroke="#8b8f8a" strokeWidth="0.8" />
              <text
                x="320"
                y={py + 12.2}
                textAnchor="middle"
                fontSize="8.8"
                fontWeight="700"
                letterSpacing="0.4"
                fill="#111"
                fontFamily="'Atkinson Hyperlegible Mono Variable', monospace"
                filter={plateBlurred ? `url(#${id('blur')})` : undefined}
              >
                {plateShown}
              </text>
            </g>
          )
        })()}

        {/* pedestrian in crossing scenes */}
        {pedestrianScene ? (
          <g>
            <rect x="120" y="228" width="16" height="44" rx="6" fill="#5b6f86" />
            <path d="M122,270 L116,312 L124,312 L129,276 L134,312 L142,312 L136,270 Z" fill="#262a30" />
            <g filter={facesBlurred ? `url(#${id('blur')})` : undefined}>
              <circle cx="128" cy="218" r="9" fill="#8d5f43" />
              <path d="M119,216 A9,9 0 0 1 137,216 Z" fill="#17120f" />
            </g>
            <Box x={110} y={204} w={38} h={112} colour={BLUE} label="Pedestrian" />
          </g>
        ) : null}

        {board ? null : (
          <>
        {/* detection boxes */}
        {event.type === 'no_helmet' && bareHead ? (
          <>
            <Box {...vehicleBox} colour="rgba(237,241,243,0.75)" dashed />
            <Box x={bareHead.x - bareHead.r - 7} y={bareHead.y - bareHead.r - 7} w={(bareHead.r + 7) * 2} h={(bareHead.r + 7) * 2} colour={RED} label={`No helmet: ${bareHead.seat === 'rider' ? 'rider' : bareHead.seat === 'pillion1' ? 'pillion 1' : 'pillion 2'}`} />
          </>
        ) : (
          <Box {...vehicleBox} colour={tone} label={label || undefined} />
        )}
        <rect x="286" y={cls === 'two_wheeler' ? (front ? 246 : 266) : cls === 'bus' || cls === 'truck' ? 266 : cls === 'three_wheeler' ? 258 : 254} width="68" height="25" rx="2" fill="none" stroke={BLUE} strokeWidth="1.5" strokeDasharray="4 3" />

        {/* OSD */}
        <g fontFamily="'Atkinson Hyperlegible Mono Variable', monospace" fontSize="11.5" fill="#f4f7f8" letterSpacing="0.6" style={{ paintOrder: 'stroke' }} stroke="#000" strokeWidth="2.5" strokeOpacity="0.85">
          <text x="14" y="22">{cameraName.toUpperCase()}</text>
          <text x="626" y="22" textAnchor="end">
            {osdStamp(ts)}
          </text>
        </g>

        {/* provenance watermark */}
        <g>
          <rect x="12" y="330" width="214" height="20" rx="10" fill={`url(#${id('hatch')})`} stroke="#bba2ff" strokeOpacity="0.6" />
          <text x="24" y="344" fontSize="10.5" fontWeight="700" fill="#bba2ff" letterSpacing="0.5" fontFamily="'Atkinson Hyperlegible Next Variable', sans-serif">
            ILLUSTRATION, NOT A REAL SNAPSHOT
          </text>
        </g>
          </>
        )}
      </svg>
      {children}
    </div>
  )
}
