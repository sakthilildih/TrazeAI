import { useEffect, useMemo, useState } from 'react'
import { Inbox } from 'lucide-react'
import { REVIEWABLE_TYPES, type EventType, type ReviewStatus, type TrazeEvent } from '../api/types'
import { useEventsState } from '../store/events'
import { cameraName, useCameras } from '../store/cameras'
import { useNow } from '../lib/hooks'
import { EVENT_LABEL, relTime } from '../lib/format'
import { eventHeadline, eventStatus } from '../lib/eventText'
import { cx } from '../lib/cx'
import { EventDetail } from '../components/events/EventDetail'
import { EventIcon } from '../components/ui/EventIcon'
import { Kbd, PlateText, Segmented, SelectField, StatusPill } from '../components/ui/primitives'

type StatusFilter = 'pending' | 'approved' | 'rejected' | 'all'

function QueueRow({
  event,
  selected,
  onSelect,
  now,
  camName,
}: {
  event: TrazeEvent
  selected: boolean
  onSelect: () => void
  now: number
  camName: string
}) {
  const status = eventStatus(event)
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected ? 'true' : undefined}
        data-event-id={event.id}
        className={cx(
          'relative flex w-full items-start gap-3 border-b border-line px-4 py-3 text-left transition-colors',
          selected ? 'bg-ink-3' : 'hover:bg-ink-2',
        )}
      >
        {selected ? <span aria-hidden className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r bg-info" /> : null}
        <EventIcon type={event.type} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[14.5px] font-semibold text-fg">{eventHeadline(event)}</span>
            <span className="tabular shrink-0 text-[12.5px] text-fg-3">{relTime(event.ts, now)}</span>
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-fg-2">
            <span>{camName}</span>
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

export default function ViolationsPage() {
  const { events, status: loadStatus } = useEventsState()
  const cameras = useCameras()
  const now = useNow()
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('pending')
  const [typeFilter, setTypeFilter] = useState<'all' | EventType>('all')
  const [cameraFilter, setCameraFilter] = useState<string>('all')
  const [sel, setSel] = useState<{ id: string | null; index: number }>({ id: null, index: 0 })

  const reviewable = useMemo(() => events.filter((e) => REVIEWABLE_TYPES.includes(e.type)), [events])
  const counts = useMemo(() => {
    const c: Record<ReviewStatus | 'all', number> = { pending: 0, approved: 0, rejected: 0, not_required: 0, all: 0 }
    for (const e of reviewable) {
      if (typeFilter !== 'all' && e.type !== typeFilter) continue
      if (cameraFilter !== 'all' && e.camera_id !== cameraFilter) continue
      c[e.review.status]++
      c.all++
    }
    return c
  }, [reviewable, typeFilter, cameraFilter])

  const list = useMemo(
    () =>
      reviewable.filter(
        (e) =>
          (statusFilter === 'all' || e.review.status === statusFilter) &&
          (typeFilter === 'all' || e.type === typeFilter) &&
          (cameraFilter === 'all' || e.camera_id === cameraFilter),
      ),
    [reviewable, statusFilter, typeFilter, cameraFilter],
  )

  // The selection survives list changes: when the selected event leaves the list (decided), the
  // next one in the same position is shown, so a reviewer can work straight down the queue.
  const current = list.find((e) => e.id === sel.id) ?? list[Math.min(sel.index, list.length - 1)] ?? null
  const currentIndex = current ? list.indexOf(current) : -1

  // J / K (or arrow keys) move through the queue
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return
      const t = ev.target as HTMLElement | null
      if (t?.closest('input, textarea, select, [contenteditable="true"], [role="radiogroup"]') || document.querySelector('dialog[open]')) return
      const k = ev.key
      const step = k === 'j' || k === 'J' || k === 'ArrowDown' ? 1 : k === 'k' || k === 'K' || k === 'ArrowUp' ? -1 : 0
      if (!step || list.length === 0) return
      ev.preventDefault()
      const i = Math.max(0, Math.min(list.length - 1, currentIndex + step))
      setSel({ id: list[i].id, index: i })
      document.querySelector(`[data-event-id="${list[i].id}"]`)?.scrollIntoView({ block: 'nearest' })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [list, currentIndex])

  const camOptions = [
    { value: 'all', label: 'All cameras' },
    ...(cameras ?? []).map((c) => ({ value: c.id, label: c.name })),
  ]
  const typeOptions: { value: 'all' | EventType; label: string }[] = [
    { value: 'all', label: 'All violation types' },
    ...REVIEWABLE_TYPES.map((t) => ({ value: t, label: EVENT_LABEL[t] + (t === 'phone_use' ? ' (experimental)' : t === 'document_expired' ? ' (simulated)' : '') })),
  ]

  return (
    <div className="flex h-[calc(100vh-96px)] min-h-[620px] flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Segmented<StatusFilter>
          label="Review status"
          value={statusFilter}
          onChange={(v) => {
            setStatusFilter(v)
            setSel({ id: null, index: 0 })
          }}
          options={[
            { value: 'pending', label: <>Pending <span className="tabular text-fg-3">{counts.pending}</span></> },
            { value: 'approved', label: <>Approved <span className="tabular text-fg-3">{counts.approved}</span></> },
            { value: 'rejected', label: <>Rejected <span className="tabular text-fg-3">{counts.rejected}</span></> },
            { value: 'all', label: 'All' },
          ]}
        />
        <SelectField label="Violation type" hideLabel value={typeFilter} onChange={setTypeFilter} options={typeOptions} />
        <SelectField label="Camera" hideLabel value={cameraFilter} onChange={setCameraFilter} options={camOptions} />
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[360px_minmax(0,1fr)] gap-5 min-[1600px]:grid-cols-[400px_minmax(0,1fr)]">
        <section aria-label="Review queue" className="panel flex min-h-0 flex-col">
          <p className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 text-[13px] text-fg-2">
            <span>
              {list.length} {statusFilter === 'all' ? 'violations' : statusFilter === 'pending' ? 'waiting for review' : statusFilter}, newest first
            </span>
            <span className="flex shrink-0 items-center gap-1 text-fg-3">
              <Kbd>J</Kbd>
              <Kbd>K</Kbd>
              <span className="ml-0.5">to move</span>
            </span>
          </p>
          <ol className="min-h-0 flex-1 overflow-y-auto">
            {loadStatus === 'loading' && list.length === 0 ? <li className="px-4 py-6 text-[14px] text-fg-2">Loading the queue…</li> : null}
            {list.map((e, i) => (
              <QueueRow
                key={e.id}
                event={e}
                selected={e.id === current?.id}
                onSelect={() => setSel({ id: e.id, index: i })}
                now={now}
                camName={cameraName(e.camera_id, cameras)}
              />
            ))}
          </ol>
        </section>

        <section aria-label="Selected violation" className="panel min-h-0 overflow-y-auto p-6">
          {current ? (
            <EventDetail key={current.id} event={current} showShortcuts />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-ink-3 text-fg-2">
                <Inbox aria-hidden className="size-6" />
              </span>
              <p className="font-display text-[22px] font-semibold">
                {loadStatus === 'loading' ? 'Loading the queue…' : statusFilter === 'pending' ? 'The queue is clear' : 'Nothing matches these filters'}
              </p>
              <p className="max-w-[46ch] text-[14.5px] text-fg-2">
                {statusFilter === 'pending'
                  ? 'New violations appear here as soon as the engine decides them. Nothing becomes a fine without a person approving it.'
                  : 'Change the status, type or camera above to see more.'}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
