/**
 * Fines for a first offence in the Motor Vehicles Act 1988, as changed in 2019. A state may set the amount
 * that is paid on the spot, so an officer sees the section next to the amount and decides.
 */
import type { DocumentKind, EventType, TrazeEvent, VehicleClass } from '../api/types'
import { docLabel } from './documents'

export interface Fine {
  why: string
  /** Rupees. With `upTo`, the law gives a range and this is the lowest. */
  amount: number
  upTo?: number
  section: string
}

const BY_TYPE: Partial<Record<EventType, Fine>> = {
  no_helmet: { why: 'No helmet', amount: 1000, section: '194D' },
  triple_riding: { why: 'Three on a two-wheeler', amount: 1000, section: '194C' },
  wrong_side: { why: 'Against the traffic', amount: 1000, upTo: 5000, section: '184' },
  phone_use: { why: 'Phone while riding', amount: 1000, upTo: 5000, section: '184' },
}

const BY_PAPER: Partial<Record<DocumentKind, Omit<Fine, 'why'>>> = {
  insurance: { amount: 2000, section: '196' },
  registration_fitness: { amount: 2000, upTo: 5000, section: '192' },
}

/** Papers that bring a fine when they have run out. */
export const FINED_PAPERS = Object.keys(BY_PAPER) as DocumentKind[]

export function paperFine(kind: DocumentKind, cls: VehicleClass): Fine | null {
  const f = BY_PAPER[kind]
  return f ? { ...f, why: `${docLabel(kind, cls)} expired` } : null
}

/** What the law asks for this event, if an officer agrees. Speed and pedestrian events are feedback, not fines. */
export function finesFor(e: TrazeEvent): Fine[] {
  if (e.type === 'document_expired') return e.details.expired.flatMap((k) => paperFine(k, e.vehicle?.cls ?? 'two_wheeler') ?? [])
  const f = BY_TYPE[e.type]
  return f ? [f] : []
}

/** The same for what one photo shows. */
export const photoFines = (types: EventType[]): Fine[] => types.flatMap((t) => BY_TYPE[t] ?? [])

export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`

/** "₹2,000", or "₹2,000+" when the law leaves room for more. */
export function fineTotal(fines: Fine[]): string | null {
  if (!fines.length) return null
  return rupees(fines.reduce((a, f) => a + f.amount, 0)) + (fines.some((f) => f.upTo) ? '+' : '')
}
