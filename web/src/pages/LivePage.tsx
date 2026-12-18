import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { EyeOff, Pause, Play, Siren } from 'lucide-react'
import { api, demo } from '../api'
import type { BoardDisplay, LedMessage, TrazeEvent } from '../api/types'
import { Simulation, type SimEvent } from '../sim/simulation'
import { CAM01_TODAY_BASELINE } from '../api/mock/data'
import { LedController, ledForEvent, positiveMessages, type BoardItem } from '../lib/led'
import { confirmationGate, defaultBoardPolicy, plateForBoard } from '../lib/boardPolicy'
import { toIsoIst } from '../lib/format'
import { useImage } from '../lib/image'
import { useNow, useReducedMotion } from '../lib/hooks'
import { getStoredEvent, onLedMessage } from '../store/events'
import { useBoard } from '../store/board'
import { useCameras } from '../store/cameras'
import { pushToast } from '../store/toasts'
import { VideoOverlayPlayer, type FootageFlag, type PlayerMode } from '../components/video/VideoOverlayPlayer'
import { LedPanel } from '../components/led/LedMatrix'
import type { LedContent } from '../components/led/matrix'
import { BoardPolicyPanel } from '../components/led/BoardPolicyPanel'
import { BoardLog } from '../components/led/BoardLog'
import { rememberMoment, riderPicture } from '../components/events/picture'
import { EventFeed } from '../components/events/EventFeed'
import { Button, ProvenanceBadge, Segmented } from '../components/ui/primitives'
import { OVERLAY_COLOURS } from '../sim/render'
import { PHOTO_LABEL, PLATE_LABEL } from '../lib/boardPolicy'

const CAMERA_ID = 'cam-01'
const BOARD_ID = 'led-01'
const BOARD_TYPES = ['no_helmet', 'triple_riding', 'wrong_side', 'overspeed', 'fail_to_yield', 'crash'] as const

function Legend() {
  const items: [string, string, 'box' | 'bracket'][] = [
    ['Violation', OVERLAY_COLOURS.violation, 'box'],
    ['Warning', OVERLAY_COLOURS.warning, 'box'],
    ['Helmet worn', OVERLAY_COLOURS.safe, 'bracket'],
    ['Pedestrian', OVERLAY_COLOURS.person, 'bracket'],
    ['Tracked', OVERLAY_COLOURS.neutral, 'bracket'],
  ]
  return (
    <ul aria-label="Overlay colours" className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-[8px] bg-asphalt px-3.5 py-2 text-[13px] text-white">
      {items.map(([label, colour, kind]) => (
        <li key={label} className="flex items-center gap-1.5">
          <svg aria-hidden viewBox="0 0 14 14" className="size-3.5">
            {kind === 'box' ? (
              <rect x="1.5" y="1.5" width="11" height="11" rx="1" fill="none" stroke={colour} strokeWidth="2" />
            ) : (
              <path d="M1.5 5V1.5H5M9 1.5h3.5V5M12.5 9v3.5H9M5 12.5H1.5V9" fill="none" stroke={colour} strokeWidth="1.8" />
            )}
          </svg>
          {label}
        </li>
      ))}
    </ul>
  )
}

function logDisplay(entry: Omit<BoardDisplay, 'id' | 'demo'>): string | undefined {
  return demo?.logBoardDisplay(entry).id
}

export default function LivePage() {
  const cameras = useCameras()
  const camera = cameras?.find((c) => c.id === CAMERA_ID)
  const board = useBoard(BOARD_ID)
  const policy = board.policy ?? defaultBoardPolicy(BOARD_ID)
  const reduced = useReducedMotion()
  const now = useNow()
  const [mode, setMode] = useState<PlayerMode>('simulation')
  const [paused, setPaused] = useState(reduced)
  const [stagedAt, setStagedAt] = useState(0)
  const [sim] = useState(
    () =>
      new Simulation({
        seed: 7,
        scripted: true,
        warmup: 20,
        baseline: demo?.baseline ?? CAM01_TODAY_BASELINE,
        featuredDistrict: '74',
      }),
  )
  const [led] = useState(() => new LedController(() => positiveMessages(BOARD_ID, demo ? (sim.compliancePct ?? 87) : null, !!demo)))
  const ledMsg = useSyncExternalStore(led.subscribe, led.getSnapshot, led.getSnapshot)
  const policyRef = useRef(policy)
  const modeRef = useRef(mode)

  useEffect(() => {
    policyRef.current = policy
    led.configure({ displaySeconds: policy.display_seconds, queueLimit: policy.queue_limit })
  }, [policy, led])

  useEffect(() => {
    modeRef.current = mode
  }, [mode])

  // Every message that goes on the board (or is dropped from the queue) is logged (mock mode).
  useEffect(() => {
    if (!demo) return
    const entry = (item: BoardItem, status: BoardDisplay['status'], held_reason?: string): Omit<BoardDisplay, 'id' | 'demo'> => ({
      board_id: BOARD_ID,
      camera_id: item.meta?.camera_id ?? CAMERA_ID,
      event_id: item.msg.event_id ?? null,
      at: toIsoIst(Date.now()),
      status,
      lines: item.msg.lines,
      tone: item.msg.tone,
      kind: item.msg.kind,
      plate: item.meta?.plate ?? 'hidden',
      photo: item.meta?.photo ?? 'off',
      override: item.meta?.override,
      held_reason,
    })
    led.setHooks({
      onShow: (item) => logDisplay(entry(item, 'shown')),
      onDrop: (item, reason) => {
        logDisplay(entry(item, 'held', reason))
      },
    })
    return () => led.setHooks({})
  }, [led])

  /** Applies the board policy to an event and queues the message. */
  const boardEvent = useCallback(
    (ev: TrazeEvent, plateText: string | null) => {
      if (!(BOARD_TYPES as readonly string[]).includes(ev.type)) return
      const pol = policyRef.current
      const plateLine = plateForBoard(plateText, ev.vehicle?.plate?.masked ?? null, pol.plate)
      const msg = ledForEvent(ev.type, BOARD_ID, {
        plate: plateLine,
        speedKmh: ev.type === 'overspeed' ? ev.details.speed_kmh : null,
        eventId: ev.id,
      })
      if (!msg) return
      const photo = msg.kind === 'violation' ? pol.photo : 'off'
      const item: BoardItem = {
        msg: photo === 'off' ? msg : { ...msg, photo: { event_id: ev.id, faces: photo === 'faces_visible' ? 'visible' : 'blurred' } },
        meta: { camera_id: ev.camera_id, plate: msg.kind === 'violation' ? pol.plate : 'hidden', photo },
      }
      const held = confirmationGate(ev, pol)
      if (held) {
        logDisplay({
          board_id: BOARD_ID,
          camera_id: ev.camera_id,
          event_id: ev.id,
          at: toIsoIst(Date.now()),
          status: 'held',
          lines: msg.lines,
          tone: msg.tone,
          kind: msg.kind,
          plate: item.meta!.plate,
          photo,
          held_reason: held,
        })
        return
      }
      led.push(item)
    },
    [led],
  )

  // Simulation events become demo events (mock mode only) and board messages.
  useEffect(() => {
    if (mode !== 'simulation') return
    demo?.setSimulationCamera(CAMERA_ID)
    const off = sim.on((e: SimEvent) => {
      if (!demo) return
      const ev = demo.publishSimEvent(e, CAMERA_ID)
      rememberMoment(ev.id, sim.agents, e.agentId, sim.t)
      boardEvent(ev, e.plate?.text ?? null)
    })
    return () => {
      off()
      demo?.setSimulationCamera(null)
    }
  }, [sim, mode, boardEvent])

  // Footage (public sample clip): plates masked and faces blurred on the board, whatever the policy.
  const onFootageFlag = useCallback(
    (f: FootageFlag) => {
      if (!demo) return
      const type = f.flag === 'no_helmet' || f.flag === 'triple_riding' || f.flag === 'wrong_side' || f.flag === 'overspeed' ? f.flag : null
      if (!type) return
      const msg = ledForEvent(type, BOARD_ID, { plate: null, speedKmh: f.speed_kmh })
      if (!msg) return
      const pol = policyRef.current
      const photo = msg.kind === 'violation' && pol.photo !== 'off' ? 'faces_blurred' : 'off'
      const withPhoto: LedMessage =
        photo === 'off' ? msg : { ...msg, photo: f.snapshot ? { url: f.snapshot, faces: 'blurred' } : null }
      led.push({
        msg: withPhoto,
        meta: { camera_id: CAMERA_ID, plate: 'masked', photo, override: 'public_sample_footage' },
      })
    },
    [led],
  )

  // Live mode: the server decides what the board shows.
  useEffect(() => {
    if (demo) return
    let alive = true
    api
      .getLedMessage(BOARD_ID)
      .then((m) => {
        if (alive) led.set(m)
      })
      .catch(() => {})
    const off = onLedMessage((m) => {
      if (m.board_id === BOARD_ID) led.set(m)
    })
    return () => {
      alive = false
      off()
    }
  }, [led])

  useEffect(() => {
    const t = window.setInterval(() => led.tick(), 1000)
    return () => window.clearInterval(t)
  }, [led])

  const crashCooldown = Math.max(0, 60 - Math.floor((now - stagedAt) / 1000))
  const stageCrash = () => {
    if (!demo) return
    if (mode === 'simulation') {
      if (!sim.stageCrash()) {
        pushToast({ tone: 'info', title: 'A crash is already playing out in the simulation' })
        return
      }
      if (paused) setPaused(false)
    } else {
      const ev = demo.stageCrash(CAMERA_ID)
      boardEvent(ev, null)
    }
    setStagedAt(Date.now())
    pushToast({ tone: 'sim', title: 'Crash staged', body: 'A simulated crash will raise an alert in a few seconds.' })
  }

  const speedLimit = camera?.speed_limit_kmh ?? 40
  const footage = mode === 'footage'
  const photoPanel = policy.photo !== 'off'
  const snapshot = useImage(ledMsg.photo?.url ?? null)
  const boardPhoto = useMemo(() => {
    const photo = ledMsg.photo
    const event = photo?.event_id ? getStoredEvent(photo.event_id) : undefined
    return photo && event ? riderPicture(event, { size: 184, blurred: photo.faces === 'blurred' }) : snapshot
  }, [ledMsg, snapshot])
  // one object per message: the board in the 3D picture wipes whenever it gets a new one
  const boardContent = useMemo<LedContent>(
    () => ({ lines: ledMsg.lines, tone: ledMsg.tone, kind: ledMsg.kind, photo: boardPhoto, panel: photoPanel, speedLimit }),
    [ledMsg, boardPhoto, photoPanel, speedLimit],
  )
  const camName = camera?.name ?? 'Demo Camera 01'

  return (
    <div className="space-y-6">
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px] min-[1700px]:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-3">
          <div className="mx-auto w-full max-w-[calc((100vh-400px)*16/9)] min-w-[min(100%,640px)]">
            <VideoOverlayPlayer
              mode={mode}
              sim={sim}
              paused={paused}
              led={boardContent}
              cameraName={camName}
              speedLimitKmh={speedLimit}
              onFootageFlag={onFootageFlag}
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
            <Segmented
              label="Video source"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'simulation', label: 'Simulation' },
                { value: 'footage', label: 'Footage' },
              ]}
            />
            {mode === 'simulation' ? (
              <Button variant="secondary" size="md" icon={paused ? Play : Pause} onClick={() => setPaused((p) => !p)}>
                {paused ? 'Play' : 'Pause'}
              </Button>
            ) : null}
            {demo ? (
              <Button
                variant="secondary"
                icon={Siren}
                onClick={stageCrash}
                disabled={crashCooldown > 0 && stagedAt > 0}
                title="Demo control: plays a simulated crash so the alert, route and report can be shown."
                className="[&>svg]:text-violation"
              >
                {crashCooldown > 0 && stagedAt > 0 ? `Crash staged (${crashCooldown} s)` : 'Stage a crash (demo)'}
              </Button>
            ) : null}
          </div>
          <Legend />

          <div className="grid items-center gap-x-6 gap-y-3 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <LedPanel content={boardContent} />
            <section aria-labelledby="board-now" className="text-[14px] leading-snug text-fg-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 id="board-now" className="panel-title">
                  On the board now
                </h2>
                {ledMsg.demo ? (
                  <ProvenanceBadge
                    kind="demo_value"
                    size="sm"
                    title="The helmet rate comes from the simulation's rider counter plus a demo baseline. Not a measured result."
                  />
                ) : null}
              </div>
              <p className="mt-1.5">On-screen copy of LED board 01 beside {camName}.</p>
              {footage ? (
                <p className="mt-1 flex items-start gap-1.5 font-semibold text-fg">
                  <EyeOff aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                  Faces and plates masked: public sample footage
                </p>
              ) : (
                <p className="mt-1">
                  Plate: {PLATE_LABEL[policy.plate].toLowerCase()}. Photo: {PHOTO_LABEL[policy.photo].toLowerCase()}
                  {photoPanel && demo ? ' (an illustration in this demo)' : ''}.
                </p>
              )}
              {ledMsg.demo ? <p className="mt-1">The helmet rate is a demo value from the simulation&apos;s rider counter.</p> : null}
            </section>
          </div>
        </div>

        <EventFeed cameraId={CAMERA_ID} className="xl:sticky xl:top-[97px] xl:h-[calc(100vh-121px)]" />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
        {board.policy ? (
          <BoardPolicyPanel key={board.policy.updated_at} policy={board.policy} footageOverride={footage} />
        ) : (
          <div className="panel p-5 text-[14px] text-fg-2">Loading the board policy…</div>
        )}
        <BoardLog displays={board.displays} onRetracted={(id) => led.retract(id)} />
      </div>
    </div>
  )
}
