import type { DocStatus } from '../api/types'

export type Tone = 'violation' | 'warning' | 'safe' | 'info' | 'neutral' | 'sim'

export const DOC_TONE: Record<DocStatus, Tone> = {
  valid: 'safe',
  expiring: 'warning',
  expired: 'violation',
  unknown: 'neutral',
}
