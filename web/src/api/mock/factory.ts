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
  Seat,
  Severity,
  TrazeEvent,
  VehicleClass,
} from '../types'
import { REVIEWABLE_TYPES } from '../types'
import type { Camera } from '../types'
import type { SimEvent, SimPlate } from '../../sim/simulation'
import { createRng, hashString, type Rng } from '../../lib/rng'
import { toIsoIst } from '../../lib/format'
import { DEMO_VEHICLES, ENGINE_ACTOR } from './data'
import { roadPoint } from './roads'

let seq = 0
export function newId(prefix: string): string {
  seq += 1
  return `${prefix}_${Date.now().toString(36)}${seq.toString(36).padStart(3, '0')}`
}

export const DISTRICTS = ['01', '02', '04', '05', '06', '07', '09', '10', '11', '12', '13', '14', '22']

export function makePlate(rng: Rng, district?: string): SimPlate {
  const d = district ?? rng.pick(DISTRICTS)
  const n = String(rng.int(1, 9999)).padStart(4, '0')
  return { district: d, masked: `TN ${d} •• ••••`, text: `TN ${d} DM ${n}` }
}

function plateRef(rng: Rng, p: SimPlate): Plate {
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
  plate: SimPlate | null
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
  vehicles: { track_id: number; cls: VehicleClass; plate: SimPlate | null }[]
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

/** Converts a simulation event (Live page, Demo Camera 01) into a contract event. */
export function eventFromSim(e: SimEvent, camera: Camera, nowMs: number): { event: TrazeEvent; plateText: string | null } {
  const rng = createRng(hashString(`${e.agentId}-${e.type}-${e.simTime}`))
  const id = newId('evt')
  const ts = toIsoIst(nowMs)
  const common: Common = {
    id,
    camera_id: camera.id,
    ts,
    confidence: e.confidence,
    track_id: e.agentId,
    vehicleCls: e.vehicleCls,
    plate: e.plate,
    votes: e.votes ?? null,
    status: defaultStatus(e.type),
    rng,
  }
  const plateText = e.plate?.text ?? null
  switch (e.type) {
    case 'no_helmet':
      return {
        plateText,
        event: {
          ...base(common),
          type: 'no_helmet',
          details: { seat: e.seat ?? 'rider', helmet_state: 'no_helmet', riders_on_vehicle: e.ridersOnVehicle ?? 1 },
        },
      }
    case 'triple_riding':
      return {
        plateText,
        event: { ...base(common), type: 'triple_riding', details: { riders: e.ridersOnVehicle ?? 3, min_frames: 10 } },
      }
    case 'overspeed': {
      const kmh = e.speedKmh ?? 50
      return {
        plateText,
        event: {
          ...base(common),
          type: 'overspeed',
          details: { speed_kmh: kmh, limit_kmh: e.limitKmh ?? camera.speed_limit_kmh, led_message: `YOUR SPEED ${kmh} — SLOW DOWN` },
        },
      }
    }
    case 'wrong_side':
      return {
        plateText,
        event: {
          ...base(common),
          type: 'wrong_side',
          details: { distance_m: e.distanceM ?? 15, zone_id: 'zone-dir-left', heading_error_deg: e.headingErrorDeg ?? 178 },
        },
      }
    case 'phone_use':
      return {
        plateText,
        event: {
          ...base(common),
          type: 'phone_use',
          details: {
            experimental: true,
            cues: { phone_near_head_or_hand: true, pose_hand_at_ear: true, pose_head_tilt: rng.chance(0.5) },
          },
        },
      }
    case 'near_miss':
      return {
        plateText,
        event: {
          ...base(common),
          type: 'near_miss',
          details: {
            pet_s: e.petS ?? 1.2,
            min_ttc_s: e.ttcS ?? 1.0,
            severity: e.severity ?? 'moderate',
            vehicle_cls: e.vehicleCls ?? 'car',
            crossing_zone_id: 'zone-crossing-1',
            speed_kmh: e.speedKmh ?? 25,
          },
        },
      }
    case 'fail_to_yield':
      return {
        plateText,
        event: {
          ...base(common),
          type: 'fail_to_yield',
          details: {
            crossing_zone_id: 'zone-crossing-1',
            pedestrian_state: e.pedestrianState ?? 'crossing',
            speed_kmh: e.speedKmh ?? 25,
            slowed: e.slowed ?? false,
          },
        },
      }
    case 'crash': {
      const onset = nowMs - Math.max(0.5, e.simTime - (e.crash?.onset ?? e.simTime - 2)) * 1000
      return {
        plateText,
        event: crashEvent({
          id,
          camera,
          onsetMs: onset,
          alertMs: nowMs + 350,
          score: e.crash?.score ?? e.confidence,
          signals: e.crash?.signals,
          vehicles: (e.crash?.involved ?? []).map((v) => ({ track_id: v.id, cls: v.cls, plate: v.plate })),
          rng,
        }),
      }
    }
    case 'document_expired':
    default: {
      const check = e.plate ? simulatedVahan(e.plate.text, e.vehicleCls ?? 'two_wheeler') : null
      return {
        plateText,
        event: {
          ...base(common),
          type: 'document_expired',
          details: { simulated: true, expired: check?.documents.filter((d) => d.status === 'expired').map((d) => d.kind) ?? [] },
        },
      }
    }
  }
}

/* ---------------------------------------------------- random events */

const TYPE_WEIGHTS: (readonly [EventType, number])[] = [
  ['no_helmet', 34],
  ['overspeed', 18],
  ['triple_riding', 6],
  ['wrong_side', 7],
  ['phone_use', 4],
  ['document_expired', 6],
]

const SEATS: (readonly [Seat, number])[] = [
  ['rider', 60],
  ['pillion1', 34],
  ['pillion2', 6],
]

/** A plausible random event for the mock stream and the 24 h history. */
export function randomEvent(
  rng: Rng,
  camera: Camera,
  atMs: number,
  forcedType?: EventType,
): { event: TrazeEvent; plateText: string | null } {
  const type = forcedType ?? rng.weighted(TYPE_WEIGHTS)
  const cls: VehicleClass =
    type === 'no_helmet' || type === 'triple_riding' || type === 'phone_use' || type === 'wrong_side'
      ? 'two_wheeler'
      : rng.weighted<VehicleClass>([
          ['two_wheeler', 40],
          ['car', 32],
          ['three_wheeler', 14],
          ['bus', 7],
          ['truck', 7],
        ])
  let plate = makePlate(rng)
  if (type === 'document_expired') {
    // a document_expired event must carry at least one expired (simulated) document
    for (let i = 0; i < 40; i++) {
      if (simulatedVahan(plate.text, cls).documents.some((d) => d.status === 'expired')) break
      plate = makePlate(rng)
    }
  }
  const frames = rng.int(10, 18)
  const sim: SimEvent = {
    type,
    simTime: atMs / 1000,
    agentId: rng.int(100, 9999),
    vehicleCls: cls,
    plate,
    confidence: rng.range(0.72, 0.97),
    votes: type === 'overspeed' || type === 'near_miss' || type === 'fail_to_yield' ? undefined : { frames, agreeing: frames - rng.int(0, 3) },
    seat: rng.weighted(SEATS),
    ridersOnVehicle: type === 'triple_riding' ? 3 : rng.int(1, 2),
    speedKmh:
      type === 'overspeed' ? Math.round(camera.speed_limit_kmh + rng.range(9, 24)) : Math.round(rng.range(18, 42)),
    limitKmh: camera.speed_limit_kmh,
    distanceM: Math.round(rng.range(15, 40) * 10) / 10,
    headingErrorDeg: Math.round(rng.range(168, 180)),
    severity: rng.weighted<Severity>([
      ['serious', 25],
      ['moderate', 75],
    ]),
    pedestrianState: rng.chance(0.7) ? 'crossing' : 'waiting',
    slowed: rng.chance(0.15),
  }
  if (type === 'near_miss') {
    sim.petS = Math.round((sim.severity === 'serious' ? rng.range(0.3, 0.99) : rng.range(1.0, 1.99)) * 100) / 100
    sim.ttcS = Math.round(Math.max(0.2, sim.petS * rng.range(0.65, 0.95)) * 100) / 100
  }
  return eventFromSim(sim, camera, atMs)
}
