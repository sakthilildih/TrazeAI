import type { TrazeEvent } from '../api/types'
import { docLabel, needsFitness } from './documents'
import { EVENT_LABEL, SEAT_LABEL, SEVERITY_LABEL } from './format'

/** One-line headline for an event, in plain words. */
export function eventHeadline(e: TrazeEvent): string {
  switch (e.type) {
    case 'no_helmet':
      return `No helmet: ${SEAT_LABEL[e.details.seat].toLowerCase()}`
    case 'triple_riding':
      return `Triple riding: ${e.details.riders} on one two-wheeler`
    case 'overspeed':
      return `${e.details.speed_kmh} km/h in a ${e.details.limit_kmh} zone`
    case 'wrong_side':
      return `Wrong side for ${Math.round(e.details.distance_m)} m`
    case 'phone_use':
      return 'Phone use while riding'
    case 'near_miss':
      return `${SEVERITY_LABEL[e.details.severity]} near-miss, PET ${e.details.pet_s.toFixed(2)} s`
    case 'fail_to_yield':
      return `Did not give way to a ${e.details.pedestrian_state === 'crossing' ? 'crossing' : 'waiting'} pedestrian`
    case 'crash':
      return 'Possible crash'
    case 'document_expired':
      return `${e.details.expired.map((k) => (k === 'registration_fitness' && needsFitness(e.vehicle?.cls ?? 'two_wheeler') ? 'FC' : docLabel(k, e.vehicle?.cls ?? 'two_wheeler'))).join(' and ') || 'Papers'} expired`
    default:
      return EVENT_LABEL[(e as TrazeEvent).type]
  }
}

export type StatusTone = 'violation' | 'warning' | 'safe' | 'info' | 'neutral' | 'sim'

/** Work state of an event: review state for reviewable types, a plain role otherwise. */
export function eventStatus(e: TrazeEvent): { tone: StatusTone; label: string } {
  if (e.type === 'crash') {
    const s = e.details.alert.status
    if (s === 'new') return { tone: 'violation', label: 'New alert' }
    if (s === 'acknowledged') return { tone: 'warning', label: 'Acknowledged' }
    if (s === 'dispatched') return { tone: 'info', label: 'Ambulance called (simulated)' }
    return { tone: 'neutral', label: e.review.status === 'rejected' ? 'False alarm' : 'Closed' }
  }
  switch (e.review.status) {
    case 'pending':
      return { tone: 'info', label: 'Pending review' }
    case 'approved':
      return { tone: 'safe', label: 'Approved' }
    case 'rejected':
      return { tone: 'neutral', label: 'Rejected' }
    default:
      if (e.type === 'overspeed') return { tone: 'neutral', label: 'Feedback only' }
      if (e.type === 'near_miss' || e.type === 'fail_to_yield') return { tone: 'neutral', label: 'For engineers' }
      return { tone: 'neutral', label: 'No review needed' }
  }
}
