/** Dresses road users and places their parts: the step between the simulation and the renderer. */
import type { Agent } from '../sim/simulation'
import { hexToLinear, mul, place, rotation, scaling, translation, type M4 } from './math.ts'
import { HEAD_Y, HEAD_Z, SLOT, type ModelName } from './models.ts'
import type { Actor, Contact } from './renderer.ts'

/* ------------------------------------------------------------------ colours */

const SKIN = ['#8d5a3b', '#7a4a30', '#a06c48', '#6b3f29', '#95613f']
const HAIR = ['#17120f', '#1d1613', '#241a15']
const SHIRT = ['#f4f1ea', '#3f7fc4', '#e7745a', '#6fb08a', '#f0c04a', '#8d6fb8', '#cfd6dc', '#c44f6b', '#4aa3a8', '#e9d9b6']
const TROUSERS = ['#2d3a55', '#3a3d46', '#5a4a3f', '#25303f', '#6a6f78']
const SAREE: [string, string][] = [['#d6336c', '#f5c542'], ['#1f8a70', '#f2a516'], ['#7b3fa0', '#f7d774'], ['#e2571e', '#8a1c3a'], ['#2266c4', '#f0c04a'], ['#c2255c', '#2b8a3e']]
const HELMET: [string, string][] = [['#f5f6f7', '#0b57c4'], ['#d3202a', '#ffffff'], ['#0b57c4', '#ffffff'], ['#24272e', '#e3503e'], ['#ffc629', '#24272e'], ['#f5f6f7', '#d3202a'], ['#1b8f63', '#f5f6f7']]
const SCOOTER: [string, string][] = [['#d3202a', '#f5f6f7'], ['#0b57c4', '#f5f6f7'], ['#f5f6f7', '#8f98a3'], ['#24272e', '#d3202a'], ['#1b8f8a', '#f5f6f7'], ['#f0862b', '#24272e'], ['#8b95a1', '#24272e'], ['#7d2540', '#f5f6f7']]
const CAR = ['#f5f6f7', '#c7ccd3', '#d3202a', '#2b62b8', '#5d6672', '#f0e6cf', '#274a3f', '#e0722d']
const BUS: [string, string][] = [['#1a7f6b', '#f6ecd0'], ['#c9353a', '#f6ecd0'], ['#2f6fc0', '#ffffff']]
const TRUCK: [string, string][] = [['#c9803c', '#d3202a'], ['#4f8fc0', '#ffb01f'], ['#6b9a5a', '#e8641b']]
const CYCLE = ['#24272e', '#1b5fbf', '#1b8f63', '#a3262e']

const linear = new Map<string, readonly [number, number, number]>()
const rgb = (hex: string) => {
  let v = linear.get(hex)
  if (!v) linear.set(hex, (v = hexToLinear(hex)))
  return v
}

/** Repeatable pick for a road user, so it keeps its clothes from frame to frame. */
function pick<T>(list: readonly T[], id: number, salt: number): T {
  let h = Math.imul(id + 1, 0x9e3779b1) ^ Math.imul(salt + 7, 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h ^= h >>> 13
  return list[(h >>> 0) % list.length]
}

export function tint(slots: Partial<Record<keyof typeof SLOT, string>>): Float32Array {
  const out = new Float32Array(24).fill(1)
  for (const [k, hex] of Object.entries(slots)) out.set(rgb(hex), (SLOT[k as keyof typeof SLOT] - 1) * 3)
  return out
}

/* -------------------------------------------------------------------- stage */

export interface Person {
  shirt: string
  trousers: string
  skin: string
  hair: string
  accent: string
  /** Long hair, plaited. */
  long: boolean
  kurta: boolean
}

export interface SeatLook {
  person: Person
  /** 1 wears the helmet, 0 does not; in between it is on its way down onto the head. */
  helmet: number
  helmetColour: [string, string]
  /** 0..1, how far this person has climbed on. */
  on: number
}

export interface BikeLook {
  paint: [string, string]
  seats: SeatLook[]
  /** The rider holds a phone to the ear. */
  phone?: boolean
}

/** How a simulated two-wheeler and its riders look. Colours follow its id, so they are stable. */
export function lookOf(a: Agent): BikeLook {
  return {
    paint: pick(SCOOTER, a.id, 2),
    phone: a.phone,
    seats: a.riders.map((r, i) => ({
      person: personOf(a.id * 7 + i, i),
      helmet: r.helmet ? 1 : 0,
      helmetColour: pick(HELMET, a.id * 3 + i, 4),
      on: 1,
    })),
  }
}

/** The three people of the front page, used again in the pictures further down. */
export const LEADS: Person[] = [
  { shirt: '#f6f3ec', trousers: '#2d3a55', skin: '#8d5a3b', hair: '#17120f', accent: '#d3202a', long: false, kurta: false },
  { shirt: '#d6336c', trousers: '#f4f1ea', skin: '#95613f', hair: '#17120f', accent: '#f5c542', long: true, kurta: true },
  { shirt: '#14906a', trousers: '#3a3d46', skin: '#7a4a30', hair: '#17120f', accent: '#f5c542', long: false, kurta: false },
]
export const LEAD_HELMETS: [string, string][] = [['#f7f8f9', '#d3202a'], ['#ffc629', '#24272e'], ['#d3202a', '#ffffff']]

/** Collects what is drawn in a frame. Reused between frames. */
export class Cast {
  actors: Actor[] = []
  contacts: Contact[] = []

  clear() {
    this.actors.length = 0
    this.contacts.length = 0
  }

  add(model: ModelName, m: M4, t: Float32Array) {
    this.actors.push({ model, m, tint: t })
  }

  contact(x: number, y: number, heading: number, w: number, l: number, alpha: number, z = 0.022) {
    this.contacts.push({ m: mul(place(x, y, z, heading), scaling(w / 2, l / 2, 1)), alpha })
  }

  /** A two-wheeler and the people on it. `tilt` lays it on its side after a fall. */
  bike(x: number, y: number, heading: number, look: BikeLook, opts: { tilt?: number; lookUp?: number; bob?: number } = {}) {
    const tilt = opts.tilt ?? 0
    const base = tilt ? place(x, y, 0.16 * Math.min(1, tilt), heading, tilt) : place(x, y, 0, heading)
    this.add('scooter', base, paintOf(look.paint))
    look.seats.forEach((s, i) => {
      if (s.on <= 0.01) return
      const seat = Math.min(i, 2) as 0 | 1 | 2
      const t = personTint(s.person, s.helmetColour)
      const rise = (1 - s.on) * 0.5
      const body = rise > 0 ? mul(base, mul(translation((1 - s.on) * 0.25, 0, rise), scaling(s.on, s.on, s.on))) : base
      const model: ModelName = seat === 0 ? (look.phone ? 'riderPhone' : 'rider') : seat === 2 ? 'third' : s.person.kurta ? 'pillionKurta' : 'pillion'
      this.add(model, body, t)
      const up = (opts.lookUp ?? 0) * (seat === 0 ? 1 : 0.8)
      const turn = seat === 0 ? 0 : seat === 1 ? 0.16 : -0.14
      let head = mul(body, translation(seat === 0 ? 0 : turn * 0.25, HEAD_Y[seat], HEAD_Z[seat] + (opts.bob ?? 0)))
      if (turn) head = mul(head, rotation('z', turn))
      if (up) head = mul(head, rotation('x', up))
      this.head(head, s.person, s.helmet, t)
    })
  }

  /** Head at the origin of `m`, with the helmet on, off or on its way. */
  head(m: M4, p: Person, helmet: number, t: Float32Array) {
    this.add(p.long ? 'headLong' : 'head', m, t)
    if (helmet > 0.01) {
      const away = 1 - helmet
      const grow = Math.min(1, helmet * 2.5)
      this.add('helmet', away > 0.001 ? mul(m, mul(translation(0, 0, away * 0.42), scaling(grow, grow, grow))) : m, t)
    }
  }

  /** Someone on foot. `stride` is the phase of the walk; `swing` 0 stands still. */
  walker(x: number, y: number, z: number, heading: number, p: Person, opts: { stride?: number; swing?: number; scale?: number; saree?: boolean } = {}) {
    const k = opts.scale ?? 1
    const s = Math.sin(opts.stride ?? 0) * (opts.swing ?? 0)
    const bob = Math.abs(Math.cos(opts.stride ?? 0)) * 0.025 * (opts.swing ?? 0)
    const base = place(x, y, z + bob * k, heading, 0, k)
    const t = personTint(p)
    if (opts.saree) this.add('saree', mul(base, rotation('y', s * 0.03)), t)
    else {
      this.add('walker', base, t)
      for (const side of [-1, 1]) this.add('leg', mul(base, mul(translation(side * 0.085, 0, 0.84), rotation('x', side * s * 0.55))), t)
    }
    for (const side of [-1, 1]) this.add('arm', mul(base, mul(mul(translation(side * 0.215, 0, 1.36), scaling(side, 1, 1)), rotation('x', -side * s * 0.5))), t)
    this.add(p.long ? 'headLong' : 'head', mul(base, translation(0, 0.01, 1.585)), t)
    this.contact(x, y, heading, 0.62 * k, 0.62 * k, 0.42, z + 0.02)
  }

  /** Someone lying on the road after a fall. */
  fallen(x: number, y: number, heading: number, p: Person, helmet: [string, string]) {
    const base = mul(mul(place(x, y, 0.16, heading), rotation('x', -Math.PI / 2 + 0.04)), translation(0, 0, -0.85))
    const t = personTint(p, helmet)
    this.add('walker', base, t)
    this.add('leg', mul(base, mul(translation(-0.09, 0, 0.84), rotation('x', 0.35))), t)
    this.add('leg', mul(base, mul(translation(0.09, 0, 0.84), rotation('x', 0.02))), t)
    this.add('arm', mul(base, mul(translation(-0.215, 0, 1.36), mul(scaling(-1, 1, 1), rotation('y', -0.9)))), t)
    this.add('arm', mul(base, mul(translation(0.215, 0, 1.36), rotation('y', -1.4))), t)
    const head = mul(base, translation(0, 0.01, 1.585))
    this.add('head', head, t)
    this.add('helmet', head, t)
    this.contact(x, y, heading, 0.9, 1.9, 0.42)
  }

  /** Children playing cricket on the open ground beside the road. */
  cricket(time: number) {
    const kid = (x: number, y: number, heading: number, id: number, run = 0) => {
      const p = personOf(700 + id, 0)
      this.walker(x, y, -0.02, heading, p, { scale: 0.8, stride: time * 9 + id, swing: run })
    }
    // the batter waits, the bowler runs in, one fielder chases
    kid(-24.6, 46.4, 2.6, 1)
    const t = (time % 7) / 7
    const run = Math.min(1, t * 3.2)
    kid(-20.2 - 0.9 * run, 26.5 + 6 * run, -0.28, 2, run < 1 ? 0.9 : 0)
    kid(-25.4, 49.6, 2.8, 3)
    const a = time * 0.42
    kid(-32 + Math.cos(a) * 3.2, 38 + Math.sin(a) * 2.4, -a, 4, 0.8)
    kid(-17.6, 43, -1.3, 5)
    kid(-29.5, 31, 0.7, 6)
  }

  /* ------------------------------------------------------------- simulation */

  /** Draws one simulated road user. Colours follow its id, so they are stable. */
  agent(a: Agent, time: number) {
    const id = a.id
    if (a.kind === 'person') {
      const p = personOf(id, 1)
      if (a.state === 'down') return this.fallen(a.x, a.y, a.heading, p, pick(HELMET, id, 3))
      const walking = a.state === 'moving' && a.ped?.phase !== 'waiting'
      const saree = p.long && pick([0, 1, 1], id, 12) === 1
      const z = Math.abs(a.x) > 7.7 && (a.y < 15.2 || a.y > 20.8) ? 0.15 : 0.02
      return this.walker(a.x, a.y, z, a.heading, p, { stride: time * 5.4 + id, swing: walking ? 1 : 0, saree })
    }
    this.contact(a.x, a.y, a.heading, a.W * 1.25, a.L * 1.06, a.state === 'down' ? 0.45 : 0.62)
    if (a.kind === 'two_wheeler') {
      const down = a.state === 'down'
      return this.bike(a.x, a.y, a.heading, lookOf(a), { tilt: down ? 1.32 : a.state === 'crashing' ? 0.5 : 0 })
    }
    const base = place(a.x, a.y, 0, a.heading)
    if (a.kind === 'bicycle') {
      const p = personOf(id, 5)
      const t = personTint(p)
      t.set(rgb(pick(CYCLE, id, 6)), (SLOT.paint - 1) * 3)
      this.add('bicycle', base, t)
      this.add('cyclist', base, t)
      return this.add('head', mul(base, translation(0, 0.1, 1.61)), t)
    }
    if (a.kind === 'three_wheeler') return this.add('auto', base, AUTO)
    if (a.kind === 'bus') return this.add('bus', base, paintOf(pick(BUS, id, 7)))
    if (a.kind === 'truck' || a.kind === 'lcv') return this.add('truck', base, paintOf(pick(TRUCK, id, 8)))
    this.add('car', base, carOf(pick(CAR, id, 9)))
  }
}

/* ------------------------------------------------------------------ outfits */

const paints = new Map<string, Float32Array>()
function paintOf([paint, accent]: [string, string]): Float32Array {
  const key = paint + accent
  let t = paints.get(key)
  if (!t) paints.set(key, (t = tint({ paint, accent })))
  return t
}
const carOf = (paint: string) => paintOf([paint, paint])
const AUTO = tint({ paint: '#ffc21c', accent: '#24402f' })

const people = new Map<string, Float32Array>()
function personTint(p: Person, helmet?: [string, string]): Float32Array {
  const key = `${p.shirt}${p.trousers}${p.skin}${p.accent}${helmet?.join('') ?? ''}`
  let t = people.get(key)
  if (!t) {
    t = tint({ shirt: p.shirt, trousers: p.trousers, skin: p.skin, hair: p.hair, helmet: helmet?.[0] ?? '#f5f6f7', accent: helmet?.[1] ?? p.accent })
    people.set(key, t)
  }
  return t
}

const seen = new Map<number, Person>()
export function personOf(id: number, role: number): Person {
  const key = id * 16 + role
  let p = seen.get(key)
  if (p) return p
  const long = pick([true, false, false, true, false], id, 20 + role) && role !== 0 && role !== 5
  const saree = pick(SAREE, id, 21)
  p = {
    shirt: long ? saree[0] : pick(SHIRT, id, 22 + role),
    trousers: long ? pick(['#f4f1ea', '#3a3d46', '#7b3fa0', '#1f8a70'], id, 23) : pick(TROUSERS, id, 24 + role),
    skin: pick(SKIN, id, 25 + role),
    hair: pick(HAIR, id, 26),
    accent: saree[1],
    long,
    kurta: long,
  }
  if (seen.size > 600) seen.clear()
  seen.set(key, p)
  return p
}
