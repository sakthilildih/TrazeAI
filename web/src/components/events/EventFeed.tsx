import { useMemo, useState } from 'react'
import type { EventType, TrazeEvent } from '../../api/types'
import { useEventsState } from '../../store/events'
import { cameraName, useCameras } from '../../store/cameras'
import { useNow } from '../../lib/hooks'
import { isSure } from '../../lib/boardPolicy'
import { relTime } from '../../lib/format'
import { eventHeadline, eventStatus } from '../../lib/eventText'
import { fineTotal, finesFor } from '../../lib/fines'
import { cx } from '../../lib/cx'
import type { Tone } from '../../lib/tones'
import { PlateText, Segmented } from '../ui/primitives'
import { EventIcon } from '../ui/EventIcon'
import { Dialog } from '../ui/Dialog'
import { EventDetail } from './EventDetail'

type Group = 'all' | 'riders' | 'crash'
const GROUPS: Record<Group, EventType[] | null> = {
  all: null,
  riders: ['no_helmet', 'triple_riding', 'overspeed', 'wrong_side', 'phone_use', 'document_expired'],
  crash: ['crash'],
}

const STATUS_TEXT: Record<Tone, string> = {
  violation: 'text-violation',
  warning: 'text-warning',
  safe: 'text-safe',
  info: 'text-info',
  neutral: 'text-fg-2',
  sim: 'text-sim',
}

/** One event in a list: its road sign, what happened, whose plate, and where it stands. */
export function EventRow({
  event,
  onOpen,
  showCamera,
  fresh = false,
  selected = false,
}: {
  event: TrazeEvent
  onOpen: () => void
  showCamera: boolean
  fresh?: boolean
  selected?: boolean
}) {
  const now = useNow()
  const cameras = useCameras()
  const status = eventStatus(event)
  const fine = fineTotal(finesFor(event))
  return (
    <li className={cx('border-b border-line last:border-0', fresh && 'animate-flash')}>
      <button
        type="button"
        onClick={onOpen}
        aria-current={selected ? 'true' : undefined}
        data-event-id={event.id}
        className={cx(
          'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors focus-visible:outline-offset-[-3px]',
          selected ? 'bg-marigold-3' : 'hover:bg-ink-2',
        )}
      >
        <EventIcon type={event.type} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[15.5px] leading-snug font-[700] text-asphalt">{eventHeadline(event)}</span>
            <span className="tabular shrink-0 text-[13px] text-fg-2">{relTime(event.ts, now)}</span>
          </span>
          <span className="mt-1 flex items-center gap-2 text-[13.5px] text-fg-2">
            {event.vehicle?.plate ? <PlateText className="!text-[12px]">{event.vehicle.plate.masked}</PlateText> : null}
            {showCamera ? <span className="truncate">{cameraName(event.camera_id, cameras).replace('Demo Camera', 'Cam')}</span> : null}
            <span className="ml-auto flex shrink-0 items-center gap-2 text-[13px] font-[650]">
              {fine && event.review.status !== 'rejected' ? <span className="tabular text-asphalt">{fine}</span> : null}
              <span className={STATUS_TEXT[status.tone]}>{status.label}</span>
            </span>
          </span>
        </span>
      </button>
    </li>
  )
}

export function EventFeed({ cameraId, onlyThis = false, className }: {
  cameraId: string
  /** A recorded video: start with this camera, and list what has come up since the page opened. */
  onlyThis?: boolean
  className?: string
}) {
  const state = useEventsState()
  const cameras = useCameras()
  const [group, setGroup] = useState<Group>('all')
  const [scope, setScope] = useState<'all' | 'this'>(onlyThis ? 'this' : 'all')
  const [openId, setOpenId] = useState<string | null>(null)
  const arrivals = useMemo(() => new Set(state.arrivals), [state.arrivals])

  const list = useMemo(() => {
    const types = GROUPS[group]
    return state.events
      .filter((e) => isSure(e) && (types ? types.includes(e.type) : true) && (scope === 'all' || (e.camera_id === cameraId && (!onlyThis || arrivals.has(e.id)))))
      .slice(0, 60)
  }, [state.events, group, scope, cameraId, onlyThis, arrivals])

  const open = openId ? state.events.find((e) => e.id === openId) : null

  return (
    <section aria-labelledby="feed-title" className={cx('panel flex min-h-0 flex-col overflow-hidden', className)}>
      <div className="space-y-3 border-b border-line px-4 pt-4 pb-3.5">
        <div className="flex items-center justify-between gap-3">
          <h2 id="feed-title" className="panel-title">
            Events
          </h2>
          <Segmented
            size="sm"
            label="Cameras"
            value={scope}
            onChange={setScope}
            options={[
              { value: 'all', label: 'All cameras' },
              { value: 'this', label: cameraName(cameraId, cameras).replace('Demo Camera', 'Cam') },
            ]}
          />
        </div>
        <Segmented
          size="sm"
          label="Event types"
          value={group}
          onChange={setGroup}
          className="w-full [&>button]:flex-auto [&>button]:justify-center [&>button]:px-1.5"
          options={[
            { value: 'all', label: 'All' },
            { value: 'riders', label: 'Riders' },
            { value: 'crash', label: 'Crashes' },
          ]}
        />
      </div>
      <ol aria-live="polite" aria-relevant="additions" className="min-h-0 flex-1 overflow-y-auto max-xl:max-h-[520px]">
        {state.status === 'loading' && list.length === 0 ? <li className="px-4 py-6 text-[15px] text-fg-2">Loading events…</li> : null}
        {state.status !== 'loading' && list.length === 0 ? (
          <li className="px-4 py-6 text-[15px] text-fg-2">No events of this kind yet. New ones appear here as they are decided.</li>
        ) : null}
        {list.map((e) => (
          <EventRow key={e.id} event={e} onOpen={() => setOpenId(e.id)} showCamera={scope === 'all'} fresh={arrivals.has(e.id)} />
        ))}
      </ol>
      <Dialog open={!!open} onClose={() => setOpenId(null)} title={open ? eventHeadline(open) : 'Event'} hideTitle width={980}>
        {open ? <EventDetail event={open} inDialog /> : null}
      </Dialog>
    </section>
  )
}
