/**
 * Builders for demo events and the SIMULATED Vahan document service (PRD F8: VahanAdapter).
 * Nothing produced here is a real record or a measured result.
 */
import type {
  AuditEntry,
  ClipEvent,
  ClipPlate,
  CrashEvent,
  CrashSignal,
  CrashSignalKind,
  DocStatus,
  DocumentCheck,
  DocumentKind,
  EventType,
  Plate,
  ReviewStatus,
  TrazeEvent,
  VehicleClass,
} from '../types'
import { REVIEWABLE_TYPES } from '../types'
import type { Camera } from '../types'
import { CLOSE_CAMERA } from '../../lib/clips'
import { createRng, hashString, type Rng } from '../../lib/rng'
import { toIsoIst } from '../../lib/format'
import { DEMO_VEHICLES, ENGINE_ACTOR } from './data'
import { roadPoint } from './roads'

export interface DemoPlate {
  district: string
  text: string
  masked: string
}

let seq = 0
export function newId(prefix: string): string {
  seq += 1
  return `${prefix}_${Date.now().toString(36)}${seq.toString(36).padStart(3, '0')}`
}

export const DISTRICTS = ['01', '02', '04', '05', '06', '07', '09', '10', '11', '12', '13', '14', '22']

export function makePlate(rng: Rng, district?: string): DemoPlate {
  const d = district ?? rng.pick(DISTRICTS)
  const n = String(rng.int(1, 9999)).padStart(4, '0')
  return { district: d, masked: `TN ${d} •• ••••`, text: `TN ${d} DM ${n}` }
}

function plateRef(rng: Rng, p: DemoPlate): Plate {
  return {
    masked: p.masked,
    read_confidence: Math.round(rng.range(0.81, 0.97) * 100) / 100,
    frames_voted: rng.int(6, 15),
  }
}

/* ---------------------------------------------------- simulated Vahan */

const DAY = 86400000

function isoDate(ms: number) {
  return toIsoIst(ms).slice(0, 10)
}

/**
 * SIMULATED Vahan lookup: deterministic fake validity dates derived from the plate text.
 * The distribution is arbitrary demo data and must never be quoted as a finding.
 */
export function simulatedVahan(plateText: string, cls: VehicleClass, now: number = Date.now()): DocumentCheck {
  const rng = createRng(hashString(plateText))
  const docs: DocumentKind[] = ['insurance', 'registration_fitness', 'puc']
  const expiredP: Record<DocumentKind, number> = { insurance: 0.24, registration_fitness: 0.07, puc: 0.18 }
  const documents = docs.map((kind) => {
    if (rng.chance(0.03)) return { kind, valid_until: null, status: 'unknown' as DocStatus }
    const expired = rng.chance(expiredP[kind])
    const offset = expired ? -rng.range(3, 420) : rng.range(2, 540)
    const until = now + offset * DAY
    const status: DocStatus = expired ? 'expired' : offset < 30 ? 'expiring' : 'valid'
    return { kind, valid_until: isoDate(until), status }
  })
  return {
    source: 'simulated_vahan',
    simulated: true,
    checked_at: toIsoIst(now),
    plate_masked: maskPlate(plateText),
    vehicle_cls: cls,
    documents,
  }
}

/** One of the prepared examples: at most one paper has run out, so that each case can be shown. */
export function exampleVehicle(plateText: string, now: number): DocumentCheck | null {
  const v = DEMO_VEHICLES[plateText]
  if (!v) return null
  const left: Record<DocumentKind, number> = { insurance: 143, registration_fitness: 1210, puc: 96 }
  const documents = (Object.keys(left) as DocumentKind[]).map((kind) => {
    const gone = kind === v.expired
    return { kind, valid_until: isoDate(now + (gone ? v.days : left[kind]) * DAY), status: (gone ? 'expired' : 'valid') as DocStatus }
  })
  return { ...simulatedVahan(plateText, v.cls, now), documents }
}

/** The papers of a vehicle in one of our own test videos, from the made-up register of the engine. */
export function checkFromPapers(p: ClipPlate, now: number): DocumentCheck {
  const documents = (['insurance', 'registration_fitness', 'puc'] as DocumentKind[]).map((kind) => {
    const until = p.papers[kind]
    const left = (Date.parse(until) - now) / DAY
    return { kind, valid_until: until, status: (left < 0 ? 'expired' : left < 30 ? 'expiring' : 'valid') as DocStatus }
  })
  return { source: 'simulated_vahan', simulated: true, checked_at: toIsoIst(now), plate_masked: maskPlate(p.text), vehicle_cls: p.cls, documents }
}

/** "TN 74 AB 3597" -> "TN 74 •• ••••" */
export const maskPlate = (text: string) => text.replace(/^([A-Z]{2} \d\d) .*/, '$1 •• ••••')

/* ------------------------------------------------------------ events */

function evidence(id: string, hasPlate: boolean) {
  return {
    snapshot_url: `mock://evidence/${id}/snapshot.jpg`,
    clip_url: `mock://evidence/${id}/clip.mp4`,
    plate_crop_url: hasPlate ? `mock://evidence/${id}/plate.jpg` : null,
    blurred: true as const,
  }
}

export function createdAudit(eventId: string, at: string): AuditEntry {
  return { id: newId('aud'), at, actor: ENGINE_ACTOR, role: 'system', action: 'created', event_id: eventId }
}

interface Common {
  id: string
  camera_id: string
  ts: string
  confidence: number
  track_id: number | null
  vehicleCls: VehicleClass | null
  plate: DemoPlate | null
  votes: { frames: number; agreeing: number } | null
  status: ReviewStatus
  rng: Rng
}

function base(c: Common) {
  const plate = c.plate ? plateRef(c.rng, c.plate) : null
  return {
    id: c.id,
    camera_id: c.camera_id,
    ts: c.ts,
    confidence: Math.round(c.confidence * 100) / 100,
    track_id: c.track_id,
    vehicle: c.vehicleCls ? { cls: c.vehicleCls, plate } : null,
    evidence: evidence(c.id, Boolean(c.plate)),
    review: { status: c.status } as TrazeEvent['review'],
    votes: c.votes,
    documents: c.plate && c.vehicleCls ? simulatedVahan(c.plate.text, c.vehicleCls) : null,
    audit: [createdAudit(c.id, c.ts)],
  }
}

export function defaultStatus(type: EventType): ReviewStatus {
  return REVIEWABLE_TYPES.includes(type) ? 'pending' : 'not_required'
}

const SIGNAL_ORDER: CrashSignalKind[] = [
  'sudden_stop',
  'fallen_two_wheeler',
  'person_down',
  'stillness',
  'video_classifier',
  'traffic_diverting',
  'crowd_forming',
  'track_collision',
]

/** In a demo crash the first vehicle has no valid insurance and the others do, so that both cases can be seen. */
function demoInsurance(check: DocumentCheck, insured: boolean, now: number): DocumentCheck {
  const until = isoDate(now + (insured ? 143 : -88) * DAY)
  return { ...check, documents: check.documents.map((d) => (d.kind === 'insurance' ? { ...d, valid_until: until, status: insured ? 'valid' : 'expired' } : d)) }
}

export function crashEvent(opts: {
  id?: string
  camera: Camera
  onsetMs: number
  alertMs: number
  score: number
  signals?: CrashSignal[]
  vehicles: { track_id: number; cls: VehicleClass; plate: DemoPlate | null }[]
  status?: CrashEvent['details']['alert']['status']
  rng: Rng
}): CrashEvent {
  const id = opts.id ?? newId('evt')
  const ts = toIsoIst(opts.alertMs)
  const signals =
    opts.signals ??
    SIGNAL_ORDER.map((kind, i) => {
      const fired = i < 5 || (i < 7 && opts.rng.chance(0.6))
      return { kind, fired, value: Math.round(opts.rng.range(fired ? 0.68 : 0.08, fired ? 0.96 : 0.42) * 100) / 100 }
    })
  const first = opts.vehicles[0]
  return {
    ...base({
      id,
      camera_id: opts.camera.id,
      ts,
      confidence: opts.score,
      track_id: first?.track_id ?? null,
      vehicleCls: first?.cls ?? null,
      plate: first?.plate ?? null,
      votes: null,
      status: 'not_required',
      rng: opts.rng,
    }),
    type: 'crash',
    details: {
      score: Math.round(opts.score * 100) / 100,
      signals,
      detected_at: toIsoIst(opts.onsetMs, true),
      alerted_at: toIsoIst(opts.alertMs, true),
      location: roadPoint(opts.camera.id) ?? { lat: opts.camera.lat, lon: opts.camera.lon },
      persons_down: 1,
      vehicles: opts.vehicles.map((v, i) => ({
        track_id: v.track_id,
        cls: v.cls,
        plate: v.plate ? plateRef(opts.rng, v.plate) : null,
        documents: v.plate ? demoInsurance(simulatedVahan(v.plate.text, v.cls), i > 0, opts.alertMs) : null,
      })),
      alert: { status: opts.status ?? 'new' },
      dispatch: [],
    },
  }
}

/** A violation the engine found in a real clip. `folder` is where its pictures are. */
export function eventFromClip(e: ClipEvent, cameraId: string, folder: string, credit: string | undefined, nowMs: number): TrazeEvent {
  const ts = toIsoIst(nowMs)
  return {
    id: e.id,
    camera_id: cameraId,
    ts,
    confidence: e.confidence,
    track_id: e.track_id,
    // the plates in these clips are too small to read, so there is no plate and no document check
    vehicle: { cls: e.cls, plate: null },
    evidence: {
      snapshot_url: folder + e.picture,
      close_up_url: folder + e.close_up,
      board_url: folder + e.board,
      subject_box: e.box,
      credit,
      clip_url: null,
      plate_crop_url: null,
      blurred: true,
    },
    review: { status: defaultStatus(e.type) },
    votes: e.votes,
    documents: null,
    audit: [createdAudit(e.id, ts)],
    type: e.type,
    details: e.details,
  } as TrazeEvent
}

/** A plate was read and its insurance, FC or registration has run out: a case for an officer. */
export function documentEvent(o: {
  id: string
  cameraId: string
  check: DocumentCheck
  expired: DocumentKind[]
  trackId: number
  confidence: number
  votes: { frames: number; agreeing: number }
  evidence?: TrazeEvent['evidence']
  nowMs: number
}): TrazeEvent {
  const ts = toIsoIst(o.nowMs)
  return {
    id: o.id,
    camera_id: o.cameraId,
    ts,
    confidence: Math.round(o.confidence * 100) / 100,
    track_id: o.trackId,
    vehicle: {
      cls: o.check.vehicle_cls,
      plate: { masked: o.check.plate_masked, read_confidence: Math.round(o.confidence * 100) / 100, frames_voted: o.votes.agreeing },
    },
    evidence: o.evidence ?? evidence(o.id, true),
    review: { status: 'pending' },
    votes: o.votes,
    documents: o.check,
    audit: [createdAudit(o.id, ts)],
    type: 'document_expired',
    details: { simulated: true, expired: o.expired },
  }
}

export interface Sample {
  name: string
  kind: string
  plate: string | null
  found: { type: 'no_helmet' | 'triple_riding' | 'phone_use'; sure: number; count: number }[]
  heads: number
  box: [number, number, number, number] | null
}

/** One violation in a picture of the close camera. The models found it when training/samples.py made the picture. */
export function eventFromSample(s: Sample, v: Sample['found'][number], folder: string, credit: string, nowMs: number): TrazeEvent {
  const id = `evt_${s.name}-${v.type}`
  const ts = toIsoIst(nowMs)
  return {
    id,
    camera_id: CLOSE_CAMERA,
    ts,
    confidence: v.sure,
    track_id: null,
    vehicle: { cls: 'two_wheeler', plate: s.plate ? { masked: maskPlate(s.plate), text: s.plate, read_confidence: 0.95, frames_voted: 1 } : null },
    evidence: {
      snapshot_url: `${folder}${s.name}-wide.webp`,
      close_up_url: `${folder}${s.name}.jpg`,
      board_url: null,
      subject_box: s.box ?? undefined,
      credit,
      clip_url: null,
      plate_crop_url: s.plate ? `${folder}${s.name}-plate.webp` : null,
      blurred: true,
    },
    review: { status: 'pending' },
    votes: null,
    documents: s.plate ? simulatedVahan(s.plate, 'two_wheeler', nowMs) : null,
    audit: [createdAudit(id, ts)],
    type: v.type,
    details:
      v.type === 'no_helmet'
        ? { seat: 'rider', helmet_state: 'no_helmet', riders_on_vehicle: s.heads }
        : v.type === 'triple_riding'
          ? { riders: Math.max(3, s.heads), min_frames: 1 }
          : { experimental: true, cues: { phone_near_head_or_hand: true, pose_hand_at_ear: false, pose_head_tilt: false } },
  } as TrazeEvent
}
