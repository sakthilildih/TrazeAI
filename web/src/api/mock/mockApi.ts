/**
 * In-memory mock of the TRAZEAI server. Implements the same TrazeApi interface as the HTTP client,
 * so pages cannot tell the difference except through `api.mode` (which drives the DEMO DATA badge).
 */
import type { LiveStream, TrazeApi } from '../client'
import { ApiError } from '../client'
import type {
  AuditEntry,
  BoardDisplay,
  BoardPolicy,
  Camera,
  ClipEvent,
  ClipPlate,
  CrashEvent,
  CrashReport,
  DocumentCheck,
  EvidenceMoment,
  LatLon,
  LedMessage,
  NearestHospital,
  StreamMessage,
  StreamStatus,
  TrazeEvent,
} from '../types'
import { OSRM_URL } from '../config'
import { createRng, type Rng } from '../../lib/rng'
import { osrmRoute } from '../../lib/geo'
import { DISPATCH_LABEL, toIsoIst } from '../../lib/format'
import { defaultBoardPolicy, RESPONSE_ORDER } from '../../lib/boardPolicy'
import { fineTotal, FINED_PAPERS, finesFor } from '../../lib/fines'
import type { Agent, SimEvent } from '../../sim/simulation'
import { CLIP_CAMERAS, CLIPS, CRASH_CREDIT, clipUrl, loadClip, loadCrashPictures } from '../../lib/clips'
import { CAM01_TODAY_BASELINE, DEMO_OPERATOR, DEMO_REVIEWER, demoCameras } from './data'
import { checkFromPapers, crashEvent, documentEvent, exampleVehicle, eventFromClip, eventFromSim, makePlate, newId, randomEvent, simulatedVahan } from './factory'
import { ambulancesNear, hospitalsNear } from './roads'
import { ACCURACY } from '../../content/accuracy'
import { generateHistory } from './generators'

const clone = <T,>(v: T): T => structuredClone(v)
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms))
const latency = () => delay(90 + Math.random() * 160)

/** A plate from the simulation, or one from our own test video. */
export type PlateRead = { agent: Agent; cameraId: string } | { plate: ClipPlate; cameraId: string; folder: string }

export interface MockDemoControls {
  /** Stores a simulation event as a real-looking contract event and broadcasts it. */
  publishSimEvent(e: SimEvent, cameraId: string): TrazeEvent
  /** A violation in a real clip is on screen right now. It is in the queue already; this puts it on top again. */
  publishClipEvent(e: ClipEvent): TrazeEvent | null
  /** The camera read a number plate: its papers are checked, and an expired one becomes a case for an officer. */
  publishPlateRead(read: PlateRead): { check: DocumentCheck; event: TrazeEvent | null }
  /** While a simulation drives a camera, the random stream leaves that camera alone. 'all' stops it. */
  setSimulationCamera(cameraId: string | null): void
  /** Creates a crash alert directly (used when the Live simulation is not on screen). */
  stageCrash(cameraId: string): CrashEvent
  pushLed(msg: LedMessage): void
  /** Writes a board display (or a held-back message) to the board log and the event's audit trail. */
  logBoardDisplay(entry: Omit<BoardDisplay, 'id' | 'demo'>): BoardDisplay
  baseline: { riders: number; helmeted: number }
}

class MockStream implements LiveStream {
  private handlers = new Set<(m: StreamMessage) => void>()
  private timer: number | null = null
  private rng: Rng = createRng(Date.now() & 0xffff)
  simulationCamera: string | null = null
  private cameras: () => Camera[]
  private onEvent: (e: TrazeEvent, plateText: string | null) => void

  constructor(cameras: () => Camera[], onEvent: (e: TrazeEvent, plateText: string | null) => void) {
    this.cameras = cameras
    this.onEvent = onEvent
  }

  subscribe(h: (m: StreamMessage) => void) {
    this.handlers.add(h)
    if (this.timer === null) this.schedule()
    return () => {
      this.handlers.delete(h)
      if (this.handlers.size === 0 && this.timer !== null) {
        window.clearTimeout(this.timer)
        this.timer = null
      }
    }
  }
  onStatus() {
    return () => {}
  }
  status(): StreamStatus {
    return 'mock'
  }
  close() {
    if (this.timer !== null) window.clearTimeout(this.timer)
    this.timer = null
  }
  emit(m: StreamMessage) {
    this.handlers.forEach((h) => h(m))
  }
  private schedule() {
    this.timer = window.setTimeout(() => {
      const cams = this.simulationCamera === 'all' ? [] : this.cameras().filter((c) => c.status === 'online' && c.id !== this.simulationCamera)
      if (cams.length) {
        const cam = this.rng.pick(cams)
        const { event, plateText } = randomEvent(this.rng, cam, Date.now())
        this.onEvent(event, plateText)
      }
      this.schedule()
    }, this.rng.range(5200, 11000))
  }
}

export function createMockApi(): TrazeApi & { demo: MockDemoControls } {
  const loadedAt = Date.now()
  const demoCams = demoCameras()
  const cameras = [...demoCams, ...structuredClone(CLIP_CAMERAS)]
  const history = generateHistory(loadedAt, demoCams)
  const events = new Map<string, TrazeEvent>(history.events.map((e) => [e.id, e]))
  const plateTexts = history.plateTexts
  const audit: AuditEntry[] = history.events.flatMap((e) => e.audit)
  let led: LedMessage | null = null
  const policies = new Map<string, BoardPolicy>()
  for (const c of cameras) if (c.led_board_id) policies.set(c.led_board_id, defaultBoardPolicy(c.led_board_id, toIsoIst(loadedAt)))
  const displays: BoardDisplay[] = []
  const policyFor = (cameraId: string) => {
    const board = cameras.find((c) => c.id === cameraId)?.led_board_id
    return (board && policies.get(board)) || defaultBoardPolicy('default')
  }

  const camera = (id: string) => {
    const c = cameras.find((x) => x.id === id)
    if (!c) throw new ApiError(404, `Unknown camera ${id}`)
    return c
  }
  const getEvent = (id: string) => {
    const e = events.get(id)
    if (!e) throw new ApiError(404, `Unknown event ${id}`)
    return e
  }
  const addAudit = (e: TrazeEvent, entry: Omit<AuditEntry, 'id' | 'event_id'>) => {
    const full: AuditEntry = { id: newId('aud'), event_id: e.id, ...entry }
    e.audit.push(full)
    audit.push(full)
    return full
  }
  const store = (e: TrazeEvent, plateText: string | null) => {
    events.set(e.id, e)
    if (plateText) plateTexts.set(e.id, plateText)
    audit.push(...e.audit)
  }

  let crashPictures: EvidenceMoment[] | null = null
  void loadCrashPictures().then((m) => (crashPictures = m))

  // What the engine found in the real clips is in the queue from the start, at the time the engine found it.
  const clipsFiled = Promise.all(
    CLIPS.map(async (clip) => {
      const state = await loadClip(clip)
      if (state.status !== 'ready' && state.status !== 'no_video') return
      const { file } = state
      const made = Math.min(Date.parse(file.made_at ?? '') || loadedAt, loadedAt)
      for (const e of file.events ?? []) store(eventFromClip(e, clip.cameraId, clipUrl(clip, ''), file.source.credit, made - (file.source.duration_s - e.t) * 1000), null)
    }),
  )

  const stream = new MockStream(
    () => demoCams,
    (e, plateText) => {
      store(e, plateText)
      stream.emit({ kind: 'event.created', data: clone(e) })
    },
  )
  const updated = (e: TrazeEvent) => stream.emit({ kind: 'event.updated', data: clone(e) })

  async function nearest(at: LatLon, limit = 3): Promise<NearestHospital[]> {
    return Promise.all(
      hospitalsNear(at, limit).map(async (h) => {
        if (!OSRM_URL) return h
        try {
          return { ...h, route: await osrmRoute(OSRM_URL, at, h) }
        } catch {
          return h // the stored route, or the straight-line estimate
        }
      }),
    )
  }

  const api: TrazeApi & { demo: MockDemoControls } = {
    mode: 'mock',
    async health() {
      return { version: 'mock', mode: 'mock' }
    },
    async listCameras() {
      await latency()
      return clone(cameras)
    },
    async listEvents(q = {}) {
      await Promise.all([latency(), clipsFiled])
      let list = [...events.values()]
      if (q.types?.length) list = list.filter((e) => q.types!.includes(e.type))
      if (q.camera_id) list = list.filter((e) => e.camera_id === q.camera_id)
      if (q.status?.length) list = list.filter((e) => q.status!.includes(e.review.status))
      if (q.since) list = list.filter((e) => e.ts >= q.since!)
      list.sort((a, b) => b.ts.localeCompare(a.ts))
      return clone(list.slice(0, q.limit ?? 500))
    },
    async getEvent(id) {
      await latency()
      return clone(getEvent(id))
    },
    async reviewEvent(id, decision, reason) {
      await latency()
      const e = getEvent(id)
      if (e.review.status === 'not_required') throw new ApiError(409, 'This event does not need review')
      const at = toIsoIst(Date.now())
      const status = decision === 'approve' ? 'approved' : 'rejected'
      e.review = { status, by: DEMO_REVIEWER.name, at, reason }
      addAudit(e, { at, actor: DEMO_REVIEWER.name, role: 'reviewer', action: status, note: reason })
      if (status === 'approved') {
        // Graduated response from the board policy. Simulated: nothing is sent or issued.
        const pol = policyFor(e.camera_id)
        let level = RESPONSE_ORDER.indexOf(pol.response_mode)
        const plate = plateTexts.get(id)
        let repeat = false
        if (pol.escalate_repeat_offenders && plate) {
          repeat = [...events.values()].some(
            (x) => x.id !== id && x.review.status === 'approved' && plateTexts.get(x.id) === plate,
          )
          if (repeat) level = Math.min(2, level + 1)
        }
        const actor = 'TRAZEAI response (simulated)'
        if (level >= 1)
          addAudit(e, {
            at,
            actor,
            role: 'system',
            action: 'sms_warning',
            note: `SMS warning to the registered owner. Simulated: nothing was sent.${repeat ? ' Escalated: repeat offender.' : ''}`,
          })
        if (level >= 2)
          addAudit(e, {
            at,
            actor,
            role: 'system',
            action: 'echallan',
            note: `${fineTotal(finesFor(e)) ?? 'Fine'}, ${finesFor(e).map((f) => `section ${f.section}`).join(' and ')}. Simulated: nothing was sent.`,
          })
      }
      updated(e)
      return clone(e)
    },
    async revealEvidence(id, reason) {
      await latency()
      const e = getEvent(id)
      if (cameras.find((c) => c.id === e.camera_id)?.stream.public_sample)
        throw new ApiError(403, 'Reveal is refused for public sample footage: faces and plates stay masked')
      const at = Date.now()
      const entry = addAudit(e, {
        at: toIsoIst(at),
        actor: DEMO_REVIEWER.name,
        role: 'reviewer',
        action: 'revealed',
        note: reason,
      })
      updated(e)
      const revealed = clone(e)
      if (revealed.vehicle?.plate) revealed.vehicle.plate.text = plateTexts.get(id) ?? null
      return {
        event: revealed,
        media: {
          snapshot_url: `mock://evidence/${id}/snapshot-unblurred.jpg`,
          plate_crop_url: e.evidence.plate_crop_url ? `mock://evidence/${id}/plate-unblurred.jpg` : null,
          expires_at: toIsoIst(at + 60000),
        },
        audit: clone(entry),
      }
    },
    async reblurEvidence(id) {
      const e = getEvent(id)
      const entry = addAudit(e, {
        at: toIsoIst(Date.now()),
        actor: DEMO_REVIEWER.name,
        role: 'reviewer',
        action: 'reblurred',
      })
      updated(e)
      return clone(entry)
    },
    async listAudit(q = {}) {
      await latency()
      const list = q.event_id ? audit.filter((a) => a.event_id === q.event_id) : audit
      return clone([...list].sort((a, b) => b.at.localeCompare(a.at)).slice(0, q.limit ?? 200))
    },
    async acknowledgeCrash(id) {
      await latency()
      const e = getEvent(id)
      if (e.type !== 'crash') throw new ApiError(400, 'Not a crash event')
      const at = toIsoIst(Date.now())
      if (e.details.alert.status === 'new') {
        e.details.alert = { ...e.details.alert, status: 'acknowledged', acknowledged_at: at, acknowledged_by: DEMO_OPERATOR.name }
        addAudit(e, { at, actor: DEMO_OPERATOR.name, role: 'operator', action: 'acknowledged' })
        updated(e)
      }
      return clone(e)
    },
    async closeFalseAlarm(id) {
      await latency()
      const e = getEvent(id)
      if (e.type !== 'crash') throw new ApiError(400, 'Not a crash event')
      const at = toIsoIst(Date.now())
      e.details.alert = { ...e.details.alert, status: 'closed' }
      e.review = { status: 'rejected', by: DEMO_OPERATOR.name, at, reason: 'False alarm' }
      addAudit(e, { at, actor: DEMO_OPERATOR.name, role: 'operator', action: 'rejected', note: 'False alarm. Nobody was called.' })
      updated(e)
      return clone(e)
    },
    async dispatchCrash(id, targets) {
      await delay(500 + Math.random() * 300)
      const e = getEvent(id)
      if (e.type !== 'crash') throw new ApiError(400, 'Not a crash event')
      const now = Date.now()
      const at = toIsoIst(now)
      for (const target of targets)
        e.details.dispatch.push({ target, channel: 'webhook', at, simulated: true, status: 'sent' })
      let note = `Simulated: ${targets.map((t) => DISPATCH_LABEL[t]).join(', ')}`
      if (targets.includes('108') && !e.details.ambulance) {
        const [ambulance] = ambulancesNear(e.details.location, 1)
        const [hospital] = await nearest(e.details.location, 1)
        e.details.ambulance = {
          id: ambulance.id,
          name: ambulance.name,
          called_at: at,
          accepted_at: toIsoIst(now + 2600, true),
          to_crash: ambulance.route,
          hospital: { id: hospital.id, name: hospital.name },
          to_hospital: hospital.route,
          simulated: true,
        }
        note = `Simulated call to ${ambulance.name}, with the location`
      }
      e.details.alert = { ...e.details.alert, status: 'dispatched' }
      addAudit(e, {
        at,
        actor: DEMO_OPERATOR.name,
        role: 'operator',
        action: 'dispatched',
        note,
      })
      updated(e)
      return clone(e)
    },
    async getCrashReport(id) {
      await latency()
      const e = getEvent(id)
      if (e.type !== 'crash') throw new ApiError(400, 'Not a crash event')
      const at = toIsoIst(Date.now())
      if (!e.details.alert.report_generated_at) {
        e.details.alert = { ...e.details.alert, report_generated_at: at }
        addAudit(e, { at, actor: DEMO_OPERATOR.name, role: 'operator', action: 'report_generated' })
        updated(e)
      }
      const cam = camera(e.camera_id)
      const report: CrashReport = {
        id: `rpt_${e.id.slice(4)}`,
        generated_at: at,
        generated_by: DEMO_OPERATOR.name,
        event: clone(e),
        camera: {
          id: cam.id,
          name: cam.name,
          lat: cam.lat,
          lon: cam.lon,
          scene: cam.scene,
          speed_limit_kmh: cam.speed_limit_kmh,
        },
        hospitals: await nearest(e.details.location, 3),
        simulated_services: ['Vahan document check', '108 / 112 / police dispatch', 'Hospital list and routing'],
        demo: true,
      }
      return report
    },
    async nearestHospitals(at, limit = 3) {
      await latency()
      return nearest(at, limit)
    },
    async nearestAmbulances(at, limit = 3) {
      await latency()
      return ambulancesNear(at, limit)
    },
    async listDocumentFlags() {
      await latency()
      const rng = createRng(2026)
      const seen = new Set<string>()
      const out: DocumentCheck[] = []
      for (const e of events.values()) {
        const text = plateTexts.get(e.id)
        if (!e.documents || !text || seen.has(text)) continue
        if (e.documents.documents.some((d) => d.status !== 'valid')) {
          seen.add(text)
          out.push(e.documents)
        }
      }
      while (out.length < 36) {
        const p = makePlate(rng)
        if (seen.has(p.text)) continue
        seen.add(p.text)
        const cls = rng.weighted([
          ['two_wheeler', 55],
          ['car', 25],
          ['three_wheeler', 12],
          ['truck', 8],
        ] as const)
        const check = simulatedVahan(p.text, cls, loadedAt)
        if (check.documents.some((d) => d.status !== 'valid')) out.push(check)
      }
      return clone(out)
    },
    async lookupDocuments(plate) {
      await delay(300 + Math.random() * 250)
      const norm = plate.toUpperCase().replace(/[^A-Z0-9]/g, '')
      const m = norm.match(/^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/)
      if (!m) throw new ApiError(422, 'Enter a plate like TN 09 AB 1234')
      const text = `${m[1]} ${m[2].padStart(2, '0')} ${m[3] || 'X'} ${m[4].padStart(4, '0')}`
      return exampleVehicle(text, Date.now()) ?? simulatedVahan(text, 'two_wheeler')
    },
    async getAccuracy() {
      await latency()
      return clone(ACCURACY)
    },
    async getLedMessage(boardId) {
      return (
        led ?? {
          board_id: boardId,
          lines: ['RIDE SAFE', 'WEAR YOUR HELMET'],
          tone: 'green',
          kind: 'idle',
        }
      )
    },
    async getBoardPolicy(boardId) {
      await latency()
      return clone(policies.get(boardId) ?? defaultBoardPolicy(boardId, toIsoIst(loadedAt)))
    },
    async saveBoardPolicy(policy) {
      await latency()
      const saved: BoardPolicy = { ...clone(policy), updated_at: toIsoIst(Date.now()), updated_by: DEMO_OPERATOR.name }
      policies.set(policy.board_id, saved)
      return clone(saved)
    },
    async listBoardDisplays(boardId, q = {}) {
      await latency()
      return clone(displays.filter((d) => d.board_id === boardId).slice(-(q.limit ?? 200)).reverse())
    },
    async retractBoardDisplay(displayId) {
      await latency()
      const d = displays.find((x) => x.id === displayId)
      if (!d) throw new ApiError(404, `Unknown board display ${displayId}`)
      if (d.status === 'shown') {
        const at = toIsoIst(Date.now())
        d.status = 'retracted'
        d.retracted = { at, by: DEMO_OPERATOR.name, reason: 'false_alarm' }
        const e = d.event_id ? events.get(d.event_id) : undefined
        if (e) {
          addAudit(e, {
            at,
            actor: DEMO_OPERATOR.name,
            role: 'operator',
            action: 'board_retracted',
            note: `False alarm. Board had shown: ${d.lines.join(' / ')}`,
          })
          updated(e)
        }
        stream.emit({ kind: 'board.display', data: clone(d) })
      }
      return clone(d)
    },
    stream: () => stream,
    demo: {
      baseline: CAM01_TODAY_BASELINE,
      publishSimEvent(e, cameraId) {
        const { event, plateText } = eventFromSim(e, camera(cameraId), Date.now())
        store(event, plateText)
        stream.emit({ kind: 'event.created', data: clone(event) })
        return clone(event)
      },
      publishClipEvent(e) {
        const event = events.get(e.id)
        if (!event) return null
        if (event.review.status === 'pending' || event.review.status === 'not_required') event.ts = toIsoIst(Date.now())
        stream.emit({ kind: 'event.created', data: clone(event) })
        return clone(event)
      },
      publishPlateRead(read) {
        const now = Date.now()
        const clip = 'plate' in read ? read.plate : null
        const agent = 'agent' in read ? read.agent : null
        const text = clip?.text ?? agent?.plate?.text ?? ''
        const check = clip ? checkFromPapers(clip, now) : simulatedVahan(text, agent!.kind as DocumentCheck['vehicle_cls'], now)
        const expired = check.documents.filter((d) => d.status === 'expired' && FINED_PAPERS.includes(d.kind)).map((d) => d.kind)
        if (!expired.length) return { check, event: null }
        const id = clip?.id ?? newId('evt')
        const known = events.get(id)
        if (known) {
          stream.emit({ kind: 'event.created', data: clone(known) })
          return { check, event: clone(known) }
        }
        const folder = 'folder' in read ? read.folder : ''
        const event = documentEvent({
          id,
          cameraId: read.cameraId,
          check,
          expired,
          trackId: clip?.track_id ?? agent!.id,
          confidence: clip?.confidence ?? agent!.conf,
          votes: clip?.votes ?? { frames: 12, agreeing: 11 },
          evidence: clip
            ? { snapshot_url: folder + clip.picture, close_up_url: folder + clip.close_up, board_url: null, subject_box: clip.box, clip_url: null, plate_crop_url: folder + clip.plate_picture, blurred: true }
            : undefined,
          nowMs: now,
        })
        store(event, text)
        stream.emit({ kind: 'event.created', data: clone(event) })
        return { check, event: clone(event) }
      },
      setSimulationCamera(cameraId) {
        stream.simulationCamera = cameraId
      },
      stageCrash(cameraId) {
        const cam = camera(cameraId)
        const rng = createRng(Date.now() & 0xffffff)
        const now = Date.now()
        const ev = crashEvent({
          camera: cam,
          onsetMs: now - rng.range(2.3, 3.4) * 1000,
          alertMs: now,
          score: rng.range(0.8, 0.9),
          vehicles: [
            { track_id: rng.int(100, 999), cls: 'two_wheeler', plate: makePlate(rng) },
            { track_id: rng.int(100, 999), cls: 'car', plate: makePlate(rng) },
          ],
          rng,
        })
        if (crashPictures) ev.evidence = { ...ev.evidence, moments: crashPictures, credit: CRASH_CREDIT }
        store(ev, null)
        stream.emit({ kind: 'event.created', data: clone(ev) })
        return clone(ev)
      },
      pushLed(msg) {
        led = msg
        stream.emit({ kind: 'led.message', data: clone(msg) })
      },
      logBoardDisplay(entry) {
        const d: BoardDisplay = { ...clone(entry), id: newId('led'), demo: true }
        displays.push(d)
        if (displays.length > 500) displays.shift()
        const e = d.event_id ? events.get(d.event_id) : undefined
        if (e && d.status === 'shown') {
          addAudit(e, {
            at: d.at,
            actor: 'LED board (demo)',
            role: 'system',
            action: 'board_displayed',
            note: `${d.board_id.toUpperCase()} showed: ${d.lines.join(' / ')}${d.photo !== 'off' ? `, with photo (${d.photo === 'faces_visible' ? 'faces visible' : 'faces blurred'})` : ''}`,
          })
          updated(e)
        }
        stream.emit({ kind: 'board.display', data: clone(d) })
        return clone(d)
      },
    },
  }
  return api
}
