import type { ReactNode } from 'react'
import { cx } from '../../lib/cx'

const TONE = {
  white: 'bg-white text-fg',
  pavement: 'bg-ink-0 text-fg',
  asphalt: 'on-dark bg-asphalt text-white',
  blue: 'on-dark bg-signblue text-white',
  yellow: 'on-yellow bg-marigold text-asphalt',
} as const

export function Wide({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12', className)}>{children}</div>
}

export function Title({ id, children, className }: { id?: string; children: ReactNode; className?: string }) {
  return (
    <h2 id={id} className={cx('headline max-w-[19ch] text-[clamp(31px,4.1vw,58px)]', className)}>
      {children}
    </h2>
  )
}

export function Lead({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx('mt-5 max-w-[58ch] text-[clamp(17px,1.4vw,20px)] leading-[1.5]', className)}>{children}</p>
}

/** A full-width band of the page in one of the road's colours. */
export function Section({ id, tone = 'white', children, className }: { id: string; tone?: keyof typeof TONE; children: ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className={cx('relative scroll-mt-16 py-[clamp(72px,8.6vw,128px)]', TONE[tone], className)}>
      {children}
    </section>
  )
}
