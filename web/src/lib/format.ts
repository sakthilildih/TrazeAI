import type { DocStatus, DocumentKind, EventType, ReviewStatus, Seat, Severity, VehicleClass, CrashSignalKind, DispatchTarget } from '../api/types'

const IST_OFFSET_MS = 5.5 * 3600 * 1000

/** ISO-8601 in IST with explicit offset, e.g. 2026-12-15T09:41:07+05:30 (withMs: 09:41:07.412+05:30). */
export function toIsoIst(ms: number, withMs = false): string {
  const iso = new Date(ms + IST_OFFSET_MS).toISOString()
  return withMs ? iso.replace(/Z$/, '+05:30') : iso.replace(/\.\d{3}Z$/, '+05:30')
}

const timeFmt = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})
const shortTimeFmt = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})
const dateFmt = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const dayFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' })

export const fmtTime = (iso: string | number) => timeFmt.format(new Date(iso))
export const fmtShortTime = (iso: string | number) => shortTimeFmt.format(new Date(iso))
export const fmtDate = (iso: string | number) => dateFmt.format(new Date(iso))
export const fmtDay = (iso: string | number) => dayFmt.format(new Date(iso))
export const fmtDateTime = (iso: string | number) => `${fmtDate(iso)}, ${fmtTime(iso)}`

/** OSD-style stamp: 15-12-2026 09:41:07 */
export function osdStamp(ms: number): string {
  const d = new Date(ms + IST_OFFSET_MS)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getUTCDate())}-${p(d.getUTCMonth() + 1)}-${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`
}

export function relTime(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 5) return 'just now'
  if (s < 60) return `${s} s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h} h ago`
  return `${Math.floor(h / 24)} d ago`
}

export const nf = new Intl.NumberFormat('en-IN')
export const fmtInt = (n: number) => nf.format(Math.round(n))
export const fmtPct = (n: number, digits = 0) => `${n.toFixed(digits)}%`

export const EVENT_LABEL: Record<EventType, string> = {
  no_helmet: 'No helmet',
  triple_riding: 'Triple riding',
  overspeed: 'Overspeed',
  wrong_side: 'Wrong side',
  phone_use: 'Phone use',
  near_miss: 'Near-miss',
  fail_to_yield: 'Did not give way',
  crash: 'Crash',
  document_expired: 'Document expired',
}

export const EVENT_MODULE: Record<EventType, string> = {
  no_helmet: 'F1',
  triple_riding: 'F2',
  overspeed: 'F3',
  wrong_side: 'F4',
  phone_use: 'F5',
  near_miss: 'F6',
  fail_to_yield: 'F6',
  crash: 'F7',
  document_expired: 'F8',
}

/** Semantic tone of each event type: violation red, warning amber, info blue. */
export const EVENT_TONE: Record<EventType, 'violation' | 'warning' | 'info'> = {
  no_helmet: 'violation',
  triple_riding: 'violation',
  overspeed: 'warning',
  wrong_side: 'violation',
  phone_use: 'violation',
  near_miss: 'warning',
  fail_to_yield: 'warning',
  crash: 'violation',
  document_expired: 'info',
}

export const SEAT_LABEL: Record<Seat, string> = { rider: 'Rider', pillion1: 'Pillion 1', pillion2: 'Pillion 2' }

export const VEHICLE_LABEL: Record<VehicleClass, string> = {
  two_wheeler: 'Two-wheeler',
  three_wheeler: 'Auto-rickshaw',
  car: 'Car',
  bus: 'Bus',
  truck: 'Truck',
  lcv: 'Light goods vehicle',
  bicycle: 'Bicycle',
  other: 'Other vehicle',
}

export const REVIEW_LABEL: Record<ReviewStatus, string> = {
  pending: 'Pending review',
  approved: 'Approved',
  rejected: 'Rejected',
  not_required: 'No review needed',
}

export const SEVERITY_LABEL: Record<Severity, string> = { serious: 'Serious', moderate: 'Moderate', normal: 'Normal' }

export const DOC_LABEL: Record<DocumentKind, string> = {
  insurance: 'Insurance',
  registration_fitness: 'Registration / fitness',
  puc: 'PUC',
}

export const DOC_STATUS_LABEL: Record<DocStatus, string> = {
  valid: 'Valid',
  expiring: 'Expires within 30 days',
  expired: 'Expired',
  unknown: 'No record',
}

export const REJECT_REASONS = [
  'Not a violation on review',
  'Wrong seat or wrong person',
  'Evidence too unclear',
  'Duplicate of another event',
]

export const CRASH_SIGNAL_LABEL: Record<CrashSignalKind, string> = {
  sudden_stop: 'Sudden stop',
  fallen_two_wheeler: 'Two-wheeler on its side',
  person_down: 'Person on the road',
  stillness: 'Vehicle still in a moving lane',
  video_classifier: 'Video crash classifier',
  traffic_diverting: 'Traffic steering around it',
  crowd_forming: 'Crowd forming',
  track_collision: 'Two tracks met',
}

export const DISPATCH_LABEL: Record<DispatchTarget, string> = {
  '108': '108 ambulance',
  '112': '112 emergency',
  police: 'Traffic police',
}
