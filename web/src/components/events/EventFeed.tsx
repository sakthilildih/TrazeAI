import { useMemo, useState } from 'react'
import type { EventType, TrazeEvent } from '../../api/types'
import { useEventsState } from '../../store/events'
import { cameraName, useCameras } from '../../store/cameras'
import { useNow } from '../../lib/hooks'
import { relTime } from '../../lib/format'
import { eventHeadline, eventStatus } from '../../lib/eventText'
import { cx } from '../../lib/cx'
import { PlateText, Segmented, StatusPill } from '../ui/primitives'
import { EventIcon } from '../ui/EventIcon'
import { Dialog } from '../ui/Dialog'
import { EventDetail } from './EventDetail'

type Group = 'all' | 'riders' | 'pedestrians' | 'crash'
const GROUPS: Record<Group, EventType[] | null> = {
  all: null,
  riders: ['no_helmet', 'triple_riding', 'overspeed', 'wrong_side', 'phone_use', 'document_expired'],
  pedestrians: ['near_miss', 'fail_to_yield'],
  crash: ['crash'],
}

export function EventRow({ event, onOpen, showCamera, fresh }: { event: TrazeEvent; onOpen: () => void; showCamera: boolean; fresh: boolean }) {
  const now = useNow()
  const cameras = useCameras()
  const status = eventStatus(event)
  return (
    <li className={cx('border-b border-line last:border-0', fresh && 'animate-flash')}>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-ink-2 focus-visible:bg-ink-2"
      >
        <EventIcon type={event.type} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[14.5px] font-semibold text-fg">{eventHeadline(event)}</span>
            <span className="tabular shrink-0 text-[12.5px] text-fg-3">{relTime(event.ts, now)}</span>
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-fg-2">
            {showCamera ? <span>{cameraName(event.camera_id, cameras)}</span> : null}
            {event.vehicle?.plate ? <PlateText className="!px-1 !py-0 text-[11.5px]">{event.vehicle.plate.masked}</PlateText> : null}
          </span>
          <span className="mt-1.5 flex items-center gap-2">
            <StatusPill tone={status.tone} className="!py-0 text-[11.5px]">
              {status.label}
            </StatusPill>
            <span className="tabular text-[12px] text-fg-3">confidence {event.confidence.toFixed(2)}</span>
          </span>
        </span>
      </button>
    </li>
  )
}

export function EventFeed({ cameraId, className }: { cameraId: string; className?: string }) {
  const state = useEventsState()
  const cameras = useCameras()
  const [group, setGroup] = useState<Group>('all')
  const [scope, setScope] = useState<'all' | 'this'>('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const arrivals = useMemo(() => new Set(state.arrivals), [state.arrivals])

  const list = useMemo(() => {
    const types = GROUPS[group]
    return state.events
      .filter((e) => (types ? types.includes(e.type) : true) && (scope === 'all' || e.camera_id === cameraId))
      .slice(0, 60)
  }, [state.events, group, scope, cameraId])

  const open = openId ? state.events.find((e) => e.id === openId) : null

  return (
    <section aria-labelledby="feed-title" className={cx('panel flex min-h-0 flex-col', className)}>
      <div className="space-y-3 border-b border-line px-4 pt-3.5 pb-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="feed-title" className="panel-title">
            Event feed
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
          className="w-full [&>button]:flex-1 [&>button]:justify-center"
          options={[
            { value: 'all', label: 'All' },
            { value: 'riders', label: 'Riders' },
            { value: 'pedestrians', label: 'Pedestrians' },
            { value: 'crash', label: 'Crashes' },
          ]}
        />
      </div>
      <ol aria-live="polite" aria-relevant="additions" className="min-h-0 flex-1 overflow-y-auto">
        {state.status === 'loading' && list.length === 0 ? (
          <li className="px-4 py-6 text-[14px] text-fg-2">Loading events…</li>
        ) : null}
        {state.status !== 'loading' && list.length === 0 ? (
          <li className="px-4 py-6 text-[14px] text-fg-2">No events of this kind yet. New ones appear here as they are decided.</li>
        ) : null}
        {list.map((e) => (
          <EventRow key={e.id} event={e} onOpen={() => setOpenId(e.id)} showCamera={scope === 'all'} fresh={arrivals.has(e.id)} />
        ))}
      </ol>
      <Dialog open={!!open} onClose={() => setOpenId(null)} title={open ? eventHeadline(open) : 'Event'} hideTitle width={940}>
        {open ? <EventDetail event={open} /> : null}
      </Dialog>
    </section>
  )
}
