/**
 * Seeded generators for demo history, analytics and pedestrian summaries.
 * Stable across reloads (fixed seeds) so recordings are repeatable. All values are demo data.
 * Trends are deliberately flat: the mock must not suggest an impact that was never measured.
 */
import type {
  AccuracyRow,
  AnalyticsQuery,
  AnalyticsSummary,
  Camera,
  EventType,
  NearMissEvent,
  PedestrianSummary,
  TrazeEvent,
} from '../types'
import { EVENT_TYPES } from '../types'
import { createRng, hashString } from '../../lib/rng'
import { REJECT_REASONS, toIsoIst } from '../../lib/format'
import { DEMO_REVIEWER, DEMO_OPERATOR } from './data'
import { crashEvent, makePlate, newId, randomEvent } from './factory'

const HOUR_WEIGHTS = [0.2, 0.1, 0.1, 0.1, 0.2, 0.5, 1.2, 2.2, 3.0, 2.6, 1.8, 1.5, 1.4, 1.4, 1.5, 1.7, 2.2, 2.9, 3.1, 2.4, 1.6, 1.0, 0.6, 0.4]
const DAY = 86400000
const HOUR = 3600000

function istHour(ms: number) {
  return new Date(ms + 5.5 * HOUR).getUTCHours()
}

export function generateHistory(now: number, cameras: Camera[]) {
  const rng = createRng(1215)
  const events: TrazeEvent[] = []
  const plateTexts = new Map<string, string>()
  for (const cam of cameras) {
    if (cam.status !== 'online') continue
    const n = rng.int(22, 34)
    for (let i = 0; i < n; i++) {
      // pick an hour in the last 24 h weighted by the hour-of-day profile
      let at = now - rng.range(0.02, 24) * HOUR
      for (let tries = 0; tries < 8; tries++) {
        const w = HOUR_WEIGHTS[istHour(at)] / 3.1
        if (rng.next() < w) break
        at = now - rng.range(0.02, 24) * HOUR
      }
      const { event, plateText } = randomEvent(rng, cam, at)
      const age = now - at
      if (event.review.status === 'pending' && age > 3 * HOUR) {
        const r = rng.next()
        if (r < 0.7) decide(event, 'approved', at + rng.range(0.3, 2.5) * HOUR)
        else if (r < 0.88) decide(event, 'rejected', at + rng.range(0.3, 2.5) * HOUR, rng.pick(REJECT_REASONS))
      }
      events.push(event)
      if (plateText) plateTexts.set(event.id, plateText)
    }
  }
  // Two earlier crash alerts, already handled
  const c4 = cameras.find((c) => c.id === 'cam-04') ?? cameras[0]
  const c2 = cameras.find((c) => c.id === 'cam-02') ?? cameras[0]
  for (const [cam, hoursAgo] of [
    [c4, 5.2],
    [c2, 19.6],
  ] as const) {
    const onset = now - hoursAgo * HOUR
    const p1 = makePlate(rng)
    const p2 = makePlate(rng)
    const ev = crashEvent({
      camera: cam,
      onsetMs: onset,
      alertMs: onset + rng.range(2.2, 4.1) * 1000,
      score: rng.range(0.81, 0.93),
      vehicles: [
        { track_id: rng.int(100, 999), cls: 'two_wheeler', plate: p1 },
        { track_id: rng.int(100, 999), cls: 'car', plate: p2 },
      ],
      status: 'closed',
      rng,
    })
    const ack = onset + rng.range(9, 30) * 1000
    ev.details.alert = {
      status: 'closed',
      acknowledged_at: toIsoIst(ack),
      acknowledged_by: DEMO_OPERATOR.name,
      report_generated_at: toIsoIst(ack + 120000),
    }
    ev.details.dispatch = (['108', 'police'] as const).map((target) => ({
      target,
      channel: 'webhook' as const,
      at: toIsoIst(ack + 8000),
      simulated: true as const,
      status: 'sent' as const,
    }))
    ev.audit.push(
      { id: newId('aud'), at: toIsoIst(ack), actor: DEMO_OPERATOR.name, role: 'operator', action: 'acknowledged', event_id: ev.id },
      {
        id: newId('aud'),
        at: toIsoIst(ack + 8000),
        actor: DEMO_OPERATOR.name,
        role: 'operator',
        action: 'dispatched',
        event_id: ev.id,
        note: 'Simulated dispatch: 108, police',
      },
      {
        id: newId('aud'),
        at: toIsoIst(ack + 120000),
        actor: DEMO_OPERATOR.name,
        role: 'operator',
        action: 'report_generated',
        event_id: ev.id,
      },
    )
    events.push(ev)
    plateTexts.set(ev.id, p1.text)
  }
  events.sort((a, b) => b.ts.localeCompare(a.ts))
  return { events, plateTexts }
}


function decide(e: TrazeEvent, status: 'approved' | 'rejected', at: number, reason?: string) {
  const iso = toIsoIst(at)
  e.review = { status, by: DEMO_REVIEWER.name, at: iso, reason }
  e.audit.push({
    id: newId('aud'),
    at: iso,
    actor: DEMO_REVIEWER.name,
    role: 'reviewer',
    action: status,
    event_id: e.id,
    note: reason,
  })
}

/* ------------------------------------------------------------ analytics */

const CAM_RIDERS: Record<string, number> = {
  'cam-01': 1650,
  'cam-02': 2100,
  'cam-03': 1300,
  'cam-04': 980,
  'cam-05': 1450,
  'cam-06': 1200,
}
const CAM_COMPLIANCE: Record<string, number> = {
  'cam-01': 0.868,
  'cam-02': 0.842,
  'cam-03': 0.861,
  'cam-04': 0.889,
  'cam-05': 0.828,
  'cam-06': 0.85,
}

export function generateAnalytics(q: AnalyticsQuery, cameras: Camera[], now: number): AnalyticsSummary {
  const rng = createRng(hashString(`analytics-${q.days}-${q.camera_id ?? 'all'}`))
  const cams = cameras.filter((c) => (q.camera_id ? c.id === q.camera_id : true))
  const compliance_daily: AnalyticsSummary['compliance_daily'] = []
  for (let d = q.days - 1; d >= 0; d--) {
    const dayMs = now - d * DAY
    const weekday = new Date(dayMs + 5.5 * HOUR).getUTCDay()
    const factor = weekday === 0 ? 0.72 : weekday === 6 ? 0.86 : 1
    let riders = 0
    let helmeted = 0
    for (const c of cams) {
      if (c.status === 'maintenance' && d < 2) continue
      const r = Math.round((CAM_RIDERS[c.id] ?? 1200) * factor * rng.range(0.9, 1.1) * (d === 0 ? 0.62 : 1))
      const p = Math.min(0.97, Math.max(0.7, (CAM_COMPLIANCE[c.id] ?? 0.85) + rng.normal(0, 0.012)))
      riders += r
      helmeted += Math.round(r * p)
    }
    compliance_daily.push({ date: toIsoIst(dayMs).slice(0, 10), riders, helmeted })
  }
  const riders_counted = compliance_daily.reduce((s, d) => s + d.riders, 0)
  const helmeted_riders = compliance_daily.reduce((s, d) => s + d.helmeted, 0)
  const limit = q.camera_id ? (cams[0]?.speed_limit_kmh ?? 40) : 40
  const vehicles = Math.round(riders_counted * 1.9)
  const speed_histogram = []
  for (let from = 0; from < 75; from += 5) {
    const mid = from + 2.5
    const core = Math.exp(-((mid - 33) ** 2) / (2 * 9 ** 2))
    const tail = 0.08 * Math.exp(-((mid - 54) ** 2) / (2 * 7 ** 2))
    speed_histogram.push({
      from_kmh: from,
      to_kmh: from + 5,
      count: Math.round(vehicles * 0.088 * (core + tail) * rng.range(0.94, 1.06)),
    })
  }
  const evPerDay = cams.length * 30
  const peak_hours = HOUR_WEIGHTS.map((w, hour) => ({
    hour,
    events: Math.round(((w / 37.8) * evPerDay * q.days) * rng.range(0.88, 1.12)),
  }))
  const hotspots = cams
    .map((c) => ({
      camera_id: c.id,
      events: Math.round(q.days * (CAM_RIDERS[c.id] ?? 1200) * 0.021 * (1.05 - (CAM_COMPLIANCE[c.id] ?? 0.85)) * 6 * rng.range(0.9, 1.1)),
    }))
    .sort((a, b) => b.events - a.events)
  const typeShare: Partial<Record<EventType, number>> = {
    no_helmet: 0.36,
    overspeed: 0.19,
    triple_riding: 0.06,
    wrong_side: 0.07,
    phone_use: 0.03,
    near_miss: 0.12,
    fail_to_yield: 0.11,
    document_expired: 0.055,
    crash: 0.005,
  }
  const totalEvents = peak_hours.reduce((s, h) => s + h.events, 0)
  const by_type = EVENT_TYPES.map((type) => ({
    type,
    count: Math.max(type === 'crash' ? 1 : 0, Math.round(totalEvents * (typeShare[type] ?? 0) * rng.range(0.9, 1.1))),
  })).sort((a, b) => b.count - a.count)
  return {
    generated_at: toIsoIst(now),
    days: q.days,
    camera_id: q.camera_id ?? null,
    riders_counted,
    helmeted_riders,
    compliance_daily,
    speed_limit_kmh: limit,
    speed_histogram,
    peak_hours,
    hotspots,
    by_type,
  }
}

/* ----------------------------------------------------------- pedestrian */

export function generatePedestrian(cameraId: string, days: number, cameras: Camera[], now: number): PedestrianSummary {
  const rng = createRng(hashString(`ped-${cameraId}-${days}`))
  const cam = cameras.find((c) => c.id === cameraId) ?? cameras[0]
  const scale = days / 7
  const petWeights = [1.5, 3.2, 6, 9.5, 13, 17, 19.5, 20, 18.5, 16, 13, 10.5]
  const pet_histogram = petWeights.map((w, i) => ({
    from_s: i * 0.5,
    to_s: (i + 1) * 0.5,
    count: Math.max(0, Math.round(w * 3.1 * scale * rng.range(0.85, 1.15))),
  }))
  const cols = 16
  const rows = 14
  const values: number[] = []
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = -8 + c + 0.5
      const y = 11 + r + 0.5
      const blob = (cx: number, cy: number, sx: number, sy: number, a: number) =>
        a * Math.exp(-((x - cx) ** 2) / (2 * sx * sx) - ((y - cy) ** 2) / (2 * sy * sy))
      const v =
        blob(-5.8, 18, 1.6, 2.2, 14) +
        blob(5.8, 18, 1.6, 2.2, 11) +
        blob(-2.2, 18.5, 1.3, 2, 7) +
        blob(2.3, 17.5, 1.3, 2, 6) +
        blob(-6.5, 23, 1.2, 1.6, 3.5) +
        rng.range(0, 0.9)
      values.push(Math.round(v * scale * 10) / 10)
    }
  const near_misses: NearMissEvent[] = []
  const nm = Math.round(9 * scale) + 6
  for (let i = 0; i < nm; i++) {
    const at = now - rng.range(0.2, days * 24) * HOUR
    const { event } = randomEvent(rng, cam, at, 'near_miss')
    if (event.type === 'near_miss') near_misses.push(event)
  }
  near_misses.sort((a, b) => b.ts.localeCompare(a.ts))
  const by_hour = HOUR_WEIGHTS.map((w, hour) => ({
    hour,
    serious: Math.round(w * 0.45 * scale * rng.range(0.6, 1.4)),
    moderate: Math.round(w * 1.6 * scale * rng.range(0.7, 1.3)),
  }))
  const opportunities = Math.round(116 * days * rng.range(0.92, 1.08))
  return {
    camera_id: cam.id,
    days,
    thresholds: { pet_serious_s: 1.0, pet_moderate_s: 2.0, ttc_serious_s: 1.5, ttc_moderate_s: 3.0 },
    crossings_observed: Math.round(338 * days * rng.range(0.92, 1.08)),
    yield: { opportunities, yielded: Math.round(opportunities * rng.range(0.58, 0.66)) },
    pet_histogram,
    heatmap: { cols, rows, cell_m: 1, x0_m: -8, y0_m: 11, values },
    near_misses,
    by_hour,
  }
}

/* -------------------------------------------------------------- accuracy */

/** Evaluation plan per module. Results stay null until the evaluation is actually run. */
export const ACCURACY_PLAN: AccuracyRow[] = [
  {
    module: 'F0',
    name: 'Vehicle and person detection',
    dataset: 'UVH-26 test split; COCO person',
    metric: 'mAP@0.5 per class',
    target: 'Reported (no PRD target)',
    status: 'pending',
    day: null,
    night: null,
    test_set_size: null,
  },
  {
    module: 'F0',
    name: 'Plate reading',
    dataset: 'Indian Licence Plate Dataset in the wild',
    metric: 'Plate-level and character accuracy',
    target: 'Reported (no PRD target)',
    status: 'pending',
    day: null,
    night: null,
    test_set_size: null,
  },
  {
    module: 'F1',
    name: 'Helmet: rider and pillion',
    dataset: 'HELMET test split (Myanmar, held out); synthetic + small real night set',
    metric: 'Precision / recall',
    target: 'Precision ≥ 90%, recall ≥ 85%',
    status: 'pending',
    day: null,
    night: null,
    test_set_size: null,
  },
  {
    module: 'F2',
    name: 'Triple riding',
    dataset: 'Triple Ride Detection; HELMET rider counts',
    metric: 'Precision',
    target: 'Precision ≥ 85%',
    status: 'pending',
    day: null,
    night: null,
    test_set_size: null,
  },
  {
    module: 'F3',
    name: 'Speed',
    dataset: 'BrnoCompSpeed subset (or lane-marking calibration)',
    metric: 'Mean absolute error',
    target: 'MAE ≤ 5 km/h',
    status: 'pending',
    day: null,
    night: null,
    test_set_size: null,
  },
  {
    module: 'F4',
    name: 'Wrong-side riding',
    dataset: 'Hand-labelled public clips',
    metric: 'Precision / recall',
    target: 'Reported with test-set size',
    status: 'pending',
    day: null,
    night: null,
    test_set_size: null,
  },
  {
    module: 'F5',
    name: 'Phone use while riding (experimental)',
    dataset: 'FPI-Det; hand-labelled clips',
    metric: 'Precision / recall',
    target: 'Reported honestly',
    status: 'pending',
    day: null,
    night: null,
    test_set_size: null,
  },
  {
    module: 'F6',
    name: 'Near-miss and failure to yield',
    dataset: 'Hand-labelled public CCTV clips',
    metric: 'Precision / recall; PET error',
    target: 'Reported with test-set size',
    status: 'pending',
    day: null,
    night: null,
    test_set_size: null,
  },
  {
    module: 'F7',
    name: 'Crash detection',
    dataset: 'Wikimedia public-domain CCTV crashes; HELMET + Kochi for false alarms',
    metric: 'Detection rate; false alarms per camera-hour; crash-to-alert time',
    target: 'Alert within 5 s (design target)',
    status: 'pending',
    day: null,
    night: null,
    test_set_size: null,
  },
]
