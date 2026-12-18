/**
 * Pictures for events, drawn from the 3D street: the wide evidence picture and the close-up of the
 * riders. They stand in for the blurred snapshots the engine would store.
 */
import type { Seat, TrazeEvent } from '../../api/types'
import { createRng, hashString } from '../../lib/rng'
import { behindBoard, project, SIM_CAMERA, type CameraModel, type Projected } from '../../lib/scene'
import { Cast, lookOf } from '../../scene3d/cast'
import { HEAD_Y, HEAD_Z } from '../../scene3d/models'
import { DAYLIGHT, StreetRenderer } from '../../scene3d/renderer'
import { Simulation, type Agent, type AgentKind } from '../../sim/simulation'
import { viewOf } from '../cctv/views'
import { blurHeads } from '../street/blur'
import { boardPhoto, CALM, ridersOf } from '../street/scenes'

const W = 1280
const H = 720
const RED = '#d9303a'
const AMBER = '#ffc629'
const BLUE = '#0b57c4'

/* -------------------------------------------------------------- renderer */

let renderer: StreetRenderer | null = null
let broken = false
const cast = new Cast()

function street3d(): StreetRenderer | null {
  if (broken) return null
  if (renderer && !renderer.lost) return renderer
  try {
    renderer = new StreetRenderer(document.createElement('canvas'))
    renderer.setLed(CALM, 0, true)
  } catch (err) {
    console.warn('Event pictures are not available:', err)
    broken = true
    return null
  }
  return renderer
}

const KEEP = 24
const done = new Map<string, HTMLCanvasElement>()

function cached(key: string, make: () => HTMLCanvasElement | null): HTMLCanvasElement | null {
  const hit = done.get(key)
  const out = hit ?? make()
  if (!out) return null
  done.delete(key)
  done.set(key, out)
  if (done.size > KEEP) done.delete(done.keys().next().value!)
  return out
}

/* --------------------------------------------------------------- moments */

interface Scene {
  agents: Agent[]
  subject: Agent
  cam: CameraModel
  time: number
}

const moments = new Map<string, { agents: Agent[]; agentId: number; time: number }>()

/** Keeps the live view as it was when an event was decided, so the evidence shows the same second. */
export function rememberMoment(eventId: string, agents: Agent[], agentId: number, time: number) {
  moments.set(eventId, { agents: structuredClone(agents), agentId, time })
  if (moments.size > 60) moments.delete(moments.keys().next().value!)
}

/* ----------------------------------------------------------------- scene */

const SPOT: Record<string, { x: number[]; y: number; dir: 1 | -1 }> = {
  'cam-01': { x: [-5.85, -2.35], y: 23, dir: 1 },
  'cam-02': { x: [-2.35], y: 60, dir: 1 },
  'cam-03': { x: [2.35], y: 27, dir: -1 },
  'cam-04': { x: [-2.35], y: 22, dir: 1 },
  'cam-05': { x: [-5.85, -2.35], y: 116, dir: 1 },
  'cam-06': { x: [-2.35], y: -38, dir: 1 },
}

const SIZE: Partial<Record<AgentKind, [number, number, number]>> = {
  two_wheeler: [1.9, 0.72, 1.05],
  bicycle: [1.75, 0.55, 1.6],
  car: [4.2, 1.76, 1.5],
  three_wheeler: [2.7, 1.4, 1.75],
  bus: [11, 2.55, 3.2],
  truck: [7.4, 2.45, 3.1],
  lcv: [7.4, 2.45, 3.1],
}

const SEATS: Seat[] = ['rider', 'pillion1', 'pillion2']
const isCrossing = (e: TrazeEvent) => e.type === 'near_miss' || e.type === 'fail_to_yield'

/** Who wears a helmet on the two-wheeler of an event. */
function helmetsOf(e: TrazeEvent): boolean[] {
  const rng = createRng(hashString(e.id))
  if (e.type === 'triple_riding') return Array.from({ length: Math.min(3, e.details.riders) }, (_, i) => i === 0)
  if (e.type === 'no_helmet') {
    const bare = SEATS.indexOf(e.details.seat)
    const n = Math.min(3, Math.max(e.details.riders_on_vehicle, bare + 1))
    return Array.from({ length: n }, (_, i) => i !== bare)
  }
  return Array.from({ length: rng.int(1, 2) }, () => true)
}

const away = (a: Agent, x: number, y: number) => Math.hypot(a.x - x, Math.max(0, Math.abs(a.y - y) - a.L / 2))

function buildScene(e: TrazeEvent): Scene {
  const hash = hashString(e.id)
  const crossing = isCrossing(e)
  const camId = !SPOT[e.camera_id] ? 'cam-01' : crossing && !['cam-01', 'cam-03', 'cam-04'].includes(e.camera_id) ? 'cam-04' : e.camera_id
  const cam = viewOf(camId)
  const spot = SPOT[camId]
  const dir = spot.dir
  const kind: AgentKind = e.vehicle?.cls ?? (e.type === 'near_miss' ? e.details.vehicle_cls : e.type === 'crash' ? 'two_wheeler' : 'car')
  const size = SIZE[kind] ?? SIZE.car!
  const x = crossing ? 2.35 * -dir : e.type === 'crash' ? 4.4 * -dir : spot.x[hash % spot.x.length]
  // at a crossing the front of the vehicle has just reached the stripes
  const y = crossing ? 18 - dir * (3.6 + size[0] / 2) : spot.y

  const sim = new Simulation({ seed: hash % 997, warmup: 26, entryY: -86, exitY: -86, polite: true })
  const id = 100 + (hash % 9000)
  const add = (what: AgentKind, ax: number, ay: number, heading: number, more: Partial<Agent> = {}): Agent => {
    const a = sim.addGuest(ax, ay)
    const [L, Wd, Hh] = SIZE[what] ?? SIZE.car!
    const base: Partial<Agent> = { guest: false, id: id + sim.agents.length * 13, kind: what, L, W: Wd, H: Hh, riders: [], heading }
    return Object.assign(a, base, more)
  }
  const person = (ax: number, ay: number, heading: number, more: Partial<Agent> = {}) => {
    const a = sim.addPedestrian(ax < 0 ? -1 : 1, 99)
    return Object.assign(a, { id: id + sim.agents.length * 13, x: ax, y: ay, heading }, more)
  }

  const facing = dir === 1 ? 0 : Math.PI
  const reach = e.type === 'crash' ? 11 : 7
  sim.agents = sim.agents.filter((a) => away(a, x, y) > reach && !(crossing && (a.kind === 'person' || away(a, x, 18) < 7)))
  const subject = add(kind, x, y, e.type === 'wrong_side' ? facing + Math.PI : facing, { id })
  const shown: Agent[] = [subject]
  if (kind === 'two_wheeler') {
    subject.riders = ridersOf(helmetsOf(e))
    subject.phone = e.type === 'phone_use'
  }
  if (crossing) {
    const waiting = e.type === 'fail_to_yield' && e.details.pedestrian_state === 'waiting'
    const p = person(waiting ? -dir * 8.3 : x - dir * 4.3, 18, (dir * Math.PI) / 2)
    if (!waiting && p.ped) p.ped.phase = 'crossing'
    shown.push(p)
  }
  if (e.type === 'crash') {
    subject.state = 'down'
    if (kind === 'two_wheeler') {
      subject.riders = []
      subject.H = 0.62
      subject.heading = facing + 0.7
    }
    const at = (dx: number, dy: number): [number, number] => [x + dx * dir, y + dy * dir]
    for (let i = 0; i < Math.min(2, Math.max(1, e.details.persons_down)); i++)
      shown.push(person(...at(-1.1 + i * 2.2, -1.8 + i * 0.5), facing + 1.9 - i * 2.6, { state: 'down', L: 1.7, W: 0.5, H: 0.34 }))
    // people who stopped to help stand on the far side, facing the fallen rider
    for (const [dx, dy] of [[-2.9, -0.4], [-2.1, 1.1], [-0.9, 1.7]]) person(...at(dx, dy), facing + Math.atan2(-1.1 - dx, -1.8 - dy), { state: 'standing' })
    const other = e.details.vehicles[1]
    if (other) add(other.cls, ...at(1.6, 5.6), facing)
  }
  // nothing stands between the camera and what the picture is about
  const boxes = shown.map((a) => ({ a, b: sim.bboxOf(a, cam)!, d: project(cam, a.x, a.y, 0.5)?.depth ?? 0 }))
  const others = sim.agents.filter((a) => {
    if (shown.includes(a) || (e.type === 'crash' && a.state !== 'moving')) return true
    const b = sim.bboxOf(a, cam)
    const d = project(cam, a.x, a.y, 0.5)?.depth ?? 0
    return !b || !boxes.some((s) => d < s.d && b[0] < s.b[2] + 60 && b[2] > s.b[0] - 60 && b[1] < s.b[3] + 60 && b[3] > s.b[1] - 60)
  })
  return { agents: others, subject, cam, time: 3 }
}

/** The second of the live view when the event was decided, or a scene built to match the event. */
function sceneOf(e: TrazeEvent): Scene {
  const m = moments.get(e.id)
  const subject = m?.agents.find((a) => a.id === m.agentId)
  if (m && subject && !behindBoard(SIM_CAMERA, subject.x, subject.y, 1)) return { agents: m.agents, subject, cam: SIM_CAMERA, time: m.time }
  return buildScene(e)
}

/* --------------------------------------------------------------- drawing */

type Box = [number, number, number, number]
const join = (a: Box, b: Box): Box => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]

function headsIn(agents: Agent[], cam: CameraModel): (Projected | null)[] {
  const out: (Projected | null)[] = []
  for (const a of agents) {
    const at = (along: number, z: number) => out.push(project(cam, a.x + Math.sin(a.heading) * along, a.y + Math.cos(a.heading) * along, z))
    if (a.kind === 'person') {
      if (a.state === 'down') at(0.73, 0.2)
      else at(0.01, 1.66)
    } else if (a.kind === 'bicycle') at(0.1, 1.61)
    else if (a.kind === 'two_wheeler') a.riders.forEach((_, i) => at(HEAD_Y[i], HEAD_Z[i]))
  }
  return out
}

function label(g: CanvasRenderingContext2D, [x1, y1, x2, y2]: Box, colour: string, text: string, below = false) {
  g.lineWidth = 7
  g.strokeStyle = 'rgb(255 255 255 / 0.85)'
  g.strokeRect(x1, y1, x2 - x1, y2 - y1)
  g.lineWidth = 4
  g.strokeStyle = colour
  g.strokeRect(x1, y1, x2 - x1, y2 - y1)
  if (!text) return
  g.font = '700 30px "Archivo Variable", sans-serif'
  const w = g.measureText(text).width + 24
  const x = Math.max(8, Math.min(W - w - 8, x1 - 2))
  const y = below ? Math.min(H - 52, y2 + 4) : Math.max(8, y1 - 46)
  g.fillStyle = colour
  g.fillRect(x, y, w, 44)
  g.fillStyle = colour === AMBER ? '#20242b' : '#fff'
  g.textBaseline = 'middle'
  g.fillText(text, x + 12, y + 23)
}

/** What is written on the picture, and its colour. */
export function labelOf(e: TrazeEvent): [string, string] {
  switch (e.type) {
    case 'overspeed':
      return [`${e.details.speed_kmh} km/h`, AMBER]
    case 'wrong_side':
      return ['Wrong side', RED]
    case 'triple_riding':
      return [`Triple riding (${e.details.riders})`, RED]
    case 'phone_use':
      return ['Phone use (experimental)', RED]
    case 'near_miss':
      return [`PET ${e.details.pet_s.toFixed(2)} s`, AMBER]
    case 'fail_to_yield':
      return ['Did not give way', AMBER]
    case 'document_expired':
      return ['Plate read', BLUE]
    case 'crash':
      return ['Possible crash', RED]
    case 'no_helmet':
      return [`No helmet: ${e.details.seat === 'rider' ? 'rider' : e.details.seat === 'pillion1' ? 'pillion 1' : 'pillion 2'}`, RED]
  }
}

const geometry = new Simulation()

/** The evidence picture, 1280 x 720. Faces are always blurred in it. */
export function widePicture(event: TrazeEvent): HTMLCanvasElement | null {
  return cached(`${event.id} wide`, () => {
    const r = street3d()
    if (!r) return null
    const { agents, subject, cam, time } = sceneOf(event)
    const near = (test: (a: Agent) => boolean) =>
      agents.filter((a) => a.kind === 'person' && test(a)).sort((a, b) => Math.hypot(a.x - subject.x, a.y - subject.y) - Math.hypot(b.x - subject.x, b.y - subject.y))
    const walker = isCrossing(event) ? near((a) => !!a.ped && a.ped.phase !== 'crowd' && a.state !== 'down')[0] : undefined
    const fallen = event.type === 'crash' ? near((a) => a.state === 'down').filter((a) => Math.hypot(a.x - subject.x, a.y - subject.y) < 6) : []

    const boxOf = (a: Agent, c: CameraModel) => geometry.bboxOf(a, c) as Box
    const around = (c: CameraModel) => [...fallen, ...(walker ? [walker] : [])].reduce((b, a) => join(b, boxOf(a, c)), boxOf(subject, c))
    const [x1, y1, x2, y2] = around(cam)
    const s = Math.min(((event.type === 'crash' ? 0.36 : 0.46) * H) / (y2 - y1), (0.6 * W) / (x2 - x1))
    const view = { ...cam, focal: cam.focal * s, cx: W / 2 + (cam.cx - (x1 + x2) / 2) * s, cy: 375 + (cam.cy - (y1 + y2) / 2) * s }

    cast.clear()
    for (const a of agents) cast.agent(a, time)
    const out = Object.assign(document.createElement('canvas'), { width: W, height: H })
    r.snap({ cam: view, time, look: DAYLIGHT, focus: [subject.x, subject.y, 0], reach: 24, actors: cast.actors, contacts: cast.contacts }, out)
    blurHeads(out, headsIn(agents, view), view.focal)

    const g = out.getContext('2d')!
    const [text, colour] = labelOf(event)
    const grow = (b: Box, by: number): Box => [b[0] - by, b[1] - by, b[2] + by, b[3] + by]
    if (walker) label(g, grow(boxOf(walker, view), 4), BLUE, 'Pedestrian')
    if (event.type === 'no_helmet' && subject.riders.length) {
      g.setLineDash([14, 10])
      g.lineWidth = 3
      g.strokeStyle = '#fff'
      const [a, b, c, d] = grow(boxOf(subject, view), 6)
      g.strokeRect(a, b, c - a, d - b)
      g.setLineDash([])
      const i = Math.max(0, subject.riders.findIndex((q) => q.seat === event.details.seat))
      const h = headsIn([subject], view)[i]
      if (h) {
        const q = (0.21 * view.focal) / h.depth
        label(g, [h.u - q, h.v - q, h.u + q, h.v + q], colour, text)
      }
    } else label(g, grow(fallen.reduce((b, a) => join(b, boxOf(a, view)), boxOf(subject, view)), 6), colour, text, !!walker)
    return out
  })
}

/** The riders from the front, as the camera on the board's pole sees them. Two-wheelers only. */
export function riderPicture(event: TrazeEvent, opts: { size: number; blurred: boolean }): HTMLCanvasElement | null {
  if (event.type === 'crash' || event.vehicle?.cls !== 'two_wheeler') return null
  return cached(`${event.id} riders ${opts.size} ${opts.blurred}`, () => {
    const r = street3d()
    if (!r) return null
    const { subject } = sceneOf(event)
    if (!subject.riders.length) return null
    return boardPhoto(r, cast, opts.size, subject.riders.map((q) => q.helmet), { blurred: opts.blurred, look: lookOf(subject) })
  })
}
