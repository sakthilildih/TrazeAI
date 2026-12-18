/**
 * The last 24 hours of made-up events. Stable across reloads (a fixed seed), so that a recording can
 * be repeated. All values are demo data.
 */
import type {
  Camera,
  TrazeEvent,
} from '../types'
import { createRng } from '../../lib/rng'
import { REJECT_REASONS, toIsoIst } from '../../lib/format'
import { DEMO_REVIEWER, DEMO_OPERATOR } from './data'
import { crashEvent, makePlate, newId, randomEvent } from './factory'

const HOUR_WEIGHTS = [0.2, 0.1, 0.1, 0.1, 0.2, 0.5, 1.2, 2.2, 3.0, 2.6, 1.8, 1.5, 1.4, 1.4, 1.5, 1.7, 2.2, 2.9, 3.1, 2.4, 1.6, 1.0, 0.6, 0.4]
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
