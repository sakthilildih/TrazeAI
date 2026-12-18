import type { BoardPolicy, PhotoDisplay, PlateDisplay, ResponseMode, TrazeEvent } from '../api/types'

/** From here on an alert is sure enough for the public board, and comes first in the review queue. */
export const SURE = 0.65

/** Phone alerts are always marked as experimental, so they are not hidden among the unsure ones. */
export const isSure = (e: Pick<TrazeEvent, 'confidence' | 'type'>) => e.confidence >= SURE || e.type === 'phone_use'

export function defaultBoardPolicy(boardId: string, at = '1970-01-01T05:30:00+05:30'): BoardPolicy {
  return {
    board_id: boardId,
    plate: 'partial',
    photo: 'faces_blurred',
    require_confirmation: true,
    min_vote_frames: 8,
    min_confidence: SURE,
    display_seconds: 5,
    queue_limit: 3,
    response_mode: 'board_sms_echallan',
    escalate_repeat_offenders: false,
    updated_at: at,
    updated_by: 'Default policy',
  }
}

export const PLATE_LABEL: Record<PlateDisplay, string> = {
  full: 'Full plate',
  partial: 'Partly masked',
  hidden: 'Hidden',
}

export const PHOTO_LABEL: Record<PhotoDisplay, string> = {
  off: 'Off',
  faces_blurred: 'Snapshot, faces blurred',
  faces_visible: 'Snapshot, faces visible',
}

export const RESPONSE_LABEL: Record<ResponseMode, string> = {
  board_only: 'Board warning only',
  board_sms: 'Board + SMS warning to the registered owner',
  board_sms_echallan: 'Board + SMS + fine (e-challan)',
}

export const RESPONSE_ORDER: ResponseMode[] = ['board_only', 'board_sms', 'board_sms_echallan']

/** "TN 74 AB 3597" -> full / "TN 74 •• 3597" / null. Unknown formats fall back to the masked form. */
export function plateForBoard(text: string | null, masked: string | null, mode: PlateDisplay | 'masked'): string | null {
  if (mode === 'hidden') return null
  if (mode === 'masked' || !text) return masked
  if (mode === 'full') return text
  const m = text.match(/^([A-Z]{2}) (\d{2}) [A-Z]{1,3} (\d{4})$/)
  return m ? `${m[1]} ${m[2]} •• ${m[3]}` : masked
}

/** Track-level confirmation gate for the public board. Returns a reason when the event is held back. */
export function confirmationGate(e: TrazeEvent, p: BoardPolicy): string | null {
  if (!p.require_confirmation) return null
  if (e.votes && e.votes.frames < p.min_vote_frames)
    return `Held: seen in ${e.votes.frames} pictures, the board needs ${p.min_vote_frames}`
  if (e.confidence < p.min_confidence)
    return `Held: not sure enough (${e.confidence.toFixed(2)}, the board needs ${p.min_confidence.toFixed(2)})`
  return null
}
