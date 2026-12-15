import type { EventType } from '../../api/types'
import { cx } from '../../lib/cx'
import { RoadSign, type SignName } from '../signs/RoadSign'

/** Each kind of event is marked by the road sign that covers it. */
const SIGN: Record<EventType, SignName> = {
  no_helmet: 'helmet',
  triple_riding: 'triple',
  overspeed: 'speed',
  wrong_side: 'wrong-side',
  phone_use: 'phone',
  near_miss: 'walker',
  fail_to_yield: 'crossing',
  crash: 'crash',
  document_expired: 'documents',
}

export function EventIcon({ type, size = 'md' }: { type: EventType; size?: 'sm' | 'md' | 'lg' }) {
  return <RoadSign name={SIGN[type]} className={cx('drop-shadow-[0_0_0.5px_rgb(20_23_29/0.55)]', size === 'sm' && 'size-8', size === 'md' && 'size-10', size === 'lg' && 'size-14')} />
}
