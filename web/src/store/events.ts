/**
 * Client event store. Source of truth for events in the dashboard (mock or live):
 * initial page of the last 24 h from the API, then upserts from the live stream.
 */
import { useSyncExternalStore } from 'react'
import { DISPATCH_LABEL } from '../lib/format'
import { api } from '../api'
import type { BoardDisplay, CrashEvent, DispatchTarget, LedMessage, StreamStatus, TrazeEvent } from '../api/types'
import { pushToast } from './toasts'

export interface Reveal {
  plate: string | null
  until: number
}

export interface EventsState {
  status: 'idle' | 'loading' | 'ready' | 'error'
  error: string | null
  events: TrazeEvent[]
  /** ids of events that arrived on the live stream this session (newest last) */
  arrivals: string[]
  streamStatus: StreamStatus
  revealed: Record<string, Reveal>
}

let state: EventsState = {
  status: 'idle',
  error: null,
  events: [],
  arrivals: [],
  streamStatus: api.mode === 'mock' ? 'mock' : 'connecting',
  revealed: {},
}
const listeners = new Set<() => void>()
const ledListeners = new Set<(m: LedMessage) => void>()
const arrivalListeners = new Set<(e: TrazeEvent) => void>()
const boardListeners = new Set<(d: BoardDisplay) => void>()
const reblurTimers = new Map<string, number>()

function set(patch: Partial<EventsState>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

function upsert(e: TrazeEvent, arrived = false) {
  const idx = state.events.findIndex((x) => x.id === e.id)
  let events: TrazeEvent[]
  if (idx === -1) events = [e, ...state.events]
  else {
    events = state.events.slice()
    events[idx] = e
  }
  // an event from a clip gets a new time when the clip plays again
  if (state.events[idx]?.ts !== e.ts) events.sort((a, b) => b.ts.localeCompare(a.ts))
  set({ events, arrivals: arrived ? [...state.arrivals.slice(-60), e.id] : state.arrivals })
}

let started = false
export function initEventStore() {
  if (started) return
  started = true
  set({ status: 'loading' })
  const since = new Date(Date.now() - 26 * 3600 * 1000).toISOString()
  api
    .listEvents({ since, limit: 600 })
    .then((events) => {
      const merged = new Map(events.map((e) => [e.id, e]))
      for (const e of state.events) merged.set(e.id, e)
      set({ status: 'ready', events: [...merged.values()].sort((a, b) => b.ts.localeCompare(a.ts)) })
    })
    .catch((err: unknown) => set({ status: 'error', error: err instanceof Error ? err.message : String(err) }))
  const stream = api.stream()
  set({ streamStatus: stream.status() })
  stream.onStatus((s) => set({ streamStatus: s }))
  stream.subscribe((msg) => {
    if (msg.kind === 'event.created') {
      upsert(msg.data, true)
      arrivalListeners.forEach((l) => l(msg.data))
    } else if (msg.kind === 'event.updated') upsert(msg.data)
    else if (msg.kind === 'led.message') ledListeners.forEach((l) => l(msg.data))
    else if (msg.kind === 'board.display') boardListeners.forEach((l) => l(msg.data))
  })
}

export function useEventsState(): EventsState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
    () => state,
  )
}

export function onLedMessage(fn: (m: LedMessage) => void) {
  ledListeners.add(fn)
  return () => ledListeners.delete(fn)
}

export function onBoardDisplay(fn: (d: BoardDisplay) => void) {
  boardListeners.add(fn)
  return () => boardListeners.delete(fn)
}

/** Looks up an event already in the store (no fetch). */
export function getStoredEvent(id: string): TrazeEvent | undefined {
  return state.events.find((e) => e.id === id)
}

export function onArrival(fn: (e: TrazeEvent) => void) {
  arrivalListeners.add(fn)
  return () => arrivalListeners.delete(fn)
}

/** Adds an event created locally (e.g. by the simulation via the mock API). */
export function addLocalEvent(e: TrazeEvent) {
  upsert(e, true)
  arrivalListeners.forEach((l) => l(e))
}

/* ---------------------------------------------------------------- actions */

export async function reviewEvent(id: string, decision: 'approve' | 'reject', reason?: string) {
  try {
    const e = await api.reviewEvent(id, decision, reason)
    upsert(e)
    const sms = e.audit.some((a) => a.action === 'sms_warning')
    const challan = e.audit.some((a) => a.action === 'echallan')
    pushToast({
      tone: decision === 'approve' ? 'safe' : 'info',
      title: decision === 'approve' ? 'Approved' : 'Rejected',
      body:
        decision === 'approve'
          ? challan
            ? 'Response: SMS warning and e-challan, both simulated. Nothing was sent or issued.'
            : sms
              ? 'Response: SMS warning to the registered owner, simulated. Nothing was sent.'
              : 'Response: board warning only. No fine.'
          : reason,
    })
  } catch (err) {
    pushToast({ tone: 'violation', title: 'Could not save the decision', body: String(err) })
  }
}

export async function revealEvidence(id: string, reason: string) {
  try {
    const res = await api.revealEvidence(id, reason)
    const { event } = res
    const plate = event.vehicle?.plate?.text ?? null
    if (event.vehicle?.plate) event.vehicle.plate.text = null // keep full text out of the shared list
    upsert(event)
    const until = Date.now() + 60000
    set({ revealed: { ...state.revealed, [id]: { plate, until } } })
    const old = reblurTimers.get(id)
    if (old) window.clearTimeout(old)
    reblurTimers.set(
      id,
      window.setTimeout(() => void reblur(id, true), 60000),
    )
    pushToast({ tone: 'warning', title: 'Revealed and logged', body: 'Plate and face are visible for 60 seconds.' })
  } catch (err) {
    pushToast({ tone: 'violation', title: 'Reveal failed', body: String(err) })
  }
}

export async function reblur(id: string, auto = false) {
  if (!state.revealed[id]) return
  const next = { ...state.revealed }
  delete next[id]
  set({ revealed: next })
  const t = reblurTimers.get(id)
  if (t) window.clearTimeout(t)
  reblurTimers.delete(id)
  try {
    await api.reblurEvidence(id)
  } catch {
    /* audit write failure is non-fatal for the UI */
  }
  if (!auto) pushToast({ tone: 'info', title: 'Blurred again' })
}

export async function acknowledgeCrash(id: string, say = true): Promise<CrashEvent | null> {
  try {
    const e = await api.acknowledgeCrash(id)
    upsert(e)
    if (say) pushToast({ tone: 'safe', title: 'Alert acknowledged', body: 'Logged with your name and the time.' })
    return e
  } catch (err) {
    pushToast({ tone: 'violation', title: 'Could not acknowledge', body: String(err) })
    return null
  }
}

/** Every second counts after a crash: TRAZEAI calls the nearest ambulance and the police by itself. */
export const callForHelp = (id: string) => dispatchCrash(id, ['108', 'police'])

export async function closeFalseAlarm(id: string) {
  try {
    upsert(await api.closeFalseAlarm(id))
    pushToast({ tone: 'info', title: 'Marked as a false alarm', body: 'The ambulance was called back (simulated).' })
  } catch (err) {
    pushToast({ tone: 'violation', title: 'Could not close the alert', body: String(err) })
  }
}

export async function dispatchCrash(id: string, targets: DispatchTarget[]) {
  try {
    const e = await api.dispatchCrash(id, targets)
    upsert(e)
    // the page itself shows the ambulance call
    if (!targets.includes('108')) pushToast({ tone: 'sim', title: 'Simulated message sent', body: `To ${targets.map((t) => DISPATCH_LABEL[t]).join(', ')}. No real service was contacted.` })
  } catch (err) {
    pushToast({ tone: 'violation', title: 'Dispatch failed', body: String(err) })
  }
}

export function upsertEvent(e: TrazeEvent) {
  upsert(e)
}
