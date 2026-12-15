/**
 * Draws the pictures used on the project page from the 3D street, so every picture shows the same
 * place and the same people. Development only: it is not part of the build.
 *
 *   npm run stills          starts the small server that saves the files
 *   open /stills.html?save  draws every picture and saves it to src/assets/stills
 */
import { blurHeads } from '../components/street/blur'
import { boardFor, HeroDirector } from '../components/street/heroDirector'
import type { LedContent } from '../components/led/matrix'
import { BOARD, project, SIM_CAMERA, type CameraModel } from '../lib/scene'
import { Cast, LEADS, LEAD_HELMETS, personOf } from '../scene3d/cast'
import { hexToLinear, lookAt, place, type M4, type V3 } from '../scene3d/math'
import { HEAD_Y, HEAD_Z } from '../scene3d/models'
import { DAYLIGHT, POSTER, StreetRenderer, type Look } from '../scene3d/renderer'
import { drawOverlay } from '../sim/render'
import { Simulation, type Agent } from '../sim/simulation'

/** Low sun, for the picture of the crash response. */
const EVENING: Look = {
  ...DAYLIGHT,
  skyTop: hexToLinear('#4a5a86'),
  skyLow: hexToLinear('#f0b483'),
  fogK: 0.005,
  sunCol: [0.98, 0.6, 0.34],
  ambUp: [0.26, 0.3, 0.44],
  ambDn: [0.2, 0.17, 0.18],
}

const PICTURE_SERVER = 'http://127.0.0.1:5199'
const params = new URLSearchParams(location.search)
const only = params.get('only')

await document.fonts.ready
await Promise.all(['800 20px "Archivo Variable"', '700 20px "Archivo Variable"', '620 20px "Archivo Variable"'].map((f) => document.fonts.load(f)))

const gl = document.querySelector<HTMLCanvasElement>('#gl')!
const r = new StreetRenderer(gl)
const cast = new Cast()

interface Bike {
  x: number
  y: number
  helmets: boolean[]
  speed?: number
}

/** A quiet moment on the street with one chosen bike in it. */
function moment(bike: Bike, seed = 19, warmup = 26) {
  const sim = new Simulation({ seed, warmup, entryY: -86, exitY: -86, closedLanes: [0], polite: true })
  const rider = sim.addGuest(bike.x, bike.y)
  const seats = ['rider', 'pillion1', 'pillion2'] as const
  rider.riders = bike.helmets.map((helmet, i) => ({ seat: seats[i], helmet, helmetColor: '#fff', votesHelmet: helmet ? 12 : 0, votesNone: helmet ? 0 : 12, decided: helmet ? 'helmet' : 'no_helmet' }))
  rider.flags = new Set(bike.helmets.length > 2 ? ['triple_riding'] : bike.helmets.includes(false) ? ['no_helmet'] : ['compliant'])
  rider.measuredKmh = bike.speed ?? null
  return { sim, rider }
}

const SIZE = { car: [4.2, 1.76, 1.5], three_wheeler: [2.7, 1.4, 1.75], bus: [11, 2.55, 3.2], two_wheeler: [1.9, 0.72, 1.05] } as const

/** Clears the road near the camera and puts chosen traffic on it. */
function stage(sim: Simulation, others: { kind: keyof typeof SIZE; x: number; y: number; kmh: number; id: number }[], walkers: { x: number; y: number; heading: number; id: number; waiting?: boolean }[]) {
  sim.agents = sim.agents.filter((a) => a.guest || (a.kind !== 'person' && (a.x < 0 ? a.y > 52 || a.y < 2 : a.y > 62)))
  for (const o of others) {
    const a = sim.addGuest(o.x, o.y)
    const [L, W, H] = SIZE[o.kind]
    Object.assign(a, { guest: false, id: o.id, kind: o.kind, L, W, H, riders: [], flags: new Set(), measuredKmh: o.kmh, heading: o.x > 0 ? Math.PI : 0, dir: o.x > 0 ? -1 : 1 })
    if (o.kind === 'two_wheeler') {
      a.riders = [{ seat: 'rider', helmet: true, helmetColor: '#fff', votesHelmet: 12, votesNone: 0, decided: 'helmet' }]
      a.flags = new Set(['compliant'])
    }
  }
  for (const w of walkers) {
    const a = sim.addPedestrian(w.x < 0 ? -1 : 1, 99)
    Object.assign(a, { id: w.id, x: w.x, y: w.y, heading: w.heading })
    if (!w.waiting && a.ped) a.ped.phase = 'crossing'
  }
}

function fill(sim: Simulation, rider: Agent | null, bike?: Bike): M4 | null {
  cast.clear()
  for (const a of sim.agents) if (!a.guest) cast.agent(a, 3)
  cast.cricket(3)
  if (!rider || !bike) return null
  cast.contact(rider.x, rider.y, 0, 0.9, 2, 0.62)
  cast.bike(rider.x, rider.y, 0, {
    paint: ['#0b57c4', '#f7f8f9'],
    seats: bike.helmets.map((h, i) => ({ person: LEADS[i], helmet: h ? 1 : 0, helmetColour: LEAD_HELMETS[i], on: 1 })),
  })
  return place(rider.x, rider.y, 0, 0)
}

function shoot(w: number, h: number, cam: CameraModel, focus: V3, reach: number, plateAt: M4 | null, look: Look = DAYLIGHT) {
  const out = Object.assign(document.createElement('canvas'), { width: w, height: h })
  r.snap({ cam, time: 3, look, focus, reach, actors: cast.actors, contacts: cast.contacts }, out, plateAt)
  return out
}

/** Part of the CCTV picture: `u, v` is the centre in its 1920 x 1080 frame, `s` the enlargement. */
const crop = (w: number, h: number, u: number, v: number, s: number): CameraModel => ({ ...SIM_CAMERA, focal: SIM_CAMERA.focal * s, cx: w / 2 + (SIM_CAMERA.cx - u) * s, cy: h / 2 + (SIM_CAMERA.cy - v) * s })

/** Boxes drawn at twice their usual size, because these pictures are shown small. */
function boxes(out: HTMLCanvasElement, sim: Simulation, cam: CameraModel, k: number, trails = false, keep: (a: number) => boolean = () => true) {
  const g = out.getContext('2d')!
  const w = out.width / k
  const h = out.height / k
  const small: CameraModel = { ...cam, focal: cam.focal / k, cx: cam.cx / k, cy: cam.cy / k }
  const frame = sim.frame(small, { width: w, height: h })
  frame.objects = frame.objects.filter((o) => keep(o.track_id))
  const lines = new Map<number, [number, number][]>()
  if (trails)
    for (const a of sim.agents) {
      const pts: [number, number][] = []
      for (let i = 0; i < 12; i++) {
        const p = project(small, a.x, a.y - Math.cos(a.heading) * (11 - i) * 0.75, 0.05)
        if (p) pts.push([p.u, p.v])
      }
      if (a.kind !== 'person') lines.set(a.id, pts)
    }
  g.save()
  g.scale(k, k)
  drawOverlay(g, frame, 1, 1, { width: w, height: h, minLabelHeight: 26, trails: lines })
  g.restore()
}

const headsOf = (cam: CameraModel, x: number, y: number, n: number) => [0, 1, 2].slice(0, n).map((i) => project(cam, x, y + HEAD_Y[i], HEAD_Z[i]))

function setBoard(m: LedContent) {
  r.setLed(m, 0, true)
}
const CALM: LedContent = { lines: ['HELMET ON', 'RIDE SAFE'], tone: 'green', kind: 'nudge' }

/** The rider's photo from the camera on the board's pole. */
function boardPhoto(size: number, helmets: boolean[], blurred = true, wide = 1) {
  const bike = { x: -5.85, y: 13.1, helmets }
  const { sim, rider } = moment(bike)
  for (const a of sim.agents) if (!a.guest && Math.abs(a.y - 13) < 7 && a.x < 0) a.y += 60
  const plateAt = fill(sim, rider, bike)
  const n = helmets.length
  const w = Math.round(size * wide)
  const cam = lookAt([-8.2, BOARD.y - 1.2, 3.4], [-5.85, 13.1 - (n - 1) * 0.14, 1.16], (980 - n * 40) * (size / 184), w / 2, size / 2)
  const out = shoot(w, size, cam, [-5.85, 13, 0], 8, plateAt)
  if (blurred) blurHeads(out, headsOf(cam, -5.85, 13.1, n), cam.focal)
  return out
}

const PILLION: Bike = { x: -4.9, y: 23.4, helmets: [true, false], speed: 34 }
const W = 720
const H = 900

/** The same second of the same street, for every step. */
function steps() {
  setBoard(CALM)
  const m = moment(PILLION)
  stage(
    m.sim,
    [
      { kind: 'three_wheeler', x: -2.3, y: 30.5, kmh: 24, id: 31 },
      { kind: 'car', x: 2.5, y: 29, kmh: 37, id: 38 },
      { kind: 'bus', x: -5.5, y: 46, kmh: 28, id: 27 },
    ],
    [{ x: -8.5, y: 17.6, heading: 1.5, id: 52, waiting: true }],
  )
  return { ...m, plateAt: fill(m.sim, m.rider, PILLION) }
}
const wide = crop(W, H, 800, 600, 1.42)
/** Closer on the bike; `down` is where it sits in the picture, from the top. */
function close(down: number, z = 3): CameraModel {
  const p = project(wide, PILLION.x, PILLION.y, 0.95)!
  return { ...wide, focal: wide.focal * z, cx: W / 2 + (wide.cx - p.u) * z, cy: H * down + (wide.cy - p.v) * z }
}

/**
 * The first frame of the front page. HeroStage shows it under the canvas until the live street is
 * ready, and works out where it goes from the camera's centre, given here as `cx, cy`.
 */
function firstFrame(w: number, h: number, dpr: number, screen: [number, number], cx: number, cy: number) {
  const d = new HeroDirector(false)
  d.step(0.016, false)
  d.draw(r, 0, w, h, dpr, false, { ...d.view(0, ...screen), cx, cy })
  const out = Object.assign(document.createElement('canvas'), { width: gl.width, height: gl.height })
  out.getContext('2d')!.drawImage(gl, 0, 0)
  return out
}

const PICTURES: Record<string, () => HTMLCanvasElement> = {
  // the simulated junction with no traffic, shown while the live page loads
  'cctv-empty': () => {
    setBoard(CALM)
    cast.clear()
    return shoot(1920, 1080, SIM_CAMERA, [0, SIM_CAMERA.y + 36, 0], 42, null)
  },
  // the opening view is at scale 1 on these two screens
  'first-wide': () => firstFrame(1800, 1110, 1, [1440, 900], 1800 * 0.62, 1110 * 0.645),
  'first-tall': () => firstFrame(505, 880, 2, [390, 846], 190, 410),
  street: () => {
    setBoard(boardFor({ helmet: true, people: 1, speed: 40 }))
    const bike = { x: -5.85, y: 13.1, helmets: [true] }
    const { sim, rider } = moment(bike)
    const plateAt = fill(sim, rider, bike)
    const s = 1920 / 1440
    return shoot(1920, 1200, { x: -6.9, y: 6.6, z: 1.68, yawDeg: 0, pitchDeg: 0, focal: 1050 * s, cx: 1920 * 0.62, cy: 1200 * 0.645 }, [-2, 26, 0], 28, plateAt, POSTER)
  },
  'step-camera': () => shoot(W, H, wide, [-2, 28, 0], 24, steps().plateAt),
  'step-track': () => {
    const { sim, rider, plateAt } = steps()
    for (const a of sim.agents) a.flags = new Set()
    rider.riders.forEach((h) => (h.decided = 'unknown'))
    const out = shoot(W, H, wide, [-2, 28, 0], 24, plateAt)
    boxes(out, sim, wide, 1.75, true)
    return out
  },
  'step-check': () => {
    const { sim, rider, plateAt } = steps()
    const cam = close(0.54)
    const out = shoot(W, H, cam, [PILLION.x, PILLION.y, 0], 9, plateAt)
    boxes(out, sim, cam, 2.2, false, (id) => id === rider.id)
    return out
  },
  'step-review': () => {
    const { plateAt } = steps()
    const cam = close(0.4)
    const out = shoot(W, H, cam, [PILLION.x, PILLION.y, 0], 9, plateAt)
    blurHeads(out, headsOf(cam, PILLION.x, PILLION.y, 2), cam.focal)
    return out
  },
  'step-board': () => {
    setBoard({ ...boardFor({ helmet: false, people: 1, speed: 40 }), photo: boardPhoto(184, [true, false]) })
    const bike = { x: -5.85, y: 13.1, helmets: [true, false] }
    const { sim, rider } = moment(bike)
    stage(sim, [{ kind: 'car', x: 2.5, y: 40, kmh: 37, id: 38 }], [{ x: -3.2, y: 18, heading: 1.57, id: 52 }])
    const plateAt = fill(sim, rider, bike)
    return shoot(W, H, { x: -6.5, y: 4.8, z: 1.75, yawDeg: 0, pitchDeg: 0, focal: 1400, cx: W * 0.27, cy: H * 0.69 }, [-2, 22, 0], 26, plateAt)
  },
  'board-photo': () => boardPhoto(192, [true, false]),
  'evidence-blurred': () => boardPhoto(800, [false], true, 1.25),
  'evidence-clear': () => boardPhoto(800, [false], false, 1.25),
  crash: () => {
    setBoard({ lines: ['ACCIDENT AHEAD', 'SLOW DOWN'], tone: 'amber', kind: 'hazard' })
    const { sim } = moment({ x: -5.85, y: 13.1, helmets: [true] }, 23, 30)
    sim.agents = sim.agents.filter((a) => !a.guest && !(a.x < 0 && a.y > 4 && a.y < 40) && a.kind !== 'person')
    cast.clear()
    for (const a of sim.agents) cast.agent(a, 3)
    cast.cricket(3)
    // the fall
    cast.contact(-4.4, 25.2, 0.7, 1.3, 2, 0.5)
    cast.bike(-4.4, 25.2, 0.7, { paint: ['#0b57c4', '#f7f8f9'], seats: [] }, { tilt: 1.32 })
    cast.fallen(-5.5, 23.4, 1.9, LEADS[0], LEAD_HELMETS[0])
    // people who stopped to help
    const help: [number, number, number, number][] = [[-6.6, 22.7, 1.2, 41], [-5.4, 21.9, 0.1, 52], [-6.7, 24.6, 2.2, 63], [-3.6, 22.6, -1.1, 74]]
    for (const [x, y, heading, id] of help) cast.walker(x, y, 0.02, -heading, personOf(id, 1), { swing: 0 })
    const cam = crop(1400, 1296, 885, 492, 1.92)
    // where the page draws its "possible crash" box
    const pts = [-6.9, -3.1].flatMap((x) => [21.5, 26.2].flatMap((y) => [0, 1.8].map((z) => project(cam, x, y, z)!)))
    const pc = (v: number, of: number) => `${((100 * v) / of).toFixed(1)}%`
    const [u0, u1, v0, v1] = [Math.min(...pts.map((p) => p.u)), Math.max(...pts.map((p) => p.u)), Math.min(...pts.map((p) => p.v)), Math.max(...pts.map((p) => p.v))]
    console.info('crash box', pc(u0, 1400), pc(v0, 1296), pc(u1 - u0, 1400), pc(v1 - v0, 1296))
    return shoot(1400, 1296, cam, [-3, 26, 0], 22, null, EVENING)
  },
}

for (const [name, make] of Object.entries(PICTURES)) {
  if (only && !only.split(',').includes(name)) continue
  const out = make()
  out.className = 'out'
  const fig = document.createElement('figure')
  const cap = document.createElement('figcaption')
  fig.append(out, cap)
  document.body.append(fig)
  const blob = await new Promise<Blob | null>((done) => out.toBlob(done, 'image/webp', 0.86))
  cap.textContent = `${name} ${out.width} x ${out.height}, ${Math.round((blob?.size ?? 0) / 1024)} kB`
  if (params.has('save') && blob) {
    const res = await fetch(`${PICTURE_SERVER}/${name}.webp`, { method: 'POST', body: blob })
    cap.textContent += res.ok ? ', saved' : ', NOT saved'
  }
}
document.title = 'Stills ready'
