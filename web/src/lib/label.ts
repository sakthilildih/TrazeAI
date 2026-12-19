import type { TrazeEvent } from '../api/types'

const RED = '#e02430'
const AMBER = '#ffb700'
const BLUE = '#1765dc'

/** Short text and colour for the box around the vehicle of an event. */
export function labelOf(e: TrazeEvent): [string, string] {
  switch (e.type) {
    case 'overspeed':
      return [`${e.details.speed_kmh} km/h`, AMBER]
    case 'wrong_side':
      return ['Wrong side', RED]
    case 'triple_riding':
      return [`Triple riding (${e.details.riders})`, RED]
    case 'phone_use':
      return ['Phone use (experimental)', RED]
    case 'near_miss':
      return [`PET ${e.details.pet_s.toFixed(2)} s`, AMBER]
    case 'fail_to_yield':
      return ['Did not give way', AMBER]
    case 'document_expired':
      return ['Plate read', BLUE]
    case 'crash':
      return ['Possible crash', RED]
    case 'no_helmet':
      return [`No helmet: ${e.details.seat === 'rider' ? 'rider' : e.details.seat === 'pillion1' ? 'pillion 1' : 'pillion 2'}`, RED]
  }
}
