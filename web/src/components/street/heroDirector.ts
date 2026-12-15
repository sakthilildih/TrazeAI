/**
 * Runs the front-page scene: one rider the visitor controls, the traffic around them, the LED
 * board's answer, and the camera move from street level up to the CCTV pole.
 */
import type { LedContent } from '../led/matrix'
import { BOARD, project, SIM_CAMERA, type CameraModel } from '../../lib/scene'
import { Simulation, type Agent } from '../../sim/simulation'
import { Cast, LEADS, LEAD_HELMETS, type BikeLook } from '../../scene3d/cast'
import { clamp, coverFit, lerp, lookAt, place, smooth, span, type M4 } from '../../scene3d/math'
import { HEAD_Y, HEAD_Z } from '../../scene3d/models'
import { DAYLIGHT, mixLook, POSTER, type Shot, type StreetRenderer } from '../../scene3d/renderer'
import { blurHeads } from './blur'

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
    // The last 9 m, braking from about 30 km/h. From any further back, the pole of the CCTV camera
    // would stand in front of the headline.
    const v = 8
    this.motion = still ? { kind: 'stopped' } : { kind: 'ride', t: 0, from: STOP_Y - 9, v, a: (v * v) / 18 }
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
      seats: LEADS.map((person, i) => ({ person, helmet: this.helmet[i], helmetColour: LEAD_HELMETS[i], on: this.on[i] })),
    }
  }

  private gather(withRider = true): M4 {
    const { cast, rider } = this
    cast.clear()
    for (const a of this.sim.agents) if (!a.guest) cast.agent(a, this.time)
    cast.cricket(this.time)
    if (withRider) {
      const idle = this.motion.kind === 'stopped' ? Math.sin(this.time * 2.1) * 0.004 : 0
      cast.contact(rider.x, rider.y, 0, 0.9, 2, 0.62)
      cast.bike(rider.x, rider.y, 0, this.look(), { lookUp: 0.24, bob: idle })
    }
    return place(rider.x, rider.y, 0, 0)
  }

  /** Street-level view behind the rider, or the CCTV view, or anywhere between (p from 0 to 1). */
  view(p: number, W: number, H: number): CameraModel {
    const tall = H >= W
    const street = tall ? this.streetTall(W, H) : this.streetWide(W, H)
    if (p <= 0) return street
    const pole = tall ? this.poleTall(W, H) : this.poleWide(W, H)
    const k = smooth(p)
    return {
      x: lerp(street.x, pole.x, k),
      y: lerp(street.y, pole.y, k),
      z: lerp(street.z, pole.z, smooth(clamp(p * 1.15))),
      yawDeg: lerp(0, pole.yawDeg, k),
      pitchDeg: lerp(0, pole.pitchDeg, smooth(clamp(p * 1.05))),
      focal: lerp(street.focal, pole.focal, k),
      cx: lerp(street.cx, pole.cx, k),
      cy: lerp(street.cy, pole.cy, k),
    }
  }

  private streetWide(W: number, H: number): CameraModel {
    const s = Math.min(W / 1440, H / 900)
    return { x: -6.9, y: this.rider.y - 6.5, z: 1.68, yawDeg: 0, pitchDeg: 0, focal: 1050 * s, cx: W * 0.62, cy: H * 0.645 }
  }

  private poleWide(W: number, H: number): CameraModel {
    const fit = coverFit(W, H, 0.5, 0.5)
    // moved sideways so the rider stays clear of the controls in the bottom-left corner
    return { ...SIM_CAMERA, focal: SIM_CAMERA.focal * fit.s, cx: fit.ox + SIM_CAMERA.cx * fit.s + Math.min(W * 0.14, 210), cy: fit.oy + SIM_CAMERA.cy * fit.s }
  }

  /*
   * On a portrait screen the board and the rider have to fit between the header and the controls.
   * Both views are framed from that free space: at scale 1 the board and rider together are 512 px
   * tall from the street, and 530 by 860 px of the CCTV frame from the pole.
   */
  private streetTall(W: number, H: number): CameraModel {
    const free = H - 84 - (W < 640 ? 250 : 150)
    const s = Math.min(W / 390, free / 512)
    return { x: -5.9, y: this.rider.y - 6.05, z: 1.7, yawDeg: 0, pitchDeg: 0, focal: 661 * s, cx: W / 2 - 66 * s, cy: 84 + (free - 512 * s) / 2 + 308 * s }
  }

  private poleTall(W: number, H: number): CameraModel {
    const free = H - 76 - (W < 640 ? 356 : 300)
    const s = Math.min(W / 570, free / 880)
    return { ...SIM_CAMERA, focal: SIM_CAMERA.focal * s, cx: W / 2 + (SIM_CAMERA.cx - 785) * s, cy: 76 + free / 2 + (SIM_CAMERA.cy - 580) * s }
  }

  /** Photo of the rider from the camera on the board's own pole, with faces blurred. */
  private takePhoto(r: StreetRenderer): HTMLCanvasElement {
    const size = 184
    this.photo ??= Object.assign(document.createElement('canvas'), { width: size, height: size })
    const n = this.ride.people
    const cam = lookAt([-8.2, BOARD.y - 1.2, 3.4], [RIDER_X, this.rider.y - (n - 1) * 0.14, 1.16], 980 - n * 40, size / 2, size / 2)
    const plateAt = this.gather()
    r.snap({ cam, time: this.time, look: DAYLIGHT, focus: [RIDER_X, this.rider.y, 0], reach: 8, actors: this.cast.actors, contacts: this.cast.contacts }, this.photo, plateAt)
    const heads = [0, 1, 2].slice(0, n).map((i) => project(cam, RIDER_X, this.rider.y + HEAD_Y[i], HEAD_Z[i]))
    blurHeads(this.photo, heads, cam.focal)
    return this.photo
  }

  draw(r: StreetRenderer, p: number, W: number, H: number, dpr: number, still: boolean, cam = this.view(p, W, H)): CameraModel {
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
    // the first message is already lit when the page opens
    r.setLed(m, this.time, still || !this.board)
    this.board = m
    this.onBoard?.(m)
  }
}
