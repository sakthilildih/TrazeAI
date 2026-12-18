/** Set pieces on the drawn street, shared by the project page's pictures and the evidence. */
import { BOARD, project, type CameraModel } from '../../lib/scene'
import { LEADS, LEAD_HELMETS, type BikeLook, type Cast } from '../../scene3d/cast'
import { lookAt, place, type M4 } from '../../scene3d/math'
import { HEAD_Y, HEAD_Z } from '../../scene3d/models'
import { DAYLIGHT, type StreetRenderer } from '../../scene3d/renderer'
import { Simulation, type Agent } from '../../sim/simulation'
import type { LedContent } from '../led/matrix'
import { blurHeads } from './blur'

export const CALM: LedContent = { lines: ['HELMET ON', 'RIDE SAFE'], tone: 'green', kind: 'nudge' }

export interface Bike {
  x: number
  y: number
  helmets: boolean[]
  speed?: number
}

export const ridersOf = (helmets: boolean[]): Agent['riders'] =>
  helmets.map((helmet, i) => ({
    seat: (['rider', 'pillion1', 'pillion2'] as const)[i],
    helmet,
    helmetColor: '#fff',
    votesHelmet: helmet ? 12 : 0,
    votesNone: helmet ? 0 : 12,
    decided: helmet ? 'helmet' : 'no_helmet',
  }))

/** A quiet moment on the street with one chosen bike in it. */
export function moment(bike: Bike, seed = 19, warmup = 26, closedLanes = [0]) {
  const sim = new Simulation({ seed, warmup, entryY: -86, exitY: -86, closedLanes, polite: true })
  const rider = sim.addGuest(bike.x, bike.y)
  rider.riders = ridersOf(bike.helmets)
  rider.flags = new Set(bike.helmets.length > 2 ? ['triple_riding'] : bike.helmets.includes(false) ? ['no_helmet'] : ['compliant'])
  rider.measuredKmh = bike.speed ?? null
  return { sim, rider }
}

const leadLook = (helmets: boolean[]): BikeLook => ({
  paint: ['#0b57c4', '#f7f8f9'],
  seats: helmets.map((h, i) => ({ person: LEADS[i], helmet: h ? 1 : 0, helmetColour: LEAD_HELMETS[i], on: 1 })),
})

/** Puts the traffic and the chosen bike on the stage. Returns where its number plate goes. */
export function fill(cast: Cast, sim: Simulation, rider: Agent | null, bike?: Bike, look?: BikeLook): M4 | null {
  cast.clear()
  for (const a of sim.agents) if (!a.guest) cast.agent(a, 3)
  cast.cricket(3)
  if (!rider || !bike) return null
  cast.contact(rider.x, rider.y, 0, 0.9, 2, 0.62)
  cast.bike(rider.x, rider.y, 0, look ?? leadLook(bike.helmets))
  return place(rider.x, rider.y, 0, 0)
}

export const headsOf = (cam: CameraModel, x: number, y: number, n: number) => [0, 1, 2].slice(0, n).map((i) => project(cam, x, y + HEAD_Y[i], HEAD_Z[i]))

/** The rider's photo from the camera on the board's pole. */
export function boardPhoto(r: StreetRenderer, cast: Cast, size: number, helmets: boolean[], opts: { blurred?: boolean; wide?: number; look?: BikeLook } = {}) {
  const bike = { x: -5.85, y: 13.1, helmets }
  const { sim, rider } = moment(bike)
  for (const a of sim.agents) if (!a.guest && Math.abs(a.y - 13) < 7 && a.x < 0) a.y += 60
  const plateAt = fill(cast, sim, rider, bike, opts.look)
  const n = helmets.length
  const w = Math.round(size * (opts.wide ?? 1))
  // three people are seen from further to the side, so that every head shows
  const cam = lookAt([n > 2 ? -10.8 : -8.2, BOARD.y - 1.2, 3.4], [-5.85, 13.1 - (n - 1) * 0.14, 1.16], (980 - n * 40) * (size / 184), w / 2, size / 2)
  const out = Object.assign(document.createElement('canvas'), { width: w, height: size })
  r.snap({ cam, time: 3, look: DAYLIGHT, focus: [-5.85, 13, 0], reach: 8, actors: cast.actors, contacts: cast.contacts }, out, plateAt)
  if (opts.blurred ?? true) blurHeads(out, headsOf(cam, -5.85, 13.1, n), cam.focal)
  return out
}
