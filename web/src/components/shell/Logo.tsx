import { cx } from '../../lib/cx'

/** A helmet seen through a camera's focus frame: what TRAZEAI looks for. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <rect width="32" height="32" rx="7" fill="#ffc629" />
      <path d="M5.5 10V7a1.5 1.5 0 0 1 1.5-1.5h3M22 5.5h3A1.5 1.5 0 0 1 26.5 7v3M26.5 22v3a1.5 1.5 0 0 1-1.5 1.5h-3M10 26.5H7A1.5 1.5 0 0 1 5.5 25v-3" fill="none" stroke="#20242b" strokeWidth="2" strokeLinecap="round" />
      <path d="M9 19.2c-.6-6 2.6-9.4 7.5-9.4 4.2 0 6.9 2.9 6.9 6.9v2.1c0 .7-.5 1.2-1.2 1.2H17l-1.5 2H10.3c-.7 0-1.2-.5-1.3-1.2z" fill="#20242b" />
      <path d="M17.3 14.2h5.5c.4.8.6 1.6.6 2.6h-5.7c-1 0-1.7-.6-1.7-1.3s.5-1.3 1.3-1.3z" fill="#ffc629" />
    </svg>
  )
}

export function Logo({ className, size = 'md', tone = 'dark' }: { className?: string; size?: 'md' | 'lg'; tone?: 'dark' | 'light' }) {
  return (
    <span className={cx('inline-flex items-center gap-2.5', className)}>
      <LogoMark className={size === 'lg' ? 'size-9' : 'size-8'} />
      <span
        className={cx('font-[820] tracking-[-0.01em]', tone === 'light' ? 'text-white' : 'text-asphalt', size === 'lg' ? 'text-[23px]' : 'text-[20px]')}
        style={{ fontStretch: '112%' }}
      >
        TRAZEAI
      </span>
    </span>
  )
}
