/**
 * LED board policy and display log, per board. In mock mode the Live page writes the log through
 * the demo controls; in live mode the server writes it and pushes board.display messages.
 */
import { useSyncExternalStore } from 'react'
import { api } from '../api'
import type { BoardDisplay, BoardPolicy } from '../api/types'
import { onBoardDisplay } from './events'
import { pushToast } from './toasts'

export interface BoardState {
  loaded: boolean
  policy: BoardPolicy | null
  displays: BoardDisplay[]
}

const EMPTY: BoardState = { loaded: false, policy: null, displays: [] }
let boards = new Map<string, BoardState>()
const loading = new Set<string>()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

function patch(boardId: string, p: Partial<BoardState>) {
  const next = new Map(boards)
  next.set(boardId, { ...(boards.get(boardId) ?? EMPTY), ...p })
  boards = next
  emit()
}

function upsertDisplay(d: BoardDisplay) {
  const cur = boards.get(d.board_id) ?? EMPTY
  const idx = cur.displays.findIndex((x) => x.id === d.id)
  const displays = idx === -1 ? [d, ...cur.displays].slice(0, 300) : cur.displays.map((x) => (x.id === d.id ? d : x))
  patch(d.board_id, { displays })
}

onBoardDisplay(upsertDisplay)

function load(boardId: string) {
  if (loading.has(boardId)) return
  loading.add(boardId)
  Promise.all([api.getBoardPolicy(boardId), api.listBoardDisplays(boardId, { limit: 200 })])
    .then(([policy, displays]) => {
      const known = boards.get(boardId)?.displays ?? []
      const merged = new Map(displays.map((d) => [d.id, d]))
      for (const d of known) merged.set(d.id, d)
      patch(boardId, { loaded: true, policy, displays: [...merged.values()].sort((a, b) => b.at.localeCompare(a.at)) })
    })
    .catch(() => {
      loading.delete(boardId)
      patch(boardId, { loaded: true })
    })
}

export function useBoard(boardId: string): BoardState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      load(boardId)
      return () => listeners.delete(cb)
    },
    () => boards.get(boardId) ?? EMPTY,
    () => boards.get(boardId) ?? EMPTY,
  )
}

export async function saveBoardPolicy(policy: BoardPolicy) {
  try {
    const saved = await api.saveBoardPolicy(policy)
    patch(policy.board_id, { policy: saved })
    pushToast({ tone: 'safe', title: 'Board policy saved', body: 'Applies to the next message on the board.' })
  } catch (err) {
    pushToast({ tone: 'violation', title: 'Could not save the board policy', body: String(err) })
  }
}

export async function retractDisplay(displayId: string): Promise<BoardDisplay | null> {
  try {
    const d = await api.retractBoardDisplay(displayId)
    upsertDisplay(d)
    pushToast({ tone: 'warning', title: 'Display retracted', body: 'Marked as a false alarm and logged on the event.' })
    return d
  } catch (err) {
    pushToast({ tone: 'violation', title: 'Could not retract', body: String(err) })
    return null
  }
}

/** Adds a log entry written locally (mock mode). */
export function addLocalDisplay(d: BoardDisplay) {
  upsertDisplay(d)
}
