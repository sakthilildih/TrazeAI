import type { EventType } from '../../api/types'
import { EVENT_TONE } from '../../lib/format'
import { cx } from '../../lib/cx'
import { EVENT_ICON } from './eventIcons'

const BOX = {
  violation: 'bg-violation/14 text-violation ring-violation/35',
  warning: 'bg-warning/14 text-warning ring-warning/35',
  info: 'bg-info/14 text-info ring-info/35',
}

export function EventIcon({ type, size = 'md' }: { type: EventType; size?: 'sm' | 'md' | 'lg' }) {
  const Icon = EVENT_ICON[type]
  return (
    <span
      aria-hidden
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-[7px] ring-1 ring-inset',
        BOX[EVENT_TONE[type]],
        size === 'sm' && 'size-7',
        size === 'md' && 'size-9',
        size === 'lg' && 'size-11',
      )}
    >
      <Icon className={size === 'lg' ? 'size-6' : size === 'md' ? 'size-[18px]' : 'size-4'} strokeWidth={2.2} />
    </span>
  )
}
