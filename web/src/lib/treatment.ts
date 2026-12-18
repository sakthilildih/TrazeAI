/**
 * Who pays the hospital after a road crash in India. The Cashless Treatment of Road Accident Victims
 * Scheme, 2025 covers each victim up to 1.5 lakh rupees for 7 days: the insurer pays when the vehicle
 * at fault is insured, the government when it is not or when it fled.
 */
import type { DocumentCheck } from '../api/types'
import { fmtDate } from './format'

export const CASHLESS = {
  limit: '₹1.5 lakh',
  days: 7,
  name: 'Cashless Treatment of Road Accident Victims Scheme, 2025',
  url: 'https://pib.gov.in/PressReleasePage.aspx?PRID=2228172',
}

export interface Payer {
  insured: boolean | null
  /** Insurance in a few words, with the date. */
  status: string
  /** Who pays if this vehicle was at fault. */
  pays: string
}

export function payerFor(check: DocumentCheck | null): Payer {
  const doc = check?.documents.find((d) => d.kind === 'insurance')
  if (!doc || doc.status === 'unknown') return { insured: null, status: 'Insurance not known', pays: 'If at fault: its insurer pays if it has one, otherwise the government.' }
  const day = doc.valid_until ? ` ${fmtDate(doc.valid_until)}` : ''
  return doc.status === 'expired'
    ? { insured: false, status: day ? `Expired${day}` : 'Expired', pays: 'If at fault: the government fund pays.' }
    : { insured: true, status: day ? `Insured until${day}` : 'Insured', pays: 'If at fault: its insurer pays.' }
}
