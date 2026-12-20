import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { HARDWARE_STEPS, PARTS, WIRE_KIND, type PartId, type WireId, type WireKind } from '../../content/hardware'
import { cx } from '../../lib/cx'
import { LedMatrix } from '../led/LedMatrix'
import type { LedContent } from '../led/matrix'

const stepCamera = `${import.meta.env.BASE_URL}real/step-camera.webp`
const stepCheck = `${import.meta.env.BASE_URL}real/step-check.webp`

const W = 1240
const H = 724
const PAPER = '#eef1f5'
const SOFT = '#aab3c0'

/** Every cable as a path from where the signal or the power starts to where it goes. */
const WIRES: Record<WireId, { kind: WireKind; d: string[] }> = {
  mains: { kind: 'mains', d: ['M339 706 V582', 'M339 494 V482 H381 V494', 'M381 582 V620 H837 V640 H878', 'M466 620 V582', 'M566 620 V582', 'M666 620 V582', 'M978 640 H987', 'M1087 640 H1096'] },
  v12: { kind: 'low', d: ['M446 494 V462 H292 V252 H176'] },
  v48: { kind: 'low', d: ['M546 494 V440 H374 V176'] },
  v5: { kind: 'low', d: ['M646 494 V440 H596 V410'] },
  led5: { kind: 'low', d: ['M900 590 V510', 'M950 590 V568 H1010 V548', 'M1037 590 V548', 'M1146 590 V548'] },
  cam: { kind: 'network', d: ['M196 116 H268 V206 H346 V176'] },
  lan: { kind: 'network', d: ['M402 176 V360 H500'] },
  router: { kind: 'network', d: ['M458 176 V206 H668 V172'] },
  usb: { kind: 'network', d: ['M740 310 H837 V452 H878'] },
  ribbon: { kind: 'ribbon', d: ['M964 435 H996', 'M964 463 C980 463 980 479 996 479', 'M964 491 C980 491 980 525 996 525'] },
  air: { kind: 'air', d: ['M792 128 H866'] },
}

const BOARD: Record<'ok' | 'bad', LedContent> = {
  ok: { lines: ['THANK YOU FOR', 'WEARING A HELMET'], tone: 'green', kind: 'nudge' },
  bad: { lines: ['VIOLATION', 'NO HELMET', 'TN 74 •• 3597'], tone: 'red', kind: 'violation' },
}

function Text({ x, y, size = 15, bold, soft, mid, children }: { x: number; y: number; size?: number; bold?: boolean; soft?: boolean; mid?: boolean; children: ReactNode }) {
  return (
    <text x={x} y={y} fontSize={size} fontWeight={bold ? 700 : 520} fill={soft ? SOFT : PAPER} textAnchor={mid ? 'middle' : undefined}>
      {children}
    </text>
  )
}

function Zone({ x, y, w, h, title }: { x: number; y: number; w: number; h: number; title: string }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={14} fill="#2a2f38" stroke="#434a57" strokeWidth={1.5} />
      <Text x={x + 16} y={y + 27} bold>
        {title}
      </Text>
    </g>
  )
}

/** A network socket seen from the front. */
function Port({ x, y, w = 20, h = 16 }: { x: number; y: number; w?: number; h?: number }) {
  return (
    <g>
      <rect x={x - w / 2} y={y - h} width={w} height={h} rx={2} fill="#c9d0da" />
      <rect x={x - w / 2 + 3} y={y - h + 3} width={w - 6} height={h - 4} rx={1} fill="#14171c" />
    </g>
  )
}

/** A power supply in its perforated metal case. */
function Supply({ x, y, w, h, label }: { x: number; y: number; w: number; h: number; label: string }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={4} fill="#aeb7c3" stroke="#757f8d" strokeWidth={1.5} />
      <rect x={x + 6} y={y + 16} width={w - 12} height={h - 36} rx={2} fill="url(#holes)" />
      <rect x={x + 4} y={y + 3} width={w - 8} height={9} rx={2} fill="#1c2026" />
      {[0.2, 0.4, 0.6, 0.8].map((k) => (
        <circle key={k} cx={x + w * k} cy={y + 7.5} r={2.6} fill="#d9dfe7" />
      ))}
      <text x={x + w / 2} y={y + h - 6} textAnchor="middle" fontSize={15} fontWeight={760} fill="#20242b">
        {label}
      </text>
    </g>
  )
}

/** The wiring drawing. Pick a step to see its cables light up, or a part to read about it. */
export function Wiring({ step, part, onPart }: { step: number; part: PartId | null; onPart: (id: PartId) => void }) {
  const [near, setNear] = useState<PartId | null>(null)
  const s = HARDWARE_STEPS[step]
  const parts = part ? [part] : s.parts
  const wires = part ? PARTS[part].wires : s.wires
  const back = part ? [] : (s.back ?? [])

  const hot = (id: PartId, x: number, y: number, w: number, h: number, children: ReactNode) => {
    const on = parts.includes(id)
    return (
      <g
        role="button"
        tabIndex={0}
        aria-label={`${PARTS[id].name}: show what it does`}
        aria-pressed={part === id}
        onClick={() => onPart(id)}
        onKeyDown={(e: KeyboardEvent) => {
          if (e.key !== 'Enter' && e.key !== ' ') return
          e.preventDefault()
          onPart(id)
        }}
        onPointerEnter={() => setNear(id)}
        onPointerLeave={() => setNear(null)}
        onFocus={() => setNear(id)}
        onBlur={() => setNear(null)}
        className="cursor-pointer outline-none transition-opacity duration-300"
        style={{ opacity: on || near === id ? 1 : 0.5 }}
      >
        <rect x={x - 7} y={y - 7} width={w + 14} height={h + 14} rx={11} fill={on ? 'rgba(255,255,255,.09)' : 'transparent'} stroke="#ffffff" strokeWidth={2.5} strokeOpacity={on ? 1 : near === id ? 0.7 : 0} />
        {children}
      </g>
    )
  }

  const wire = (id: WireId) => {
    const { kind, d } = WIRES[id]
    const on = wires.includes(id)
    const flat = kind === 'ribbon'
    return (
      <g key={id} fill="none" strokeLinecap="round" strokeLinejoin="round">
        {d.map((p) => (
          <g key={p}>
            <path d={p} stroke="#15181d" strokeWidth={flat ? 15 : 10} />
            <path d={p} stroke={WIRE_KIND[kind].colour} strokeOpacity={on ? 1 : 0.34} strokeWidth={flat ? 11 : 5} strokeDasharray={kind === 'air' ? '2 11' : undefined} className="transition-[stroke-opacity] duration-300" />
            {on ? <path d={p} stroke="#fff" strokeWidth={flat ? 5 : 4} strokeDasharray="7 41" className={cx('wire-flow', back.includes(id) && 'wire-back')} /> : null}
          </g>
        ))}
      </g>
    )
  }

  const seen = !part && step > 0
  return (
    <div className="overflow-x-auto">
      <div className="relative min-w-[940px]">
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full select-none" role="group" aria-label="Wiring drawing of the planned setup">
          <defs>
            <pattern id="holes" width="7" height="7" patternUnits="userSpaceOnUse">
              <rect width="7" height="7" fill="#98a2b0" />
              <circle cx="3.5" cy="3.5" r="1.9" fill="#59626f" />
            </pattern>
            <linearGradient id="steel" x1="0" x2="1">
              <stop offset="0" stopColor="#7c8696" />
              <stop offset=".35" stopColor="#c5ccd6" />
              <stop offset="1" stopColor="#6a7382" />
            </linearGradient>
            <linearGradient id="shell" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="1" stopColor="#c4cbd5" />
            </linearGradient>
            <clipPath id="view">
              <rect x="38" y="352" width="176" height="212" rx="8" />
            </clipPath>
            <clipPath id="screen">
              <rect x="874" y="66" width="74" height="84" rx="3" />
            </clipPath>
          </defs>

          <Zone x={16} y={16} w={268} h={692} title="On the pole" />
          <Zone x={300} y={16} w={528} h={692} title="In the steel box" />
          <Zone x={846} y={16} w={378} h={180} title="Control room" />
          <Zone x={846} y={210} w={378} h={498} title="LED board over the road" />

          {/* the pole with its arm */}
          <rect x={236} y={66} width={16} height={642} fill="url(#steel)" />
          <rect x={96} y={74} width={146} height={8} rx={3} fill="#aeb7c3" />
          <rect x={150} y={204} width={92} height={7} rx={3} fill="#aeb7c3" />
          <path d="M72 118 L38 352 H214 Z" fill="#fff" fillOpacity={0.07} />

          {/* the rest of the back of the board sits behind the cables */}
          <rect x={864} y={396} width={342} height={304} rx={8} fill="#1b1f25" stroke="#4a5260" strokeWidth={2} />

          {(['mains', 'v12', 'v48', 'v5', 'led5', 'cam', 'lan', 'router', 'usb', 'ribbon', 'air'] as WireId[]).map(wire)}

          {hot(
            'camera',
            62,
            84,
            140,
            82,
            <>
              <path d="M128 82 h16 v14 h-16z" fill="#8b94a3" />
              <path d="M74 92 h118 q6 0 6 6 v34 q0 6 -6 6 h-118z" fill="url(#shell)" />
              <path d="M62 88 h126 l8 6 h-134z" fill="#dfe4ea" />
              <rect x={64} y={96} width={18} height={40} rx={5} fill="#1b1f26" />
              <circle cx={72} cy={116} r={8.5} fill="#0c0e12" />
              <circle cx={70} cy={113} r={3} fill="#5aa9ff" />
              <rect x={150} y={111} width={30} height={5} rx={2} fill="#98a2b0" />
              <Text x={132} y={159} bold mid>
                Network camera
              </Text>
            </>,
          )}
          {hot(
            'lamp',
            96,
            212,
            84,
            94,
            <>
              <rect x={104} y={212} width={72} height={68} rx={10} fill="#171a20" stroke="#59626f" strokeWidth={2} />
              {[0, 1, 2, 3].flatMap((r) =>
                [0, 1, 2, 3].map((c) => <circle key={`${r}${c}`} cx={116 + c * 16} cy={222 + r * 16} r={5} fill="#a3152b" stroke="#ff5068" strokeWidth={1.4} />),
              )}
              <Text x={140} y={300} bold mid>
                Night light
              </Text>
            </>,
          )}

          {/* what the camera sees, and what the RDK finds in it */}
          <g>
            <image href={seen ? stepCheck : stepCamera} x={38} y={352} width={176} height={212} preserveAspectRatio="xMidYMid slice" clipPath="url(#view)" />
            <rect x={38} y={352} width={176} height={212} rx={8} fill="none" stroke="#eef1f5" strokeWidth={2.5} />
            <Text x={38} y={590} bold>
              {seen ? 'What the RDK finds' : 'What the camera sees'}
            </Text>
            <Text x={38} y={611} size={14.5} soft>
              10 pictures a second
            </Text>
            <Text x={38} y={631} size={14.5} soft>
              Example scene
            </Text>
          </g>

          {hot(
            'switch',
            322,
            100,
            160,
            76,
            <>
              <rect x={322} y={100} width={160} height={76} rx={6} fill="#33506f" stroke="#6f8fb1" strokeWidth={1.5} />
              <Text x={336} y={124} size={16} bold>
                PoE switch
              </Text>
              {[346, 402, 430, 458].map((x, i) => (
                <g key={x}>
                  <circle cx={x} cy={150} r={2.6} fill={i === 2 ? '#59626f' : '#3fdb97'} className={i === 2 ? undefined : 'animate-blink'} style={{ animationDelay: `${i * 0.3}s` }} />
                  <Port x={x} y={176} />
                </g>
              ))}
              <circle cx={374} cy={168} r={7} fill="#14171c" stroke="#c9d0da" strokeWidth={2} />
            </>,
          )}

          {hot(
            'router',
            640,
            62,
            152,
            110,
            <>
              <rect x={654} y={62} width={7} height={44} rx={3.5} fill="#e7ebf0" />
              <rect x={771} y={62} width={7} height={44} rx={3.5} fill="#e7ebf0" />
              <rect x={640} y={100} width={152} height={72} rx={9} fill="url(#shell)" />
              <text x={654} y={127} fontSize={16} fontWeight={720} fill="#20242b">
                4G router
              </text>
              {[0, 1, 2, 3].map((i) => (
                <rect key={i} x={752 + i * 7} y={128 - i * 5} width={4.5} height={6 + i * 5} rx={1} fill="#0a7a49" />
              ))}
              <Port x={668} y={172} />
            </>,
          )}

          {hot(
            'rdk',
            500,
            234,
            240,
            176,
            <>
              <Text x={502} y={244} size={17} bold>
                RDK X3
              </Text>
              <Text x={738 - 108} y={244} size={14.5} soft>
                the AI computer
              </Text>
              <rect x={500} y={252} width={240} height={158} rx={9} fill="#0e6148" stroke="#1b8f6b" strokeWidth={1.5} />
              <path d="M520 300 h26 v36 h-18 M706 350 h-22 v30 M640 396 v-14 h-30 M690 290 h14 v-10" stroke="#2aa57f" strokeWidth={1.5} fill="none" />
              {[
                [512, 264],
                [728, 264],
                [512, 398],
                [728, 398],
              ].map(([x, y]) => (
                <circle key={`${x}${y}`} cx={x} cy={y} r={5} fill="#2a2f38" stroke="#e7b84a" strokeWidth={3} />
              ))}
              {/* 40 pins */}
              <rect x={526} y={257} width={166} height={17} rx={2} fill="#14171c" />
              {Array.from({ length: 20 }, (_, i) => (
                <g key={i} fill="#e7b84a">
                  <circle cx={531.5 + i * 8.15} cy={261.5} r={1.9} />
                  <circle cx={531.5 + i * 8.15} cy={269.5} r={1.9} />
                </g>
              ))}
              {/* heat sink on the chip */}
              <rect x={566} y={288} width={92} height={84} rx={4} fill="#9aa4b2" />
              {Array.from({ length: 9 }, (_, i) => (
                <rect key={i} x={571 + i * 9.6} y={291} width={5.4} height={78} fill={i % 2 ? '#c9d0da' : '#dde2e9'} />
              ))}
              <rect x={576} y={315} width={72} height={30} rx={3} fill="#14171c" />
              <text x={612} y={335.5} textAnchor="middle" fontSize={15} fontWeight={740} fill="#ffffff">
                5 TOPS
              </text>
              {/* memory, ports and lights */}
              <rect x={674} y={284} width={30} height={22} rx={2} fill="#14171c" />
              <rect x={524} y={300} width={10} height={30} rx={1} fill="#e7ebf0" />
              <rect x={494} y={344} width={34} height={32} rx={2} fill="#c9d0da" />
              <rect x={494} y={350} width={20} height={20} fill="#14171c" />
              <rect x={714} y={296} width={32} height={27} rx={2} fill="#c9d0da" />
              <rect x={728} y={301} width={18} height={17} fill="#1d6fe0" />
              {[330, 360].map((y) => (
                <g key={y}>
                  <rect x={714} y={y} width={32} height={24} rx={2} fill="#c9d0da" />
                  <rect x={728} y={y + 4} width={18} height={15} fill="#14171c" />
                </g>
              ))}
              <rect x={583} y={398} width={26} height={14} rx={6} fill="#c9d0da" />
              <rect x={588} y={403} width={16} height={5} rx={2.5} fill="#14171c" />
              <rect x={636} y={394} width={38} height={18} rx={2} fill="#c9d0da" />
              <circle cx={548} cy={386} r={3.4} fill="#ff6f61" />
              <circle cx={560} cy={386} r={3.4} fill="#3fdb97" className="animate-blink" />
            </>,
          )}
          {/* the adapter in the cable to the board */}
          <g>
            <rect x={764} y={301} width={44} height={18} rx={4} fill="#14171c" stroke="#8b94a3" strokeWidth={1.5} />
            <Text x={786} y={338} size={14.5} soft mid>
              USB to
            </Text>
            <Text x={786} y={355} size={14.5} soft mid>
              network
            </Text>
          </g>

          {hot(
            'mains',
            322,
            494,
            78,
            88,
            <>
              {[
                [322, '#e8ecf1'],
                [364, '#d5dbe3'],
              ].map(([x, c], i) => (
                <g key={x}>
                  <rect x={Number(x)} y={494} width={34} height={88} rx={4} fill={String(c)} stroke="#757f8d" strokeWidth={1.5} />
                  <circle cx={Number(x) + 17} cy={504} r={4} fill="#59626f" />
                  <circle cx={Number(x) + 17} cy={572} r={4} fill="#59626f" />
                  {i === 0 ? <rect x={333} y={524} width={12} height={26} rx={2} fill="#20242b" /> : <rect x={373} y={528} width={16} height={16} rx={2} fill="#12a065" />}
                </g>
              ))}
            </>,
          )}
          <Text x={352} y={648} bold>
            Breaker and surge guard
          </Text>
          <Text x={352} y={694} size={14.5} soft>
            230 V from the street line
          </Text>

          {hot(
            'supply',
            424,
            494,
            284,
            88,
            <>
              <Supply x={424} y={494} w={84} h={88} label="12 V" />
              <Supply x={524} y={494} w={84} h={88} label="48 V" />
              <Supply x={624} y={494} w={84} h={88} label="5 V" />
            </>,
          )}
          <Text x={728} y={534} bold>
            Power
          </Text>
          <Text x={728} y={553} bold>
            supplies
          </Text>

          {hot(
            'room',
            862,
            56,
            346,
            130,
            <>
              <path d="M930 164 h52 l8 16 h-68z" fill="#59626f" />
              <rect x={866} y={56} width={180} height={108} rx={7} fill="#14171c" stroke="#8b94a3" strokeWidth={2} />
              <rect x={872} y={62} width={168} height={96} rx={3} fill="#eef0f3" />
              <image href={stepCheck} x={874} y={64} width={74} height={92} preserveAspectRatio="xMidYMid slice" clipPath="url(#screen)" />
              <rect x={956} y={70} width={70} height={7} rx={3} fill="#20242b" />
              <rect x={956} y={83} width={54} height={5} rx={2.5} fill="#98a2b0" />
              <rect x={956} y={93} width={62} height={5} rx={2.5} fill="#98a2b0" />
              <rect x={956} y={110} width={76} height={17} rx={4} fill="#0a7a49" />
              <text x={994} y={122.5} textAnchor="middle" fontSize={11.5} fontWeight={720} fill="#fff">
                Approve
              </text>
              <rect x={956} y={132} width={76} height={17} rx={4} fill="#fff" stroke="#b3bbc6" />
              <text x={994} y={144.5} textAnchor="middle" fontSize={11.5} fontWeight={720} fill="#20242b">
                Reject
              </text>
              <Text x={1062} y={92} size={16} bold>
                An officer looks
              </Text>
              <Text x={1062} y={113} size={16} bold>
                and decides
              </Text>
              <Text x={1062} y={138} size={14.5} soft>
                No yes, no fine
              </Text>
            </>,
          )}
          <Text x={829} y={114} size={14.5} bold mid>
            4G
          </Text>

          {hot('board', 866, 252, 338, 108, <rect x={866} y={252} width={338} height={108} rx={6} fill="#0c0e12" />)}
          <Text x={864} y={386} size={14.5} soft>
            The same board from behind
          </Text>

          {hot(
            'card',
            878,
            412,
            86,
            98,
            <>
              <rect x={878} y={412} width={86} height={98} rx={4} fill="#0e6148" stroke="#1b8f6b" strokeWidth={1.5} />
              <rect x={872} y={439} width={26} height={27} rx={2} fill="#c9d0da" />
              <rect x={872} y={444} width={15} height={17} fill="#14171c" />
              <rect x={908} y={446} width={26} height={26} rx={2} fill="#14171c" />
              {[424, 452, 480].map((y) => (
                <g key={y}>
                  <rect x={946} y={y} width={18} height={22} rx={2} fill="#14171c" />
                  {[0, 1, 2, 3].map((i) => (
                    <g key={i} fill="#e7b84a">
                      <circle cx={951} cy={y + 4 + i * 4.7} r={1.4} />
                      <circle cx={956.5} cy={y + 4 + i * 4.7} r={1.4} />
                    </g>
                  ))}
                </g>
              ))}
              <text x={884} y={430} fontSize={13.5} fontWeight={720} fill="#fff">
                LED card
              </text>
            </>,
          )}
          {/* 5 x 3 modules from behind, joined by ribbons */}
          <g style={{ opacity: parts.includes('board') ? 1 : 0.6 }} className="pointer-events-none transition-opacity duration-300">
            {[0, 1, 2].flatMap((r) =>
              [0, 1, 2, 3, 4].map((c) => (
                <g key={`${r}${c}`} transform={`translate(${996 + c * 40} ${410 + r * 46})`}>
                  <rect x={1} y={1} width={38} height={44} rx={2} fill="#2d323c" stroke="#4a5260" />
                  <rect x={4} y={15} width={7} height={16} rx={1} fill="#0c0e12" stroke="#98a2b0" strokeWidth={0.8} />
                  <rect x={29} y={15} width={7} height={16} rx={1} fill="#0c0e12" stroke="#98a2b0" strokeWidth={0.8} />
                  <rect x={15} y={19} width={10} height={8} rx={1} fill="#e7ebf0" />
                  {c < 4 ? <rect x={31} y={18} width={18} height={10} rx={2} fill={WIRE_KIND.ribbon.colour} /> : null}
                </g>
              )),
            )}
            {[878, 987, 1096].map((x) => (
              <Supply key={x} x={x} y={590} w={100} h={76} label="5 V" />
            ))}
          </g>
          <Text x={878} y={689} size={14.5} soft>
            15 modules, one supply for each row
          </Text>
        </svg>
        {/* the real board of this website hangs in the drawing */}
        <div aria-hidden className="pointer-events-none absolute" style={{ left: `${(872 / W) * 100}%`, top: `${(257 / H) * 100}%`, width: `${(326 / W) * 100}%` }}>
          <LedMatrix content={BOARD[!part && step >= 2 && step < 4 ? 'bad' : 'ok']} />
        </div>
      </div>
    </div>
  )
}
