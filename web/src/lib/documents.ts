/** The papers of a vehicle in plain words. */
import type { DocumentKind, DocumentValidity, VehicleClass } from '../api/types'
import { fmtDate } from './format'

const DAY = 86400000

/** Vehicles that carry goods or paying passengers need a fitness certificate (FC), and wear a yellow plate. */
export const needsFitness = (cls: VehicleClass) => ['three_wheeler', 'bus', 'truck', 'lcv'].includes(cls)

export function docLabel(kind: DocumentKind, cls: VehicleClass): string {
  if (kind === 'insurance') return 'Insurance'
  if (kind === 'puc') return 'Pollution certificate'
  return needsFitness(cls) ? 'Fitness certificate (FC)' : 'Registration'
}

export function docSays(doc: DocumentValidity, checkedAt: string): { head: string; date: string; ago: string } {
  if (!doc.valid_until || doc.status === 'unknown') return { head: 'No record', date: 'Not found in the records', ago: 'No record' }
  const days = Math.max(0, Math.round(Math.abs(Date.parse(doc.valid_until) - Date.parse(checkedAt)) / DAY))
  const span = days > 60 ? `${Math.round(days / 30.4)} months` : `${days} ${days === 1 ? 'day' : 'days'}`
  if (doc.status === 'expired') return { head: 'Expired', date: `Ended ${fmtDate(doc.valid_until)}`, ago: `${span} ago` }
  return { head: doc.status === 'expiring' ? `${span} left` : 'Valid', date: `Until ${fmtDate(doc.valid_until)}`, ago: `${span} left` }
}
