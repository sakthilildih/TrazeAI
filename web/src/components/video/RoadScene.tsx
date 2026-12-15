import { useId } from 'react'
import { buildRoadGeometry } from '../../sim/roadGeometry'

const GEOM = buildRoadGeometry()

/**
 * Static SVG of the simulated junction: road geometry projected through the same camera model the
 * simulation uses, so synthetic boxes sit on the drawn lanes. Decorative (aria-hidden).
 */
export function RoadScene({ className }: { className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const id = (n: string) => `${uid}-${n}`
  const fill = (f?: string) => (f === 'url(#asphalt)' ? `url(#${id('asphalt')})` : f)
  return (
    <svg
      viewBox="0 0 1920 1080"
      preserveAspectRatio="xMidYMid slice"
      className={className}
      aria-hidden
      focusable="false"
    >
      <defs>
        <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0a1115" />
          <stop offset="1" stopColor="#15232b" />
        </linearGradient>
        <linearGradient id={id('asphalt')} gradientUnits="userSpaceOnUse" x1="0" y1={GEOM.horizon} x2="0" y2="1080">
          <stop offset="0" stopColor="#2a343a" />
          <stop offset="0.35" stopColor="#222a2f" />
          <stop offset="1" stopColor="#1b2226" />
        </linearGradient>
        <radialGradient id={id('pool')}>
          <stop offset="0" stopColor="#dfe9ff" stopOpacity="0.085" />
          <stop offset="1" stopColor="#dfe9ff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id('lamp')}>
          <stop offset="0" stopColor="#f2f6ff" stopOpacity="0.95" />
          <stop offset="0.35" stopColor="#cddcff" stopOpacity="0.35" />
          <stop offset="1" stopColor="#cddcff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id('vignette')} cx="0.5" cy="0.55" r="0.75">
          <stop offset="0.6" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.55" />
        </radialGradient>
      </defs>
      <rect width="1920" height="1080" fill="#11191d" />
      <rect width="1920" height={GEOM.horizon + 4} fill={`url(#${id('sky')})`} />
      <g>
        {GEOM.buildings.map((s, i) => (
          <path key={i} d={s.d} fill={s.fill} />
        ))}
        {GEOM.windows.map((s, i) => (
          <path key={i} d={s.d} fill={s.fill} opacity={s.opacity} />
        ))}
      </g>
      <g>
        {GEOM.ground.map((s, i) => (
          <path key={i} d={s.d} fill={fill(s.fill)} />
        ))}
        {GEOM.pools.map((p, i) => (
          <ellipse key={i} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={`url(#${id('pool')})`} />
        ))}
        {GEOM.kerbs.map((s, i) => (
          <path key={i} d={s.d} fill={s.fill} opacity={s.opacity} />
        ))}
        {GEOM.markings.map((s, i) => (
          <path key={i} d={s.d} fill={s.fill} opacity={s.opacity} />
        ))}
      </g>
      <g>
        {GEOM.poles.map((s, i) => (
          <path key={i} d={s.d} stroke={s.stroke} strokeWidth={s.strokeWidth} fill="none" strokeLinecap="round" />
        ))}
        {GEOM.lamps.map((l, i) => (
          <circle key={i} cx={l.cx} cy={l.cy} r={l.r * 3} fill={`url(#${id('lamp')})`} />
        ))}
      </g>
      <rect width="1920" height="1080" fill={`url(#${id('vignette')})`} />
    </svg>
  )
}
