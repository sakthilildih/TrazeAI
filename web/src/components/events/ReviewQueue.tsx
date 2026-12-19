import { useEffect, useMemo, useRef, useState } from 'react'
import { Inbox } from 'lucide-react'
import { REVIEWABLE_TYPES, type EventType, type ReviewStatus } from '../../api/types'
import { useEventsState } from '../../store/events'
import { useCameras } from '../../store/cameras'
import { isSure } from '../../lib/boardPolicy'
import { EVENT_LABEL } from '../../lib/format'
import { EventDetail } from './EventDetail'
import { EventRow } from './EventFeed'
import { Button, Kbd, Segmented, SelectField } from '../ui/primitives'

type StatusFilter = 'pending' | 'approved' | 'rejected' | 'all'

/** Everything that waits for an officer. */
export function ReviewQueue() {
  const { events, status: loadStatus } = useEventsState()
  const cameras = useCameras()
  const detail = useRef<HTMLElement>(null)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('pending')
  const [typeFilter, setTypeFilter] = useState<'all' | EventType>('all')
  const [cameraFilter, setCameraFilter] = useState<string>('all')
  const [unsure, setUnsure] = useState(false)
  const [sel, setSel] = useState<{ id: string | null; index: number }>({ id: null, index: 0 })

  const reviewable = useMemo(() => events.filter((e) => REVIEWABLE_TYPES.includes(e.type)), [events])
  const counts = useMemo(() => {
    const c: Record<ReviewStatus | 'unsure', number> = { pending: 0, approved: 0, rejected: 0, not_required: 0, unsure: 0 }
    for (const e of reviewable) {
      if (typeFilter !== 'all' && e.type !== typeFilter) continue
      if (cameraFilter !== 'all' && e.camera_id !== cameraFilter) continue
      if (e.review.status === 'pending' && !isSure(e)) c.unsure++
      else c[e.review.status]++
    }
    return c
  }, [reviewable, typeFilter, cameraFilter])

  const list = useMemo(
    () =>
      reviewable.filter(
        (e) =>
          (statusFilter === 'all' || e.review.status === statusFilter) &&
          (unsure || e.review.status !== 'pending' || isSure(e)) &&
          (typeFilter === 'all' || e.type === typeFilter) &&
          (cameraFilter === 'all' || e.camera_id === cameraFilter),
      ),
    [reviewable, statusFilter, typeFilter, cameraFilter, unsure],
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
    <div className="flex flex-col lg:h-[calc(100vh-181px)] lg:min-h-[620px] gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Segmented<StatusFilter>
          label="Review status"
          className="max-sm:w-full max-sm:[&>button]:flex-auto max-sm:[&>button]:justify-center max-sm:[&>button]:px-1.5"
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

      <div className="grid min-h-0 flex-1 gap-5 lg:grid-cols-[360px_minmax(0,1fr)] min-[1600px]:grid-cols-[400px_minmax(0,1fr)]">
        <section aria-label="Review queue" className="panel flex min-h-0 min-w-0 flex-col max-lg:max-h-[46vh]">
          <p className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 text-[13px] text-fg-2">
            <span>
              {list.length} {statusFilter === 'all' ? 'violations' : statusFilter === 'pending' ? 'waiting for review' : statusFilter}, newest first
            </span>
            <span className="flex shrink-0 items-center gap-1 text-fg-3 max-lg:hidden">
              <Kbd>J</Kbd>
              <Kbd>K</Kbd>
              <span className="ml-0.5">to move</span>
            </span>
          </p>
          <ol className="min-h-0 flex-1 overflow-y-auto">
            {loadStatus === 'loading' && list.length === 0 ? <li className="px-4 py-6 text-[14px] text-fg-2">Loading the queue…</li> : null}
            {list.map((e, i) => (
              <EventRow
                key={e.id}
                event={e}
                selected={e.id === current?.id}
                showCamera
                onOpen={() => {
                  setSel({ id: e.id, index: i })
                  // on a small screen the detail is below the list
                  if (window.matchMedia('(max-width: 1023px)').matches) detail.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
                }}
              />
            ))}
          </ol>
          {counts.unsure > 0 && (statusFilter === 'pending' || statusFilter === 'all') ? (
            <div className="border-t border-line p-3">
              <Button
                size="sm"
                className="w-full"
                aria-pressed={unsure}
                onClick={() => {
                  setUnsure(!unsure)
                  setSel({ id: null, index: 0 })
                }}
              >
                {unsure ? 'Hide the unsure alerts' : `Show ${counts.unsure} unsure alerts`}
              </Button>
              <p className="mt-1.5 text-center text-[12.5px] leading-snug text-fg-2">These are often wrong and never go on the board.</p>
            </div>
          ) : null}
        </section>

        <section ref={detail} aria-label="Selected violation" className="panel min-h-0 min-w-0 scroll-mt-24 p-4 sm:p-6 lg:overflow-y-auto">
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
