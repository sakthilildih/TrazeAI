import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import {
  Check,
  Eye,
  EyeOff,
  FileText,
  Gavel,
  Hand,
  MessageSquare,
  MonitorDot,
  Plus,
  Send,
  Undo2,
  X,
  type LucideIcon,
} from 'lucide-react'
import type { AuditAction, AuditEntry, TrazeEvent } from '../../api/types'
import { REVIEWABLE_TYPES } from '../../api/types'
import { reblur, revealEvidence, reviewEvent, useEventsState } from '../../store/events'
import { cameraName, useCameras } from '../../store/cameras'
import { useNow } from '../../lib/hooks'
import {
  EVENT_LABEL,
  SEAT_LABEL,
  SEVERITY_LABEL,
  VEHICLE_LABEL,
  DOC_LABEL,
  REJECT_REASONS,
  fmtDateTime,
  fmtTime,
} from '../../lib/format'
import { eventHeadline, eventStatus } from '../../lib/eventText'
import { CLOSE_CAMERA, isRoadTest } from '../../lib/clips'
import { cx } from '../../lib/cx'
import { Button, ExperimentalBadge, Kbd, PlateText, ProvenanceBadge, StatusPill } from '../ui/primitives'
import { Dialog } from '../ui/Dialog'
import { EventIcon } from '../ui/EventIcon'
import { EvidenceFrame } from './EvidenceFrame'
import { FineBox } from './FineBox'
import { DocumentStatusList } from './DocumentStatusList'

const REVEAL_REASONS = [
  'Check the evidence before deciding',
  'The plate reading looks wrong',
  'Requested by a supervisor',
]

/* -------------------------------------------------------------- dialogs */

export function RevealDialog({
  open,
  onClose,
  onConfirm,
}: {
  open: boolean
  onClose: () => void
  onConfirm: (reason: string) => void
}) {
  const [reason, setReason] = useState(REVEAL_REASONS[0])
  return (
    <Dialog
      open={open}
      onClose={onClose}
      tone="warning"
      title="Reveal plate and face?"
      description="The unblurred plate and face stay visible for 60 seconds, then blur again. Your name, the time and the reason go into the audit log."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="warning" icon={Eye} onClick={() => onConfirm(reason)}>
            Reveal and log
          </Button>
        </>
      }
    >
      <fieldset>
        <legend className="mb-2 text-[14px] font-semibold text-fg">Reason</legend>
        <div className="space-y-1.5">
          {REVEAL_REASONS.map((r) => (
            <label key={r} className="flex cursor-pointer items-center gap-3 rounded-md border border-line px-3 py-2.5 text-[14.5px] has-[:checked]:border-warning/60 has-[:checked]:bg-warning/8">
              <input type="radio" name="reveal-reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="accent-asphalt" />
              {r}
            </label>
          ))}
        </div>
      </fieldset>
    </Dialog>
  )
}

export function RejectDialog({
  open,
  onClose,
  onConfirm,
}: {
  open: boolean
  onClose: () => void
  onConfirm: (reason: string) => void
}) {
  const [reason, setReason] = useState(REJECT_REASONS[0])
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Reject this event?"
      description="Rejected events are kept with the reason, so false alarms can be counted when accuracy is reported."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" icon={X} onClick={() => onConfirm(reason)}>
            Reject
          </Button>
        </>
      }
    >
      <fieldset>
        <legend className="mb-2 text-[14px] font-semibold text-fg">Reason</legend>
        <div className="space-y-1.5">
          {REJECT_REASONS.map((r) => (
            <label key={r} className="flex cursor-pointer items-center gap-3 rounded-md border border-line px-3 py-2.5 text-[14.5px] has-[:checked]:border-info/60 has-[:checked]:bg-info/8">
              <input type="radio" name="reject-reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="accent-asphalt" />
              {r}
            </label>
          ))}
        </div>
      </fieldset>
    </Dialog>
  )
}

/* ------------------------------------------------------------- pieces */

const AUDIT_ICON: Record<AuditAction, LucideIcon> = {
  created: Plus,
  revealed: Eye,
  reblurred: EyeOff,
  approved: Check,
  rejected: X,
  acknowledged: Hand,
  dispatched: Send,
  report_generated: FileText,
  board_displayed: MonitorDot,
  board_retracted: Undo2,
  sms_warning: MessageSquare,
  echallan: Gavel,
}
const AUDIT_TEXT: Record<AuditAction, string> = {
  created: 'Created',
  revealed: 'Plate and face revealed',
  reblurred: 'Blurred again',
  approved: 'Approved',
  rejected: 'Rejected',
  acknowledged: 'Alert acknowledged',
  dispatched: 'Dispatch sent',
  report_generated: 'Report generated',
  board_displayed: 'Shown on the LED board',
  board_retracted: 'Board display retracted',
  sms_warning: 'SMS warning (simulated)',
  echallan: 'Fine sent (simulated)',
}

export function AuditTrail({ entries }: { entries: AuditEntry[] }) {
  const sorted = [...entries].sort((a, b) => a.at.localeCompare(b.at))
  return (
    <ol className="relative space-y-3 before:absolute before:top-2 before:bottom-2 before:left-[13px] before:w-px before:bg-line">
      {sorted.map((a) => {
        const Icon = AUDIT_ICON[a.action]
        const tone =
          a.action === 'revealed' || a.action === 'board_retracted'
            ? 'text-warning'
            : a.action === 'approved'
              ? 'text-safe'
              : a.action === 'sms_warning' || a.action === 'echallan'
                ? 'text-sim'
                : 'text-fg-2'
        return (
          <li key={a.id} className="relative flex gap-3">
            <span className={cx('z-10 flex size-[27px] shrink-0 items-center justify-center rounded-full border border-line-strong bg-ink-2', tone)}>
              <Icon aria-hidden className="size-3.5" strokeWidth={2.4} />
            </span>
            <div className="min-w-0 pt-0.5 text-[13.5px] leading-snug">
              <p>
                <span className="font-semibold text-fg">{AUDIT_TEXT[a.action]}</span>{' '}
                <span className="text-fg-2">
                  by {a.actor}
                  {a.role !== 'system' ? ` (${a.role})` : ''}
                </span>
              </p>
              <p className="tabular text-[12.5px] text-fg-3">{fmtDateTime(a.at)}</p>
              {a.note ? <p className="mt-0.5 text-fg-2">{a.note}</p> : null}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(120px,auto)_1fr] gap-x-4 gap-y-2 text-[14px]">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-fg-2">{k}</dt>
          <dd className="min-w-0 text-fg">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

function detailRows(e: TrazeEvent, camName: string): [string, ReactNode][] {
  const rows: [string, ReactNode][] = [
    ['Event', EVENT_LABEL[e.type]],
    ['Camera', camName],
    ['Time', <span className="tabular">{fmtDateTime(e.ts)}</span>],
  ]
  if (e.vehicle) rows.push(['Vehicle', `${VEHICLE_LABEL[e.vehicle.cls]}${e.track_id != null ? `, track ${e.track_id}` : ''}`])
  switch (e.type) {
    case 'no_helmet':
      rows.push(['Seat', SEAT_LABEL[e.details.seat]], ['Riders on vehicle', String(e.details.riders_on_vehicle)])
      break
    case 'triple_riding':
      rows.push(['Riders counted', String(e.details.riders)], ['Held for', `at least ${e.details.min_frames} frames`])
      break
    case 'overspeed':
      rows.push(
        ['Measured speed', <span className="tabular">{e.details.speed_kmh} km/h (median of the track)</span>],
        ['Speed limit', `${e.details.limit_kmh} km/h`],
        ['LED board', e.details.led_message],
      )
      break
    case 'wrong_side':
      rows.push(
        ['Learned from', `${e.details.learned_from ?? 0} other vehicles`],
        ['Distance against traffic', `${e.details.distance_m.toFixed(1)} m`],
        ['Heading error', `${e.details.heading_error_deg}°`],
      )
      break
    case 'phone_use':
      rows.push(
        ['Phone near head or hand', e.details.cues.phone_near_head_or_hand ? 'Yes' : 'No'],
        ['Hand at ear', e.details.cues.pose_hand_at_ear ? 'Yes' : 'No'],
        ['Head tilted', e.details.cues.pose_head_tilt ? 'Yes' : 'No'],
      )
      break
    case 'near_miss':
      rows.push(
        ['PET', <span className="tabular">{e.details.pet_s.toFixed(2)} s</span>],
        ['Minimum TTC', <span className="tabular">{e.details.min_ttc_s.toFixed(2)} s</span>],
        ['Severity', SEVERITY_LABEL[e.details.severity]],
        ['Vehicle speed', `${e.details.speed_kmh} km/h`],
      )
      break
    case 'fail_to_yield':
      rows.push(
        ['Pedestrian', e.details.pedestrian_state === 'crossing' ? 'On the crossing' : 'Waiting at the kerb'],
        ['Vehicle speed', `${e.details.speed_kmh} km/h`],
        ['Slowed down', e.details.slowed ? 'Yes' : 'No'],
      )
      break
    case 'document_expired':
      rows.push(['Expired', e.details.expired.map((k) => DOC_LABEL[k]).join(', ') || 'None'])
      break
    case 'crash':
      rows.push(['Crash score', e.details.score.toFixed(2)], ['Persons down', String(e.details.persons_down)])
      break
  }
  if (e.votes) rows.push(['Pictures that agree', `${e.votes.agreeing} of ${e.votes.frames}`])
  // for the real videos this number is measured: how often such alerts were right in my own test
  const measured = !!e.evidence.credit && (e.type === 'no_helmet' || e.type === 'triple_riding')
  rows.push(
    measured
      ? ['Such alerts are right', <span className="tabular">{Math.round(e.confidence * 100)} times in 100</span>]
      : ['Confidence', <span className="tabular">{e.confidence.toFixed(2)}</span>],
  )
  return rows
}

/* -------------------------------------------------------------- detail */

export function EventDetail({
  event,
  onDecided,
  showShortcuts,
  inDialog,
}: {
  event: TrazeEvent
  onDecided?: () => void
  showShortcuts?: boolean
  /** Leaves room for the dialog's close button. */
  inDialog?: boolean
}) {
  const { revealed } = useEventsState()
  const cameras = useCameras()
  const now = useNow()
  const [revealOpen, setRevealOpen] = useState(false)
  const [rejectOpen, setRejectOpen] = useState(false)
  const reveal = revealed[event.id]
  const isRevealed = !!reveal && reveal.until > now
  const secondsLeft = reveal ? Math.max(0, Math.ceil((reveal.until - now) / 1000)) : 0
  const status = eventStatus(event)
  const camName = cameraName(event.camera_id, cameras)
  const publicSample = !!cameras?.find((c) => c.id === event.camera_id)?.stream.public_sample
  const reviewable = REVIEWABLE_TYPES.includes(event.type)
  const pending = event.review.status === 'pending'

  // Reviewer shortcuts: V reveal, A approve, R reject (ignored while typing or in a dialog)
  useEffect(() => {
    if (!showShortcuts) return
    const onKey = (ev: KeyboardEvent) => {
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return
      const t = ev.target as HTMLElement | null
      if (t && (t.closest('input, textarea, select, [contenteditable="true"]') || document.querySelector('dialog[open]'))) return
      const k = ev.key.toLowerCase()
      if (k === 'v' && !isRevealed && !publicSample) {
        ev.preventDefault()
        setRevealOpen(true)
      } else if (k === 'r' && reviewable && pending) {
        ev.preventDefault()
        setRejectOpen(true)
      } else if (k === 'a' && reviewable && pending) {
        ev.preventDefault()
        void reviewEvent(event.id, 'approve')
        onDecided?.()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showShortcuts, isRevealed, publicSample, reviewable, pending, event.id, onDecided])

  return (
    <article aria-labelledby={`ev-${event.id}`} className="@container space-y-5">
      <header className={cx('flex items-start gap-3.5 @max-lg:flex-wrap', inDialog && 'pr-12')}>
        <EventIcon type={event.type} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 id={`ev-${event.id}`} className="font-display text-[24px] leading-tight font-[650]">
            {eventHeadline(event)}
          </h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-fg-2">
            <span>{camName}</span>
            <span className="tabular">{fmtTime(event.ts)}</span>
            {event.vehicle?.plate ? <PlateText>{isRevealed && reveal.plate ? reveal.plate : event.vehicle.plate.masked}</PlateText> : null}
            {event.type === 'phone_use' ? <ExperimentalBadge /> : null}
            {event.type === 'document_expired' ? <ProvenanceBadge kind="simulated" size="sm" /> : null}
          </p>
        </div>
        <div className="shrink-0 @max-lg:basis-full">
          <StatusPill tone={status.tone}>{status.label}</StatusPill>
        </div>
      </header>

      <EvidenceFrame event={event} cameraName={camName}>
        <div className="absolute right-2 bottom-2">
          {isRevealed ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-asphalt px-2.5 py-1 text-[12.5px] font-bold text-white">
              <Eye aria-hidden className="size-3.5" />
              Revealed, blurs in <span className="tabular">{secondsLeft} s</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 text-[12.5px] font-semibold text-white">
              <EyeOff aria-hidden className="size-3.5" />
              {event.camera_id === CLOSE_CAMERA ? 'Faces blurred' : isRoadTest(event.camera_id) ? 'Shown as filmed' : 'Plate and faces blurred'}
            </span>
          )}
        </div>
      </EvidenceFrame>

      <div className="flex flex-wrap items-center gap-2">
        {publicSample ? (
          <span className="inline-flex items-center gap-2 text-[13.5px] text-fg-2">
            <EyeOff aria-hidden className="size-4" />
            {event.camera_id === CLOSE_CAMERA ? 'Faces are blurred. The number plate is the real one, as the camera saw it.' : isRoadTest(event.camera_id) ? 'My own road test, shown as filmed. Nothing is hidden, so there is nothing to reveal.' : 'Faces and plates are blurred in the video itself. Nothing to reveal.'}
          </span>
        ) : event.vehicle?.plate || reviewable ? (
          isRevealed ? (
            <Button variant="secondary" icon={EyeOff} onClick={() => void reblur(event.id)}>
              Blur now
            </Button>
          ) : (
            <Button variant="secondary" icon={Eye} onClick={() => setRevealOpen(true)}>
              Reveal plate and face{showShortcuts ? <Kbd>V</Kbd> : null}
            </Button>
          )
        ) : null}
        {event.type === 'crash' ? (
          <Link to={`/app/crash?id=${event.id}`} className="link text-[14.5px]">
            Open in Crash alerts
          </Link>
        ) : null}
        <div className="ml-auto flex items-center gap-2">
          {reviewable && pending ? (
            <>
              <Button variant="secondary" icon={X} onClick={() => setRejectOpen(true)}>
                Reject{showShortcuts ? <Kbd>R</Kbd> : null}
              </Button>
              <Button
                variant="safe"
                icon={Check}
                onClick={() => {
                  void reviewEvent(event.id, 'approve')
                  onDecided?.()
                }}
              >
                Approve{showShortcuts ? <Kbd>A</Kbd> : null}
              </Button>
            </>
          ) : reviewable ? (
            <span className="text-[13.5px] text-fg-2">
              {event.review.status === 'approved' ? 'Approved' : 'Rejected'} by {event.review.by}
              {event.review.at ? ` at ${fmtTime(event.review.at)}` : ''}
              {event.review.reason ? `: ${event.review.reason}` : ''}
            </span>
          ) : (
            <span className="text-[13.5px] text-fg-2">
              {event.type === 'overspeed'
                ? 'Speed is feedback on the LED board, not a fine.'
                : event.type === 'near_miss' || event.type === 'fail_to_yield'
                  ? 'Pedestrian-safety data for engineers, not fines.'
                  : null}
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-5 @2xl:grid-cols-2">
        <section aria-label="Details" className="rounded-[10px] border border-line bg-ink-1 p-4">
          <h3 className="panel-title mb-3">Details</h3>
          <Facts rows={detailRows(event, camName)} />
        </section>
        <div className="space-y-5">
          <FineBox event={event} />
          {event.documents ? (
            <section aria-label="Vehicle documents" className="hatch-sim rounded-[10px] border border-sim/40 p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="panel-title">Vehicle documents</h3>
                <ProvenanceBadge kind="simulated" size="sm" />
              </div>
              <div className="rounded-md bg-ink-1/92 p-3">
                <DocumentStatusList check={event.documents} dense />
              </div>
              <p className="mt-2 text-[12.5px] text-fg-2">From a simulated Vahan service with fake records. Not a finding.</p>
            </section>
          ) : publicSample && event.vehicle ? (
            <section aria-label="Vehicle documents" className="rounded-[10px] border border-line bg-ink-1 p-4">
              <h3 className="panel-title mb-2">Vehicle documents</h3>
              <p className="text-[14px] text-fg-2">{event.camera_id === CLOSE_CAMERA ? 'Not asked. Only the government\'s Vahan service knows the papers of a real number.' : isRoadTest(event.camera_id) ? 'Not looked up. This is a stranger on the road, filmed only to test the models.' : 'Not checked. The plate is too small to read in this video, and TRAZEAI does not guess a plate.'}</p>
            </section>
          ) : null}
          <section aria-label="Audit trail" className="rounded-[10px] border border-line bg-ink-1 p-4">
            <h3 className="panel-title mb-3">Audit trail</h3>
            <AuditTrail entries={event.audit} />
          </section>
        </div>
      </div>

      <RevealDialog
        open={revealOpen}
        onClose={() => setRevealOpen(false)}
        onConfirm={(reason) => {
          setRevealOpen(false)
          void revealEvidence(event.id, reason)
        }}
      />
      <RejectDialog
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        onConfirm={(reason) => {
          setRejectOpen(false)
          void reviewEvent(event.id, 'reject', reason)
          onDecided?.()
        }}
      />
    </article>
  )
}
