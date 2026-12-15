/**
 * Synthetic traffic simulation for the "simulation" mode of the Live player.
 * It is NOT the video engine and produces no real detections: it moves made-up road users
 * through the simulated junction and emits overlay frames in the same DetectionFrame format the
 * real engine uses (docs/API_CONTRACT.md, section 11), plus demo events.
 *
 * Pure TypeScript (no DOM): also used by scripts/gen-sample-detections.ts under Node.
 */
import type {
  CrashSignal,
  CrashSignalKind,
  DetectedObject,
  DetectionFrame,
  EventType,
  HelmetState,
  OverlayFlag,
  Seat,
  Severity,
  VehicleClass,
} from '../api/types.ts'
import { createRng, type Rng } from '../lib/rng.ts'
import { FRAME, LANES, ROAD, SIM_CAMERA, behindBoard, project, type CameraModel } from '../lib/scene.ts'

export type AgentKind = VehicleClass | 'person'

export interface SimRider {
  seat: Seat
  helmet: boolean
  helmetColor: string
  votesHelmet: number
  votesNone: number
  decided: HelmetState
}

export interface SimPlate {
  district: string
  masked: string
  text: string
}

export interface Agent {
  id: number
  kind: AgentKind
  x: number
  y: number
  /** radians, 0 = facing +Y */
  heading: number
  dir: 1 | -1
  laneX: number
  speed: number
  desired: number
  L: number
  W: number
  H: number
  color: string
  accent: string
  riders: SimRider[]
  phone: boolean
  wrongSide: boolean
  willYield: boolean
  plate: SimPlate | null
  conf: number
  speedSamples: number[]
  measuredKmh: number | null
  trail: { x: number; y: number }[]
  voteFrames: number
  decided: boolean
  flags: Set<OverlayFlag>
  emitted: Set<string>
  wrongDistance: number
  laneCooldown: number
  counted: boolean
  zebraChecked: boolean
  state: 'moving' | 'crashing' | 'down' | 'standing'
  /** Moved by the page, not by the simulation (the rider on the front page). */
  guest?: boolean
  ped?: {
    phase: 'waiting' | 'crossing' | 'leaving' | 'crowd'
    wait: number
    toX: number
    walk: number
    targetY?: number
  }
}

export interface SimEvent {
  type: EventType
  simTime: number
  agentId: number
  vehicleCls: VehicleClass | null
  plate: SimPlate | null
  confidence: number
  votes?: { frames: number; agreeing: number }
  seat?: Seat
  ridersOnVehicle?: number
  speedKmh?: number
  limitKmh?: number
  distanceM?: number
  headingErrorDeg?: number
  petS?: number
  ttcS?: number
  severity?: Severity
  pedestrianState?: 'crossing' | 'waiting'
  slowed?: boolean
  crash?: {
    /** Simulation time when the crash began (first signal). */
    onset: number
    score: number
    signals: CrashSignal[]
    personsDown: number
    involved: { id: number; cls: VehicleClass; plate: SimPlate | null }[]
  }
}

export interface SimOptions {
  seed?: number
  camera?: CameraModel
  /** Run a scripted opening sequence so a demo recording always shows each module early. */
  scripted?: boolean
  /** Seconds of silent pre-roll so the road is already busy on first paint. */
  warmup?: number
  speedLimitKmh?: number
  /** Riders already counted today (demo baseline for the compliance nudge). */
  baseline?: { riders: number; helmeted: number }
  /** First plate district used by the scripted rider (the LED example in the brief uses TN 74). */
  featuredDistrict?: string
  /** Where traffic on the left carriageway appears, and where approaching traffic leaves. */
  entryY?: number
  exitY?: number
  /** Lanes (by index in LANES) that get no traffic. */
  closedLanes?: number[]
  /** Everyone gives way at the crossing and keeps to the right side of the road. */
  polite?: boolean
}

const DIMS: Record<AgentKind, { L: number; W: number; H: number }> = {
  two_wheeler: { L: 1.9, W: 0.72, H: 1.05 },
  bicycle: { L: 1.75, W: 0.55, H: 1.0 },
  car: { L: 4.2, W: 1.76, H: 1.5 },
  three_wheeler: { L: 2.7, W: 1.4, H: 1.75 },
  bus: { L: 11, W: 2.55, H: 3.2 },
  truck: { L: 7.4, W: 2.45, H: 3.1 },
  lcv: { L: 4.8, W: 1.9, H: 2.1 },
  other: { L: 3, W: 1.6, H: 1.6 },
  person: { L: 0.42, W: 0.5, H: 1.66 },
}

const BODY: Record<AgentKind, string[]> = {
  two_wheeler: ['#2b3138', '#3b4048', '#4a2c2c', '#28384d', '#3d3d3d'],
  bicycle: ['#30363c'],
  car: ['#4a545e', '#6d7984', '#2d3540', '#8b9097', '#5c3c3c', '#394a5c', '#a9aeb4', '#3e4a3c'],
  three_wheeler: ['#2c3a26'],
  bus: ['#4b5a3a', '#5d4a35', '#3c4f5e'],
  truck: ['#5b4731', '#4c4f55'],
  lcv: ['#5f656c'],
  other: ['#4a4f55'],
  person: ['#5b6f8a', '#8a5b5b', '#6f8a5b', '#8a7a5b', '#5b8a86', '#7a6a8f', '#9a9a9a'],
}
const HELMET_COLOURS = ['#dfe4e8', '#c8463c', '#2f63c9', '#202326', '#d9b21f', '#e9e9e9']
const CHENNAI_DISTRICTS = ['01', '02', '04', '05', '06', '07', '09', '10', '11', '12', '13', '14', '22']

export const VOTES_NEEDED = 12
const TICK = 0.1

export class Simulation {
  t = 0
  agents: Agent[] = []
  counters = { riders: 0, helmeted: 0, vehicles: 0 }
  readonly camera: CameraModel
  readonly speedLimitKmh: number
  crashActive: Agent | null = null

  private pendingCrash: Agent | null = null
  private rng: Rng
  private nextId = 1
  private laneTimers: number[]
  private pedTimer = 3
  private wrongTimer = 40
  private tickAcc = 0
  private scriptT0 = 0
  private script: { at: number; run: () => void; done: boolean }[] = []
  private listeners = new Set<(e: SimEvent) => void>()
  private muted = false
  private crashT0 = 0
  private crashEmitted = false
  private crowdSpawned = false
  private featuredDistrict: string
  private entryY: number
  private exitY: number
  private closedLanes: number[]
  private polite: boolean

  constructor(opts: SimOptions = {}) {
    this.rng = createRng(opts.seed ?? 20261215)
    this.camera = opts.camera ?? SIM_CAMERA
    this.speedLimitKmh = opts.speedLimitKmh ?? ROAD.speedLimitKmh
    this.featuredDistrict = opts.featuredDistrict ?? '74'
    this.entryY = opts.entryY ?? 6
    this.exitY = opts.exitY ?? 2
    this.closedLanes = opts.closedLanes ?? []
    this.polite = opts.polite ?? false
    this.laneTimers = LANES.map(() => this.rng.range(0, 1.5))
    const warmup = opts.warmup ?? 0
    if (warmup > 0) {
      this.muted = true
      for (let s = 0; s < warmup; s += 0.05) this.step(0.05)
      this.muted = false
    }
    this.counters = {
      riders: opts.baseline?.riders ?? 0,
      helmeted: opts.baseline?.helmeted ?? 0,
      vehicles: 0,
    }
    this.scriptT0 = this.t
    if (opts.scripted) {
      // No random pedestrians during the scripted opening, so each scene plays out cleanly.
      this.pedTimer = 42
      this.buildScript()
    }
  }

  on(fn: (e: SimEvent) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  get compliancePct(): number | null {
    return this.counters.riders > 0 ? (100 * this.counters.helmeted) / this.counters.riders : null
  }

  step(dtIn: number) {
    const dt = Math.min(Math.max(dtIn, 0), 0.05)
    this.t += dt
    this.runScript()
    this.spawn(dt)
    this.updatePeople(dt)
    this.updateVehicles(dt)
    this.updateCrash()
    this.tickAcc += dt
    while (this.tickAcc >= TICK) {
      this.tickAcc -= TICK
      this.perceive()
    }
    this.cleanup()
  }

  /* ------------------------------------------------------------ spawning */

  private makePlate(district?: string): SimPlate {
    const d = district ?? this.rng.pick(CHENNAI_DISTRICTS)
    const n = String(this.rng.int(1, 9999)).padStart(4, '0')
    return { district: d, masked: `TN ${d} •• ••••`, text: `TN ${d} DM ${n}` }
  }

  private makeAgent(kind: AgentKind, laneIdx: number | null, y: number, init: Partial<Agent> = {}): Agent {
    const lane = laneIdx === null ? null : LANES[laneIdx]
    const dims = DIMS[kind]
    const dir: 1 | -1 = init.dir ?? lane?.dir ?? 1
    const desiredKmh =
      kind === 'two_wheeler'
        ? this.rng.normal(37, 6)
        : kind === 'car'
          ? this.rng.normal(39, 6)
          : kind === 'three_wheeler'
            ? this.rng.normal(29, 4)
            : kind === 'bicycle'
              ? this.rng.normal(14, 2)
              : this.rng.normal(31, 4)
    const fast = (kind === 'two_wheeler' || kind === 'car') && this.rng.chance(0.07)
    const desired = Math.max(3, (fast ? this.rng.normal(55, 3) : desiredKmh) / 3.6)
    const body = this.rng.pick(BODY[kind])
    const a: Agent = {
      id: this.nextId++,
      kind,
      x: lane?.x ?? 0,
      y,
      heading: dir === 1 ? 0 : Math.PI,
      dir,
      laneX: lane?.x ?? 0,
      speed: desired * 0.9,
      desired,
      L: dims.L,
      W: dims.W,
      H: dims.H,
      color: body,
      accent: kind === 'three_wheeler' ? '#b39a2e' : body,
      riders: [],
      phone: false,
      wrongSide: false,
      willYield: this.rng.chance(0.7) || this.polite,
      plate: kind === 'bicycle' || kind === 'person' ? null : this.makePlate(),
      conf: this.rng.range(0.78, 0.97),
      speedSamples: [],
      measuredKmh: null,
      trail: [],
      voteFrames: 0,
      decided: false,
      flags: new Set(),
      emitted: new Set(),
      wrongDistance: 0,
      laneCooldown: this.rng.range(0.5, 2),
      counted: false,
      zebraChecked: false,
      state: 'moving',
      ...init,
    }
    // Wide vehicles in a kerb lane sit a little towards the median, leaving the kerb edge free.
    if (lane && lane.id === 'L-kerb' && a.W > 2 && init.x === undefined) {
      a.x = lane.x - Math.sign(lane.x) * 0.3
      a.laneX = a.x
    }
    if (kind === 'two_wheeler' && a.riders.length === 0) {
      const n = this.rng.weighted([
        [1, 56],
        [2, 39],
        [3, 5],
      ] as const)
      a.riders = this.makeRiders(n)
      a.phone = this.rng.chance(0.02)
    }
    if (kind === 'bicycle') a.riders = [this.rider('rider', false)]
    return a
  }

  private rider(seat: Seat, helmet: boolean): SimRider {
    return {
      seat,
      helmet,
      helmetColor: this.rng.pick(HELMET_COLOURS),
      votesHelmet: 0,
      votesNone: 0,
      decided: 'unknown',
    }
  }

  private makeRiders(n: number, helmets?: boolean[]): SimRider[] {
    const seats: Seat[] = ['rider', 'pillion1', 'pillion2']
    return seats.slice(0, n).map((seat, i) =>
      this.rider(seat, helmets?.[i] ?? this.rng.chance(i === 0 ? 0.94 : 0.75)),
    )
  }

  private laneEntryClear(laneIdx: number, entryY: number) {
    const lane = LANES[laneIdx]
    return !this.agents.some(
      (a) => a.kind !== 'person' && Math.abs(a.x - lane.x) < 1.6 && Math.abs(a.y - entryY) < a.L / 2 + 9,
    )
  }

  private spawn(dt: number) {
    LANES.forEach((lane, i) => {
      if (this.closedLanes.includes(i)) return
      this.laneTimers[i] -= dt
      if (this.laneTimers[i] > 0) return
      const entryY = lane.dir === 1 ? this.entryY : 240
      if (!this.laneEntryClear(i, entryY)) {
        this.laneTimers[i] = 0.4
        return
      }
      const kerb = lane.id.endsWith('kerb')
      const kind = this.rng.weighted<AgentKind>(
        kerb
          ? [
              ['two_wheeler', 50],
              ['three_wheeler', 19],
              ['car', 15],
              ['bus', 8],
              ['bicycle', 5],
              ['truck', 3],
            ]
          : [
              ['two_wheeler', 43],
              ['car', 37],
              ['three_wheeler', 8],
              ['bus', 6],
              ['truck', 6],
            ],
      )
      const a = this.makeAgent(kind, i, entryY)
      this.agents.push(a)
      this.counters.vehicles++
      this.laneTimers[i] = this.rng.range(2.3, 4.6)
    })

    this.pedTimer -= dt
    if (this.pedTimer <= 0) {
      this.spawnPedestrian()
      this.pedTimer = this.rng.range(15, 26)
    }

    this.wrongTimer -= dt
    if (this.wrongTimer <= 0 && !this.polite) {
      this.spawnWrongSide(this.rng.range(70, 110))
      this.wrongTimer = this.rng.range(45, 75)
    }
  }

  private spawnPedestrian(side?: -1 | 1, wait?: number): Agent {
    const s: -1 | 1 = side ?? (this.rng.chance(0.55) ? -1 : 1)
    const p = this.makeAgent('person', null, this.rng.range(16.6, 19.4), {
      x: s * 9.1,
      dir: 1,
      heading: s === -1 ? Math.PI / 2 : -Math.PI / 2,
    })
    p.ped = {
      phase: 'waiting',
      wait: wait ?? this.rng.range(1.2, 4),
      toX: -s * 9.1,
      walk: this.rng.range(1.3, 1.6),
    }
    this.agents.push(p)
    return p
  }

  private spawnWrongSide(y: number, init: Partial<Agent> = {}): Agent {
    const a = this.makeAgent('two_wheeler', null, y, {
      x: -7.3,
      laneX: -7.3,
      dir: -1,
      heading: Math.PI,
      wrongSide: true,
      ...init,
    })
    a.desired = this.rng.range(24, 32) / 3.6
    a.speed = a.desired
    this.agents.push(a)
    return a
  }

  /** Adds a two-wheeler that the caller moves itself. Other traffic and the overlay see it. */
  addGuest(x: number, y: number): Agent {
    const a = this.makeAgent('two_wheeler', null, y, { x, laneX: x, dir: 1, heading: 0, guest: true, riders: this.makeRiders(1, [true]), conf: 0.94 })
    a.speed = 0
    a.decided = true
    a.counted = true
    this.agents.push(a)
    return a
  }

  /** Sends someone across the zebra now. */
  addPedestrian(side: -1 | 1, wait = 0): Agent {
    return this.spawnPedestrian(side, wait)
  }

  /* --------------------------------------------------------------- script */

  private buildScript() {
    const s = this.script
    const add = (at: number, run: () => void) => s.push({ at, run, done: false })
    // 1) A pillion without a helmet, close to the camera (the board's featured example).
    add(0.6, () => {
      const a = this.makeAgent('two_wheeler', 1, 7.5, {
        riders: this.makeRiders(2, [true, false]),
        plate: this.makePlate(this.featuredDistrict),
        willYield: true,
      })
      a.desired = 33 / 3.6
      a.speed = a.desired
      this.agents.push(a)
    })
    // 2) A rider over the limit, filtering along the lane divider of the approaching carriageway.
    add(5.5, () => {
      const a = this.makeAgent('two_wheeler', null, 108, {
        x: 4.1,
        laneX: 4.1,
        dir: -1,
        heading: Math.PI,
        willYield: false,
        laneCooldown: 999,
        riders: this.makeRiders(1, [true]),
      })
      a.desired = 57 / 3.6
      a.speed = a.desired
      this.agents.push(a)
    })
    // Keep the near kerb lane clear for the crossing scene below.
    add(3.5, () => {
      this.laneTimers[0] = 9.5
    })
    // 3) A pedestrian steps off the kerb; an auto does not give way.
    add(10, () => {
      this.spawnPedestrian(-1, 1.0)
    })
    add(10.75, () => {
      const a = this.makeAgent('three_wheeler', 0, 7.5, { willYield: false })
      a.desired = 30 / 3.6
      a.speed = a.desired
      this.agents.push(a)
    })
    // 4) Triple riding with two bare-headed pillions.
    add(18, () => {
      const a = this.makeAgent('two_wheeler', 0, 7.5, {
        riders: this.makeRiders(3, [true, false, false]),
      })
      a.desired = 30 / 3.6
      a.speed = a.desired
      this.agents.push(a)
    })
    // 5) Wrong-side rider hugging the left kerb.
    add(26, () => {
      this.spawnWrongSide(78)
    })
    // 6) Phone at the ear while riding (experimental module).
    add(34, () => {
      const a = this.makeAgent('two_wheeler', 3, 150, { riders: this.makeRiders(1, [true]) })
      a.phone = true
      this.agents.push(a)
    })
  }

  private runScript() {
    const rel = this.t - this.scriptT0
    for (const item of this.script) {
      if (!item.done && rel >= item.at) {
        item.done = true
        item.run()
      }
    }
  }

  /* ------------------------------------------------------------- movement */

  private carriagewayRange(dir: 1 | -1): [number, number] {
    return dir === 1 ? [ROAD.leftOuter, ROAD.leftInner] : [ROAD.rightInner, ROAD.rightOuter]
  }

  private pedestriansIn(dir: 1 | -1, margin: number): Agent[] {
    const [x0, x1] = this.carriagewayRange(dir)
    return this.agents.filter(
      (p) =>
        p.kind === 'person' &&
        p.ped?.phase === 'crossing' &&
        p.x > x0 - margin &&
        p.x < x1 + margin,
    )
  }

  private updatePeople(dt: number) {
    for (const p of this.agents) {
      if (p.kind !== 'person' || !p.ped) continue
      p.trail.push({ x: p.x, y: p.y })
      if (p.trail.length > 24) p.trail.shift()
      const ped = p.ped
      if (p.state === 'down' || p.state === 'standing') continue
      if (ped.phase === 'waiting') {
        ped.wait -= dt
        if (ped.wait <= 0) ped.phase = 'crossing'
        continue
      }
      if (ped.phase === 'crossing') {
        const dx = ped.toX - p.x
        const step = Math.sign(dx) * ped.walk * dt
        p.heading = dx < 0 ? -Math.PI / 2 : Math.PI / 2
        if (Math.abs(dx) <= Math.abs(step)) {
          p.x = ped.toX
          ped.phase = 'leaving'
          p.heading = this.rng.chance(0.5) ? 0 : Math.PI
        } else p.x += step
        p.speed = ped.walk
        continue
      }
      if (ped.phase === 'leaving') {
        p.y += Math.cos(p.heading) * ped.walk * dt
        continue
      }
      if (ped.phase === 'crowd' && ped.targetY !== undefined) {
        const tx = ped.toX
        const ty = ped.targetY
        const d = Math.hypot(tx - p.x, ty - p.y)
        if (d < 0.2) {
          p.state = 'standing'
          p.speed = 0
          continue
        }
        p.heading = Math.atan2(tx - p.x, ty - p.y)
        p.x += ((tx - p.x) / d) * ped.walk * dt
        p.y += ((ty - p.y) / d) * ped.walk * dt
      }
    }
  }

  private tryLaneChange(a: Agent) {
    a.laneCooldown = 3.5
    const lanes = LANES.filter((l, i) => l.dir === a.dir && !this.closedLanes.includes(i))
    const current = lanes.reduce((m, l) => (Math.abs(l.x - a.laneX) < Math.abs(m.x - a.laneX) ? l : m))
    const other = lanes.find((l) => l !== current)
    if (!other) return
    const targetX = a.W > 2 && other.id === 'L-kerb' ? other.x - Math.sign(other.x) * 0.3 : other.x
    const clear = !this.agents.some(
      (b) =>
        b !== a &&
        (b.kind !== 'person' || b.state === 'down') &&
        Math.abs(b.x - targetX) < (a.W + b.W) / 2 + 0.4 &&
        Math.abs(b.y - a.y) < (a.L + b.L) / 2 + (b.dir === a.dir ? 7 : 3),
    )
    if (clear) a.laneX = targetX
  }

  private leaderOf(a: Agent): Agent | null {
    let best: Agent | null = null
    let bestGap = Infinity
    for (const b of this.agents) {
      if (b === a) continue
      const blocking =
        (b.kind !== 'person' && b.dir === a.dir && !b.wrongSide && !a.wrongSide) ||
        b.state === 'down' ||
        (a.wrongSide && b.wrongSide && b.dir === a.dir)
      if (!blocking) continue
      // Two-wheelers squeeze through narrower gaps than cars.
      const margin = a.kind === 'two_wheeler' || a.kind === 'bicycle' ? 0.1 : 0.35
      if (Math.abs(b.x - a.x) > (a.W + b.W) / 2 + margin) continue
      const ahead = (b.y - a.y) * a.dir
      if (ahead <= 0) continue
      if (ahead < bestGap) {
        bestGap = ahead
        best = b
      }
    }
    return best
  }

  private updateVehicles(dt: number) {
    for (const a of this.agents) {
      if (a.kind === 'person' || a.guest) continue
      if (a.state === 'down') {
        a.speed = 0
        continue
      }
      let target = a.desired
      if (a.state === 'crashing') {
        a.speed = Math.max(0, a.speed - 9.5 * dt)
        a.heading += 0.9 * dt * a.dir
        a.y += a.speed * a.dir * dt
        a.x += 0.35 * dt
        if (a.speed <= 0.05) this.fallDown(a)
        continue
      }
      const leader = this.leaderOf(a)
      if (leader) {
        const gap = Math.abs(leader.y - a.y) - (leader.L + a.L) / 2
        target = Math.min(target, Math.max(0, (gap - 2.2) / 1.1))
        // Blocked by something slower (or stopped): try the other lane of this carriageway.
        a.laneCooldown -= dt
        if (
          !a.wrongSide &&
          a.laneCooldown <= 0 &&
          gap < 22 &&
          leader.speed < a.desired - 1.5 &&
          Math.abs(a.x - a.laneX) < 0.05
        ) {
          this.tryLaneChange(a)
        }
      }
      // Lateral motion towards the chosen lane.
      if (Math.abs(a.laneX - a.x) > 0.01) {
        const dx = a.laneX - a.x
        a.x += Math.sign(dx) * Math.min(Math.abs(dx), 1.25 * dt)
      }
      const front = a.y + (a.dir * a.L) / 2
      if (!a.wrongSide) {
        const stopY = a.dir === 1 ? ROAD.stopLeftY : ROAD.stopRightY
        const toStop = (stopY - front) * a.dir
        if (a.willYield && toStop > -0.3 && toStop < 32 && this.pedestriansIn(a.dir, 1.8).length > 0) {
          target = Math.min(target, Math.sqrt(2 * 3.2 * Math.max(0, toStop - 0.4)))
        }
      }
      // Everyone brakes for a person directly in their path, yielding or not.
      for (const p of this.agents) {
        if (p.kind !== 'person' || (p.ped?.phase !== 'crossing' && p.state !== 'standing')) continue
        if (Math.abs(p.x - a.x) > a.W / 2 + 0.75) continue
        const ahead = (p.y - front) * a.dir
        if (ahead > -0.4 && ahead < 15) target = Math.min(target, Math.max(0, (ahead - 1.6) / 0.7))
      }
      if (target > a.speed) a.speed = Math.min(target, a.speed + 1.7 * dt)
      else a.speed = Math.max(target, a.speed - 6.5 * dt)
      a.y += a.speed * a.dir * dt
      a.trail.push({ x: a.x, y: a.y })
      if (a.trail.length > 30) a.trail.shift()
      if (!a.zebraChecked && !a.wrongSide) {
        const front = a.y + (a.dir * a.L) / 2
        const zebraMid = (ROAD.zebraY0 + ROAD.zebraY1) / 2
        if ((front - zebraMid) * a.dir >= 0) {
          a.zebraChecked = true
          this.checkYield(a)
        }
      }
    }
  }

  private checkYield(a: Agent) {
    if (a.kind === 'bicycle') return
    const crossing = this.pedestriansIn(a.dir, 0.6)
    const kmh = a.speed * 3.6
    const slowed = kmh < a.desired * 3.6 * 0.6
    // A vehicle that slowed to a crawl did give way; only flag those that kept going.
    if (crossing.length > 0 && kmh > 12 && !slowed) {
      const nearest = crossing.reduce((m, p) =>
        Math.abs(p.x - a.x) < Math.abs(m.x - a.x) ? p : m,
      )
      const gap = Math.max(0, Math.abs(nearest.x - a.x) - a.W / 2 - 0.25)
      const walk = nearest.ped?.walk ?? 1.35
      const pet = Math.max(0.2, gap / walk)
      this.emit({
        type: 'fail_to_yield',
        agentId: a.id,
        vehicleCls: a.kind as VehicleClass,
        plate: a.plate,
        confidence: a.conf,
        pedestrianState: 'crossing',
        speedKmh: Math.round(kmh),
        slowed,
      })
      a.flags.add('fail_to_yield')
      if (pet < 2.0) {
        const severity: Severity = pet < 1.0 ? 'serious' : 'moderate'
        this.emit({
          type: 'near_miss',
          agentId: a.id,
          vehicleCls: a.kind as VehicleClass,
          plate: a.plate,
          confidence: Math.min(0.95, a.conf),
          petS: round(pet, 2),
          ttcS: round(Math.max(0.25, pet * 0.78 + this.rng.range(0, 0.2)), 2),
          severity,
          speedKmh: Math.round(kmh),
        })
        a.flags.add('near_miss')
      }
      return
    }
    // A pedestrian waiting at this carriageway's kerb while the vehicle does not slow.
    const kerbSide = a.dir === 1 ? -1 : 1
    const waiting = this.agents.some(
      (p) => p.kind === 'person' && p.ped?.phase === 'waiting' && Math.sign(p.x) === kerbSide,
    )
    if (waiting && kmh > 22 && this.rng.chance(0.35)) {
      this.emit({
        type: 'fail_to_yield',
        agentId: a.id,
        vehicleCls: a.kind as VehicleClass,
        plate: a.plate,
        confidence: a.conf * 0.95,
        pedestrianState: 'waiting',
        speedKmh: Math.round(kmh),
        slowed,
      })
      a.flags.add('fail_to_yield')
    }
  }

  /* ----------------------------------------------------------- perception */

  private perceive() {
    for (const a of this.agents) {
      if (a.kind === 'person' || a.guest) continue
      const inZone = a.y > 8.5 && a.y < 75
      // Speed: ground displacement, median-smoothed (PRD F3).
      if (a.y > 8 && a.y < 90 && a.state === 'moving') {
        a.speedSamples.push(a.speed * 3.6 + this.rng.normal(0, 0.9))
        if (a.speedSamples.length > 15) a.speedSamples.shift()
        if (a.speedSamples.length >= 5) a.measuredKmh = median(a.speedSamples)
      }
      if (
        a.measuredKmh !== null &&
        a.speedSamples.length >= 8 &&
        a.y > 10 &&
        a.y < 70 &&
        a.measuredKmh > this.speedLimitKmh + 8 &&
        !a.emitted.has('overspeed')
      ) {
        a.emitted.add('overspeed')
        a.flags.add('overspeed')
        this.emit({
          type: 'overspeed',
          agentId: a.id,
          vehicleCls: a.kind as VehicleClass,
          plate: a.plate,
          confidence: a.conf,
          speedKmh: Math.round(a.measuredKmh),
          limitKmh: this.speedLimitKmh,
        })
      }
      // Helmet voting per head across frames (never a single frame).
      if (a.kind === 'two_wheeler' && inZone && !a.decided && a.state === 'moving') {
        a.voteFrames++
        for (const r of a.riders) {
          const correct = this.rng.chance(0.93)
          const sawHelmet = correct ? r.helmet : !r.helmet
          if (sawHelmet) r.votesHelmet++
          else r.votesNone++
        }
        if (a.voteFrames >= VOTES_NEEDED) this.decide(a)
      }
      if (a.kind === 'two_wheeler' && a.wrongSide && a.y < 90) {
        a.wrongDistance += a.speed * TICK
        if (a.wrongDistance >= 15 && !a.emitted.has('wrong_side')) {
          a.emitted.add('wrong_side')
          a.flags.add('wrong_side')
          this.emit({
            type: 'wrong_side',
            agentId: a.id,
            vehicleCls: 'two_wheeler',
            plate: a.plate,
            confidence: a.conf,
            distanceM: round(a.wrongDistance, 1),
            headingErrorDeg: Math.round(176 + this.rng.range(-3, 3)),
          })
        }
      }
      // Rider counter: every two-wheeler counts once at the counting line.
      if (a.kind === 'two_wheeler' && !a.counted && Math.abs(a.y - 26) < 1.2) {
        a.counted = true
        const helmeted = a.riders.filter((r) =>
          r.decided === 'unknown' ? r.helmet : r.decided === 'helmet',
        ).length
        this.counters.riders += a.riders.length
        this.counters.helmeted += helmeted
      }
    }
  }

  private decide(a: Agent) {
    a.decided = true
    let firstBare: SimRider | null = null
    for (const r of a.riders) {
      r.decided = r.votesHelmet >= r.votesNone ? 'helmet' : 'no_helmet'
      if (r.decided === 'no_helmet' && !firstBare) firstBare = r
    }
    if (firstBare) {
      a.flags.add('no_helmet')
      this.emit({
        type: 'no_helmet',
        agentId: a.id,
        vehicleCls: 'two_wheeler',
        plate: a.plate,
        confidence: round(Math.min(0.98, (firstBare.votesNone / a.voteFrames) * a.conf + 0.05), 2),
        votes: { frames: a.voteFrames, agreeing: firstBare.votesNone },
        seat: firstBare.seat,
        ridersOnVehicle: a.riders.length,
      })
    } else a.flags.add('compliant')
    if (a.riders.length >= 3 && !a.emitted.has('triple_riding')) {
      a.emitted.add('triple_riding')
      a.flags.add('triple_riding')
      this.emit({
        type: 'triple_riding',
        agentId: a.id,
        vehicleCls: 'two_wheeler',
        plate: a.plate,
        confidence: round(a.conf * 0.97, 2),
        votes: { frames: a.voteFrames, agreeing: a.voteFrames - this.rng.int(0, 1) },
        ridersOnVehicle: a.riders.length,
      })
    }
    if (a.phone && !a.emitted.has('phone_use')) {
      a.emitted.add('phone_use')
      a.flags.add('phone_use')
      this.emit({
        type: 'phone_use',
        agentId: a.id,
        vehicleCls: 'two_wheeler',
        plate: a.plate,
        confidence: round(a.conf * 0.8, 2),
        votes: { frames: a.voteFrames, agreeing: Math.round(a.voteFrames * 0.75) },
      })
    }
  }

  /* ---------------------------------------------------------------- crash */

  /**
   * Demo control: a two-wheeler already approaching on the near carriageway loses control a few
   * metres past the crossing, so the crash chain (alert, route, report) can be shown.
   * Returns false if a crash is already in progress.
   */
  stageCrash(): boolean {
    if (this.crashActive || this.pendingCrash) return false
    const eligible = (x: Agent, y0: number, y1: number) =>
      x.kind === 'two_wheeler' &&
      x.dir === 1 &&
      !x.wrongSide &&
      x.y > y0 &&
      x.y < y1 &&
      x.state === 'moving' &&
      x.riders.length > 0 &&
      x.speed > 3
    const now = this.agents.find((x) => eligible(x, 21, 42))
    if (now) {
      this.startCrash(now)
      return true
    }
    let a = this.agents.find((x) => eligible(x, 6, 21))
    if (!a) {
      a = this.makeAgent('two_wheeler', 0, 6.5, { riders: this.makeRiders(1, [true]) })
      a.desired = 34 / 3.6
      a.speed = a.desired
      this.agents.push(a)
    }
    a.willYield = false
    this.pendingCrash = a
    return true
  }

  get crashPending(): boolean {
    return this.pendingCrash !== null || this.crashActive !== null
  }

  clearCrash() {
    const crash = this.crashActive
    this.pendingCrash = null
    if (!crash) return
    this.agents = this.agents.filter(
      (a) => a !== crash && !(a.kind === 'person' && (a.state === 'down' || a.ped?.phase === 'crowd')),
    )
    this.crashActive = null
  }

  private startCrash(a: Agent) {
    a.state = 'crashing'
    a.flags.add('crash_candidate')
    a.speed = Math.max(a.speed, 8)
    this.crashActive = a
    this.crashT0 = this.t
    this.crashEmitted = false
    this.crowdSpawned = false
  }

  private fallDown(a: Agent) {
    a.state = 'down'
    a.speed = 0
    a.heading = a.dir === 1 ? 1.32 : -1.32
    a.H = 0.62
    const rider = this.makeAgent('person', null, a.y + 1.1, { x: a.x + 1.0, heading: 0.35 })
    rider.state = 'down'
    rider.H = 0.34
    rider.L = 1.7
    rider.W = 0.5
    rider.ped = { phase: 'crowd', wait: 0, toX: rider.x, walk: 0 }
    a.riders = []
    this.agents.push(rider)
  }

  crashSignals(): { signals: CrashSignal[]; score: number } | null {
    if (!this.crashActive) return null
    const s = this.t - this.crashT0
    const sig = (kind: CrashSignalKind, value: number, fired: boolean): CrashSignal => ({
      kind,
      value: round(fired ? value : value * 0.2, 2),
      fired,
    })
    const signals: CrashSignal[] = [
      sig('sudden_stop', 0.93, s >= 0.5),
      sig('fallen_two_wheeler', 0.88, s >= 1.3),
      sig('person_down', 0.82, s >= 1.7),
      sig('stillness', Math.min(1, Math.max(0, (s - 1) / 3)), s >= 3),
      sig('video_classifier', 0.86, s >= 2.1),
      sig('traffic_diverting', 0.64, s >= 4.5),
      sig('crowd_forming', 0.58, s >= 7),
      sig('track_collision', 0.12, false),
    ]
    const w: Partial<Record<CrashSignalKind, number>> = {
      sudden_stop: 0.18,
      fallen_two_wheeler: 0.2,
      person_down: 0.2,
      stillness: 0.14,
      video_classifier: 0.28,
    }
    const score = signals.reduce((acc, x) => acc + (x.fired ? (w[x.kind] ?? 0) * x.value : 0), 0)
    return { signals, score: round(Math.min(0.99, score / 0.9), 2) }
  }

  private updateCrash() {
    const pending = this.pendingCrash
    if (pending) {
      if (!this.agents.includes(pending)) this.pendingCrash = null
      else if (pending.y >= 24) {
        this.pendingCrash = null
        this.startCrash(pending)
      }
    }
    const a = this.crashActive
    if (!a) return
    const s = this.t - this.crashT0
    const res = this.crashSignals()
    if (res && !this.crashEmitted && res.score >= 0.75) {
      this.crashEmitted = true
      this.emit({
        type: 'crash',
        agentId: a.id,
        vehicleCls: 'two_wheeler',
        plate: a.plate,
        confidence: res.score,
        crash: {
          onset: this.crashT0,
          score: res.score,
          signals: res.signals,
          personsDown: 1,
          involved: [{ id: a.id, cls: 'two_wheeler', plate: a.plate }],
        },
      })
    }
    if (s > 6 && !this.crowdSpawned) {
      this.crowdSpawned = true
      for (let i = 0; i < 2; i++) {
        const p = this.makeAgent('person', null, a.y + this.rng.range(-4, 4), {
          x: -9 + this.rng.range(-0.4, 0.4),
        })
        p.ped = {
          phase: 'crowd',
          wait: 0,
          toX: a.x - 1.1 - i * 0.8,
          targetY: a.y + (i === 0 ? -1.2 : 1.8),
          walk: this.rng.range(1.1, 1.4),
        }
        this.agents.push(p)
      }
    }
    if (s > 55) this.clearCrash()
  }

  /* -------------------------------------------------------------- cleanup */

  private cleanup() {
    this.agents = this.agents.filter((a) => {
      if (a === this.crashActive || a.guest) return true
      if (a.kind === 'person') {
        if (a.state === 'down' || a.ped?.phase === 'crowd') return true
        return a.y > 5 && a.y < 80
      }
      return a.dir === 1 ? a.y < 260 : a.y > this.exitY
    })
  }

  private emit(e: Omit<SimEvent, 'simTime'>) {
    if (this.muted) return
    const full: SimEvent = { ...e, simTime: this.t }
    this.listeners.forEach((fn) => fn(full))
  }

  /* ---------------------------------------------------- overlay (contract) */

  /** World-space corners of an agent's 3D box (8 points), riders included for two-wheelers. */
  boxCorners(a: Agent): [number, number, number][] {
    const top = a.kind === 'two_wheeler' && a.riders.length > 0 ? 1.78 : a.H
    const c = Math.cos(a.heading)
    const s = Math.sin(a.heading)
    const hl = a.L / 2
    const hw = a.W / 2
    const pts: [number, number, number][] = []
    for (const [lx, ly] of [
      [-hw, -hl],
      [hw, -hl],
      [hw, hl],
      [-hw, hl],
    ]) {
      const wx = a.x + lx * c + ly * s
      const wy = a.y - lx * s + ly * c
      pts.push([wx, wy, 0], [wx, wy, top])
    }
    return pts
  }

  /**
   * Overlay frame in the DetectionFrame format, in pixels of the camera's frame (1920x1080 unless
   * another camera and size are given). Road users hidden behind the LED board are left out.
   */
  frame(cam: CameraModel = this.camera, size: { width: number; height: number } = FRAME): DetectionFrame {
    const objects: DetectedObject[] = []
    for (const a of this.agents) {
      if (a.y > 140 || a.y < 6) continue
      if (behindBoard(cam, a.x, a.y, a.H * 0.5)) continue
      const bbox = this.bboxOf(a, cam)
      if (!bbox) continue
      const [x1, y1, x2, y2] = bbox
      if (y2 - y1 < 7 || x2 < 0 || x1 > size.width || y1 > size.height) continue
      const obj: DetectedObject = {
        track_id: a.id,
        cls: a.kind,
        bbox: [Math.round(x1), Math.round(y1), Math.round(x2), Math.round(y2)],
        conf: round(a.conf, 2),
        flags: [...a.flags],
      }
      if (a.kind !== 'person' && a.measuredKmh !== null && a.state === 'moving')
        obj.speed_kmh = Math.round(a.measuredKmh)
      if (a.kind === 'two_wheeler' && a.riders.length > 0) {
        obj.riders = a.riders.map((r, i) => ({
          seat: r.seat,
          helmet: r.decided,
          bbox: this.headBox(a, i, cam) ?? undefined,
        }))
        if (!a.decided && a.voteFrames > 0) {
          const agreeing = a.riders.reduce(
            (m, r) => Math.min(m, Math.max(r.votesHelmet, r.votesNone)),
            Infinity,
          )
          obj.vote = { frames: a.voteFrames, agreeing, needed: VOTES_NEEDED }
        }
      }
      if (a.state === 'down' || a.state === 'crashing') {
        obj.flags = [...new Set([...(obj.flags ?? []), 'crash_candidate' as OverlayFlag])]
        obj.speed_kmh = null
      }
      objects.push(obj)
    }
    return { t: round(this.t, 2), objects }
  }

  bboxOf(a: Agent, cam: CameraModel = this.camera): [number, number, number, number] | null {
    let x1 = Infinity
    let y1 = Infinity
    let x2 = -Infinity
    let y2 = -Infinity
    for (const [X, Y, Z] of this.boxCorners(a)) {
      const p = project(cam, X, Y, Z)
      if (!p) return null
      x1 = Math.min(x1, p.u)
      y1 = Math.min(y1, p.v)
      x2 = Math.max(x2, p.u)
      y2 = Math.max(y2, p.v)
    }
    return [x1, y1, x2, y2]
  }

  /** World position of a rider's head (seat order along the bike). */
  headPos(a: Agent, i: number): [number, number, number] {
    const offsets = [0.13, -0.3, -0.67]
    const along = offsets[i] ?? -0.67
    return [a.x + Math.sin(a.heading) * along, a.y + Math.cos(a.heading) * along, i === 0 ? 1.57 : 1.61]
  }

  headBox(a: Agent, i: number, cam: CameraModel = this.camera): [number, number, number, number] | null {
    const [X, Y, Z] = this.headPos(a, i)
    const c = project(cam, X, Y, Z)
    const top = project(cam, X, Y, Z + 0.19)
    if (!c || !top) return null
    const r = Math.max(2, Math.abs(c.v - top.v))
    return [Math.round(c.u - r), Math.round(c.v - r), Math.round(c.u + r), Math.round(c.v + r)]
  }
}

function median(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

function round(v: number, d: number) {
  const f = 10 ** d
  return Math.round(v * f) / f
}
