import type { EventType, LedKind, LedMessage, PhotoDisplay, PlateDisplay } from '../api/types'

/**
 * What the public LED board shows for each event (PRD F9). The plate line comes from the board
 * policy (full, partly masked or hidden). Phone use (experimental), near-misses (engineering data)
 * and document checks are never shown on the board. Photos are only attached to violations.
 */
export function ledForEvent(
  type: EventType,
  boardId: string,
  opts: { plate?: string | null; speedKmh?: number | null; eventId?: string },
): LedMessage | null {
  const v = (lines: string[], extra: Partial<LedMessage> = {}): LedMessage => ({
    board_id: boardId,
    lines,
    tone: 'red',
    kind: 'violation',
    event_id: opts.eventId,
    ...extra,
  })
  const plate = opts.plate ? [opts.plate] : []
  switch (type) {
    case 'no_helmet':
      return v(['VIOLATION', 'NO HELMET', ...plate])
    case 'triple_riding':
      return v(['VIOLATION', 'TRIPLE RIDING', ...plate])
    case 'wrong_side':
      return v(['VIOLATION', 'WRONG SIDE', ...plate])
    case 'overspeed':
      return v([`YOUR SPEED ${opts.speedKmh ?? ''}`.trim(), 'SLOW DOWN'], { tone: 'amber', kind: 'speed' })
    case 'fail_to_yield':
      return v(['STOP FOR', 'PEDESTRIANS'], { tone: 'amber', kind: 'yield' })
    case 'crash':
      return v(['ACCIDENT AHEAD', 'SLOW DOWN'], { tone: 'amber', kind: 'hazard' })
    default:
      return null
  }
}

/** Positive messages shown between violations. The helmet rate is a demo value in mock mode. */
export function positiveMessages(boardId: string, helmetPct: number | null, demo: boolean): LedMessage[] {
  const thanks: LedMessage = { board_id: boardId, lines: ['THANK YOU FOR', 'WEARING A HELMET'], tone: 'green', kind: 'nudge' }
  if (helmetPct == null) return [thanks, { board_id: boardId, lines: ['RIDE SAFE', 'WEAR YOUR HELMET'], tone: 'green', kind: 'idle' }]
  return [
    {
      board_id: boardId,
      lines: [`${Math.round(helmetPct)}% OF RIDERS`, 'HERE WORE', 'HELMETS TODAY'],
      tone: 'green',
      kind: 'nudge',
      demo,
    },
    thanks,
  ]
}

export interface BoardMeta {
  camera_id: string
  plate: PlateDisplay | 'masked'
  photo: PhotoDisplay
  override?: 'public_sample_footage'
}

export interface BoardItem {
  msg: LedMessage
  meta?: BoardMeta
}

const PRIORITY: Record<LedKind, number> = { hazard: 5, violation: 4, speed: 3, yield: 2, nudge: 1, idle: 0 }
const MIN_MS = 2600
const ROTATE_MS = 6000
const HAZARD_MS = 20000

/**
 * Board scheduling. Urgent messages pre-empt; others wait in a short queue (oldest dropped past the
 * limit); each violation stays up for the policy's display time; between violations the board
 * rotates positive messages.
 */
export class LedController {
  private current: BoardItem
  private snapshot: LedMessage
  private shownAt = 0
  private queue: BoardItem[] = []
  private positives: () => LedMessage[]
  private posIdx = 0
  private holdMs = 8000
  private queueLimit = 3
  private hazardUntil = 0
  private listeners = new Set<() => void>()
  private onShow: ((item: BoardItem) => string | undefined) | null = null
  private onDrop: ((item: BoardItem, reason: string) => void) | null = null

  constructor(positives: () => LedMessage[]) {
    this.positives = positives
    this.current = { msg: positives()[0] }
    this.snapshot = this.current.msg
  }

  /**
   * onShow: called when an item actually goes on the board; returns its log id.
   * onDrop: called when a queued item is dropped because the queue is full.
   */
  setHooks(hooks: { onShow?: (item: BoardItem) => string | undefined; onDrop?: (item: BoardItem, reason: string) => void }) {
    this.onShow = hooks.onShow ?? null
    this.onDrop = hooks.onDrop ?? null
  }

  configure(opts: { displaySeconds: number; queueLimit: number }) {
    this.holdMs = Math.max(2, opts.displaySeconds) * 1000
    this.queueLimit = Math.max(0, Math.round(opts.queueLimit))
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }

  getSnapshot = () => this.snapshot

  /** Starts over with other friendly messages, for example when another camera is chosen. */
  restart(positives: () => LedMessage[], now: number = Date.now()) {
    this.positives = positives
    this.queue = []
    this.hazardUntil = 0
    this.posIdx = 0
    this.show({ msg: this.positives()[0] }, now)
  }

  private isPositive(item: BoardItem) {
    return item.msg.kind === 'nudge' || item.msg.kind === 'idle'
  }

  private show(item: BoardItem, now: number) {
    this.current = item
    this.shownAt = now
    if (item.msg.kind === 'hazard') this.hazardUntil = now + HAZARD_MS
    const displayId = this.isPositive(item) ? undefined : (this.onShow?.(item) ?? undefined)
    this.snapshot = displayId ? { ...item.msg, display_id: displayId } : item.msg
    this.listeners.forEach((l) => l())
  }

  private enqueue(item: BoardItem) {
    this.queue = [...this.queue, item].sort((a, b) => PRIORITY[b.msg.kind] - PRIORITY[a.msg.kind])
    while (this.queue.length > this.queueLimit) {
      // drop the oldest of the lowest priority
      let idx = this.queue.length - 1
      for (let i = this.queue.length - 1; i >= 0; i--)
        if (PRIORITY[this.queue[i].msg.kind] === PRIORITY[this.queue[this.queue.length - 1].msg.kind]) idx = i
      const [dropped] = this.queue.splice(idx, 1)
      this.onDrop?.(dropped, `Dropped: board queue full (limit ${this.queueLimit})`)
    }
  }

  push(item: BoardItem, now: number = Date.now()) {
    const cur = this.current
    if (cur.msg.kind === 'hazard' && now < this.hazardUntil && item.msg.kind !== 'hazard') return this.enqueue(item)
    if (this.isPositive(cur) || now - this.shownAt >= this.holdMs) return this.show(item, now)
    if (PRIORITY[item.msg.kind] > PRIORITY[cur.msg.kind] && now - this.shownAt >= MIN_MS) return this.show(item, now)
    this.enqueue(item)
  }

  private nextPositive(now: number) {
    const list = this.positives()
    this.posIdx = (this.posIdx + 1) % list.length
    this.show({ msg: list[this.posIdx] }, now)
  }

  /** Call about once a second. */
  tick(now: number = Date.now()) {
    const cur = this.current
    if (cur.msg.kind === 'hazard' && now < this.hazardUntil) return
    const head = this.queue[0]
    if (this.isPositive(cur)) {
      if (head) return this.show(this.queue.shift()!, now)
      if (now - this.shownAt >= ROTATE_MS) this.nextPositive(now)
      return
    }
    const elapsed = now - this.shownAt
    if (head && PRIORITY[head.msg.kind] > PRIORITY[cur.msg.kind] && elapsed >= MIN_MS) return this.show(this.queue.shift()!, now)
    if (elapsed < this.holdMs) return
    if (head) this.show(this.queue.shift()!, now)
    else this.nextPositive(now)
  }

  /** Takes a retracted display off the board (and out of the queue) at once. */
  retract(displayId: string, now: number = Date.now()) {
    this.queue = this.queue.filter((q) => q.msg.display_id !== displayId)
    if (this.snapshot.display_id === displayId) {
      const next = this.queue.shift()
      if (next) this.show(next, now)
      else this.nextPositive(now)
    }
  }

  /** Replace the board content immediately (live mode: the server decides). */
  set(m: LedMessage, now: number = Date.now()) {
    this.queue = []
    this.current = { msg: m }
    this.shownAt = now
    this.snapshot = m
    this.listeners.forEach((l) => l())
  }
}
