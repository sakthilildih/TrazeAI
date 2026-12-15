import { cx } from '../../lib/cx'

/** 5x5 LED dot mark with a lit "T" and a red tally dot, plus the wordmark. */
export function Logo({ className, size = 'md' }: { className?: string; size?: 'md' | 'lg' }) {
  const lit = new Set(['0,0', '1,0', '2,0', '3,0', '4,0', '2,1', '2,2', '2,3', '2,4'])
  const dots = []
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 5; x++) {
      const on = lit.has(`${x},${y}`)
      const tally = x === 4 && y === 4
      dots.push(
        <circle
          key={`${x}-${y}`}
          cx={4 + x * 6}
          cy={4 + y * 6}
          r={2.15}
          fill={tally ? '#ff6259' : on ? '#edf1f3' : '#2b363e'}
        />,
      )
    }
  return (
    <span className={cx('inline-flex items-center gap-2.5', className)}>
      <svg viewBox="0 0 32 32" aria-hidden className={size === 'lg' ? 'size-8' : 'size-7'}>
        <rect width="32" height="32" rx="7" fill="#0d1215" stroke="#34424c" />
        <g transform="translate(1 1)">{dots}</g>
      </svg>
      <span
        className={cx('font-display font-[750] tracking-[0.04em] text-fg', size === 'lg' ? 'text-[22px]' : 'text-[19px]')}
        style={{ fontStretch: '78%' }}
      >
        TRAZEAI
      </span>
    </span>
  )
}
