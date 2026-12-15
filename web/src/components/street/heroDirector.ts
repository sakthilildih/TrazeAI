/**
 * Runs the front-page scene: one rider the visitor controls, the traffic around them, the LED
 * board's answer, and the camera move from street level up to the CCTV pole.
 */
import type { LedContent } from '../led/matrix'
import { BOARD, SIM_CAMERA, type CameraModel } from '../../lib/scene'
import { Simulation, type Agent } from '../../sim/simulation'
import { Cast, type BikeLook, type Person } from '../../scene3d/cast'
import { clamp, coverFit, lerp, lookAt, place, smooth, span, type M4 } from '../../scene3d/math'
import { DAYLIGHT, mixLook, POSTER, type Shot, type StreetRenderer } from '../../scene3d/renderer'

export type People = 1 | 2 | 3
export const SPEEDS = [30, 40, 55] as const
export type Speed = (typeof SPEEDS)[number]
export const LIMIT = 40

export interface Ride {
  helmet: boolean
  people: People
  speed: Speed
}

const RIDER_X = -5.85
const STOP_Y = 13.1
const BRAKE = 4.2

const PEOPLE: Person[] = [
  { shirt: '#f6f3ec', trousers: '#2d3a55', skin: '#8d5a3b', hair: '#17120f', accent: '#d3202a', long: false, kurta: false },
  { shirt: '#d6336c', trousers: '#f4f1ea', skin: '#95613f', hair: '#17120f', accent: '#f5c542', long: true, kurta: true },
  { shirt: '#14906a', trousers: '#3a3d46', skin: '#7a4a30', hair: '#17120f', accent: '#f5c542', long: false, kurta: false },
]
const HELMETS: [string, string][] = [['#f7f8f9', '#d3202a'], ['#ffc629', '#24272e'], ['#d3202a', '#ffffff']]
const PLATE = 'TN 74 •• 3597'

/** What the board says about a ride. The worst thing wins, as in the control room. */
export function boardFor(ride: Ride, turn = 0): LedContent {
  if (ride.people === 3) return { lines: ['VIOLATION', 'TRIPLE RIDING', PLATE], tone: 'red', kind: 'violation' }
  if (!ride.helmet) return { lines: ['VIOLATION', 'NO HELMET', PLATE], tone: 'red', kind: 'violation' }
  if (ride.speed > LIMIT) return { lines: [`SPEED ${ride.speed}`, 'SLOW DOWN'], tone: 'amber', kind: 'speed', speedLimit: LIMIT }
  return turn % 2
    ? { lines: ['HELMET ON', 'RIDE SAFE'], tamil: ['தலைக்கவசம்', 'உயிர்க்கவசம்'], tone: 'green', kind: 'nudge' }
    : { lines: ['THANK YOU', 'FOR WEARING', 'A HELMET'], tone: 'green', kind: 'nudge' }
}

type Motion =
  | { kind: 'stopped' }
  | { kind: 'rewind'; t: number; from: number; to: number }
  | { kind: 'ride'; t: number; from: number; v: number; a: number }

export class HeroDirector {
  readonly sim: Simulation
  readonly cast = new Cast()
  ride: Ride = { helmet: true, people: 1, speed: 40 }
  private rider: Agent
  private motion: Motion
  private helmet = [1, 1, 1]
  private on = [1, 0, 0]
  private board: LedContent | null = null
  private boardDue = 0
  private boardTurn = 0
  private turnAt = 0
  private time = 0
  private photo: HTMLCanvasElement | null = null
  private photoStale = false
  /** Called with the message whenever the board changes. */
  onBoard: ((m: LedContent) => void) | null = null

  constructor(still: boolean) {
    this.sim = new Simulation({ seed: 19, warmup: 26, entryY: -86, exitY: -86, closedLanes: [0], polite: true })
    this.rider = this.sim.addGuest(RIDER_X, STOP_Y)
    this.sim.addPedestrian(-1, still ? 0 : 0.3)
    // arrive braking from 40 km/h
    const v = 40 / 3.6
    this.motion = still ? { kind: 'stopped' } : { kind: 'ride', t: 0, from: STOP_Y - 17, v, a: (v * v) / 34 }
    if (still) for (let i = 0; i < 60; i++) this.sim.step(0.05)
    this.dress()
  }

  /** Applies a choice. Changing the speed rides the last stretch again at that speed. */
  set(next: Ride, still: boolean) {
    const faster = next.speed !== this.ride.speed
    this.ride = next
    this.dress()
    this.boardTurn = 0
    if (faster && !still) {
      const v = next.speed / 3.6
      const total = 4.4
      const dist = v * total - (v * v) / (2 * BRAKE)
      this.motion = { kind: 'rewind', t: 0, from: this.rider.y, to: STOP_Y - dist }
      this.boardDue = Infinity
    } else this.boardDue = this.time + (still ? 0 : 0.45)
  }

  private dress() {
    const { helmet, people } = this.ride
    const seats = ['rider', 'pillion1', 'pillion2'] as const
    this.rider.riders = seats.slice(0, people).map((seat) => ({ seat, helmet, helmetColor: '#fff', votesHelmet: helmet ? 12 : 0, votesNone: helmet ? 0 : 12, decided: helmet ? 'helmet' : 'no_helmet' }))
    this.rider.flags = new Set(people === 3 ? ['triple_riding', ...(helmet ? [] : (['no_helmet'] as const))] : helmet ? ['compliant'] : ['no_helmet'])
  }

  step(dt: number, still: boolean) {
    this.time += dt
    if (!still) this.sim.step(dt)
    const m = this.motion
    if (m.kind === 'rewind') {
      m.t += dt
      const k = smooth(m.t / 0.75)
      this.rider.y = lerp(m.from, m.to, k)
      if (k >= 1) this.motion = { kind: 'ride', t: 0, from: m.to, v: this.ride.speed / 3.6, a: BRAKE }
    } else if (m.kind === 'ride') {
      m.t += dt
      const cruise = Math.max(0, (STOP_Y - m.from - (m.v * m.v) / (2 * m.a)) / m.v)
      const tau = clamp(m.t - cruise, 0, m.v / m.a)
      this.rider.y = m.from + m.v * Math.min(m.t, cruise) + m.v * tau - (m.a * tau * tau) / 2
      this.rider.speed = m.v - m.a * tau
      this.rider.measuredKmh = this.rider.speed * 3.6
      if (this.boardDue === Infinity && m.t > 1.1) this.boardDue = this.time
      if (m.t >= cruise + m.v / m.a) {
        this.motion = { kind: 'stopped' }
        this.rider.speed = 0
        this.rider.measuredKmh = null
      }
    }
    // helmets drop on, people climb on
    for (let i = 0; i < 3; i++) {
      const h = this.ride.helmet ? 1 : 0
      const o = i < this.ride.people ? 1 : 0
      const rate = still ? 1 : 1 - Math.exp(-dt * 11)
      this.helmet[i] = Math.abs(h - this.helmet[i]) < 0.004 ? h : lerp(this.helmet[i], h, rate)
      this.on[i] = Math.abs(o - this.on[i]) < 0.004 ? o : lerp(this.on[i], o, rate)
    }
  }

  private look(): BikeLook {
    return {
      paint: ['#0b57c4', '#f7f8f9'],
      seats: PEOPLE.map((person, i) => ({ person, helmet: this.helmet[i], helmetColour: HELMETS[i], on: this.on[i] })),
    }
  }

  private gather(withRider = true): M4 {
    const { cast, rider } = this
    cast.clear()
    for (const a of this.sim.agents) if (!a.guest) cast.agent(a, this.time)
    if (withRider) {
      const idle = this.motion.kind === 'stopped' ? Math.sin(this.time * 2.1) * 0.004 : 0
      cast.contact(rider.x, rider.y, 0, 0.9, 2, 0.62)
      cast.bike(rider.x, rider.y, 0, this.look(), { lookUp: 0.24, bob: idle })
    }
    return place(rider.x, rider.y, 0, 0)
  }

  /** Street-level view behind the rider, or the CCTV view, or anywhere between (p from 0 to 1). */
  view(p: number, W: number, H: number): CameraModel {
    const tall = H > W * 1.05
    const s = tall ? W / 430 : Math.min(W / 1440, H / 900)
    const y = this.rider.y - 6.25
    const street: CameraModel = tall
      ? { x: -5.6, y: y - 1.6, z: 1.9, yawDeg: 0, pitchDeg: 0, focal: 560 * s, cx: W * 0.5, cy: H * 0.66 }
      : { x: -6.9, y, z: 1.85, yawDeg: 0, pitchDeg: 0, focal: 1050 * s, cx: W * 0.62, cy: H * 0.615 }
    if (p <= 0) return street
    const fit = coverFit(W, H, tall ? 0.36 : 0.5, 0.5)
    const c = SIM_CAMERA
    const k = smooth(p)
    const up = smooth(clamp(p * 1.15))
    return {
      x: lerp(street.x, c.x, k),
      y: lerp(street.y, c.y, k),
      z: lerp(street.z, c.z, up),
      yawDeg: lerp(0, c.yawDeg, k),
      pitchDeg: lerp(0, c.pitchDeg, smooth(clamp(p * 1.05))),
      focal: lerp(street.focal, c.focal * fit.s, k),
      cx: lerp(street.cx, fit.ox + c.cx * fit.s, k),
      cy: lerp(street.cy, fit.oy + c.cy * fit.s, k),
    }
  }

  /** Photo of the rider from the camera on the board's own pole, with faces blurred. */
  private takePhoto(r: StreetRenderer): HTMLCanvasElement {
    const size = 184
    this.photo ??= Object.assign(document.createElement('canvas'), { width: size, height: size })
    const n = this.ride.people
    const cam = lookAt([-8.2, BOARD.y - 1.2, 3.4], [RIDER_X, this.rider.y - (n - 1) * 0.16, 1.12], 720 - n * 22, size / 2, size / 2)
    const plateAt = this.gather()
    r.snap({ cam, time: this.time, look: DAYLIGHT, focus: [RIDER_X, this.rider.y, 0], reach: 8, actors: this.cast.actors, contacts: this.cast.contacts }, this.photo, plateAt)
    return this.photo
  }

  draw(r: StreetRenderer, p: number, W: number, H: number, dpr: number, still: boolean): CameraModel {
    // the board's message, its photo and the wipe between messages
    if (this.boardDue <= this.time) {
      this.boardDue = this.motion.kind === 'stopped' || still ? Infinity : this.time + 0.2
      this.refreshBoard(r, still)
    }
    if (this.photoStale && this.motion.kind === 'stopped') {
      this.photoStale = false
      this.refreshBoard(r, still)
    }
    const calm = this.board?.kind === 'nudge' && this.motion.kind === 'stopped' && !still
    if (calm && this.time - this.turnAt > 5.5) {
      this.boardTurn++
      this.refreshBoard(r, still)
    }
    const plateAt = this.gather()
    const cam = this.view(p, W, H)
    const shot: Shot = {
      cam,
      width: W,
      height: H,
      dpr,
      time: this.time,
      look: mixLook(POSTER, DAYLIGHT, smooth(span(p, 0.25, 0.95))),
      focus: [lerp(-2, 0, p), cam.y + lerp(20, 36, p), 0],
      reach: lerp(28, 42, p),
      actors: this.cast.actors,
      contacts: this.cast.contacts,
    }
    r.draw(shot, plateAt)
    return cam
  }

  private refreshBoard(r: StreetRenderer, still: boolean) {
    const moving = this.motion.kind !== 'stopped'
    let m = boardFor(this.ride, this.boardTurn)
    if (m.kind === 'violation') {
      // a photo is only taken once the rider is in front of the camera
      if (moving) this.photoStale = true
      else m = { ...m, photo: this.takePhoto(r) }
    }
    this.turnAt = this.time
    this.board = m
    r.setLed(m, this.time, still)
    this.onBoard?.(m)
  }
}
