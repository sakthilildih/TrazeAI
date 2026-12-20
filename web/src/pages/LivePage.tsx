import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useSearchParams } from 'react-router'
import { ExternalLink, EyeOff, Pause, Play } from 'lucide-react'
import { api, demo } from '../api'
import type { BoardDisplay, ClipEvent, ClipPlate, TrazeEvent } from '../api/types'
import { LedController, ledForEvent, positiveMessages, type BoardItem } from '../lib/led'
import { boardSender } from '../lib/boardChannel'
import { confirmationGate, defaultBoardPolicy, plateForBoard } from '../lib/boardPolicy'
import { toIsoIst } from '../lib/format'
import { useImage } from '../lib/image'
import { useReducedMotion } from '../lib/hooks'
import { onLedMessage } from '../store/events'
import { useBoard } from '../store/board'
import { useCameras } from '../store/cameras'
import { CLIPS, clipUrl, isRoadTest, useClip } from '../lib/clips'
import { ClipMissing, ClipView } from '../components/video/ClipView'
import { LedPanel } from '../components/led/LedMatrix'
import type { LedContent } from '../components/led/matrix'
import { BoardPolicyPanel } from '../components/led/BoardPolicyPanel'
import { BoardLog } from '../components/led/BoardLog'
import { EventFeed } from '../components/events/EventFeed'
import { PlateCheck, type PlateRead } from '../components/events/PlateCheck'
import { Button, Segmented } from '../components/ui/primitives'
import { OVERLAY_COLOURS } from '../lib/overlay'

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
  // The first choice is a real road video. ?source= keeps the choice in the address.
  const [params, setParams] = useSearchParams()
  const asked = params.get('source')
  const [street, mumbai] = [useClip(CLIPS.find((c) => c.own)), useClip(CLIPS.find((c) => c.key === 'mumbai'))]
  const clips = CLIPS.filter((c) => (!c.own || street.status === 'ready') && (c.key !== 'mumbai' || mumbai.status === 'ready'))
  const clip = CLIPS.find((c) => c.key === asked) ?? CLIPS[0]
  const source = clip.key
  const start = Number(params.get('t')) || 0
  const clipState = useClip(clip)
  const cameraId = clip.cameraId
  const camera = cameras?.find((c) => c.id === cameraId)
  const board = useBoard(BOARD_ID)
  const policy = board.policy ?? defaultBoardPolicy(BOARD_ID)
  const reduced = useReducedMotion()
  const [paused, setPaused] = useState(reduced)
  const [led] = useState(() => new LedController(() => positiveMessages(BOARD_ID, null, false)))
  const ledMsg = useSyncExternalStore(led.subscribe, led.getSnapshot, led.getSnapshot)
  const policyRef = useRef(policy)
  const [plate, setPlate] = useState<{ source: string; read: PlateRead } | null>(null)

  useEffect(() => {
    policyRef.current = policy
    led.configure({ displaySeconds: policy.display_seconds, queueLimit: policy.queue_limit })
  }, [policy, led])

  useEffect(() => {
    led.restart(() => positiveMessages(BOARD_ID, null, false))
  }, [source, led])

  // Every message that goes on the board (or is dropped from the queue) is logged (mock mode).
  useEffect(() => {
    if (!demo) return
    const entry = (item: BoardItem, status: BoardDisplay['status'], held_reason?: string): Omit<BoardDisplay, 'id' | 'demo'> => ({
      board_id: BOARD_ID,
      camera_id: item.meta?.camera_id ?? CLIPS[0].cameraId,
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

  const onBoard = useRef(new Map<string, number>())

  /** Applies the board policy to an event and queues the message. On a public clip the plate stays off and faces stay blurred. */
  const boardEvent = useCallback(
    (ev: TrazeEvent, plateText: string | null) => {
      if (!(BOARD_TYPES as readonly string[]).includes(ev.type)) return
      const pol = policyRef.current
      const closeUp = ev.evidence.board_url
      const msg = ledForEvent(ev.type, BOARD_ID, {
        plate: plateForBoard(plateText, ev.vehicle?.plate?.masked ?? null, pol.plate),
        speedKmh: ev.type === 'overspeed' ? ev.details.speed_kmh : null,
        eventId: ev.id,
      })
      if (!msg) return
      const photo = msg.kind !== 'violation' ? 'off' : isRoadTest(ev.camera_id) && pol.photo !== 'off' ? 'faces_visible' : closeUp && pol.photo !== 'off' ? 'faces_blurred' : pol.photo
      const item: BoardItem = {
        msg: photo === 'off' ? msg : { ...msg, photo: { event_id: ev.id, url: closeUp ?? undefined, faces: photo === 'faces_visible' ? 'visible' : 'blurred' } },
        meta: {
          camera_id: ev.camera_id,
          plate: msg.kind !== 'violation' ? 'hidden' : closeUp ? 'masked' : pol.plate,
          photo,
          override: closeUp ? 'public_sample_footage' : undefined,
        },
      }
      // one message for each vehicle: a bike with three riders and no helmet is shown once
      const who = `${ev.camera_id} ${ev.track_id}`
      const justShown = ev.track_id != null && Date.now() - (onBoard.current.get(who) ?? 0) < 15000
      const held = confirmationGate(ev, pol) ?? (justShown ? 'Held: this vehicle was on the board a moment ago' : null)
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
          override: item.meta!.override,
          held_reason: held,
        })
        return
      }
      onBoard.current.set(who, Date.now())
      led.push(item)
    },
    [led],
  )

  // A violation the engine found in the real video: filed for review, and on the board at once.
  const onClipEvent = useCallback(
    (e: ClipEvent) => {
      const ev = demo?.publishClipEvent(e)
      if (ev) boardEvent(ev, null)
    },
    [boardEvent],
  )

  // My own test video: the engine read the plate, so its papers can be checked.
  const onClipPlate = useCallback(
    (p: ClipPlate) => {
      if (!demo) return
      const { check, event } = demo.publishPlateRead({ plate: p, cameraId: clip.cameraId, folder: clipUrl(clip, '') })
      setPlate({ source: clip.key, read: { plate: p.text, check, event, picture: clipUrl(clip, p.plate_picture) } })
    },
    [clip],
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

  const speedLimit = camera?.speed_limit_kmh ?? 40
  const photoPanel = policy.photo !== 'off'
  const snapshot = useImage(ledMsg.photo?.url ?? null)
  const boardPhoto = snapshot
  // one object per message: the board in the 3D picture wipes whenever it gets a new one
  const boardContent = useMemo<LedContent>(
    () => ({ lines: ledMsg.lines, tone: ledMsg.tone, kind: ledMsg.kind, photo: boardPhoto, panel: photoPanel, speedLimit }),
    [ledMsg, boardPhoto, photoPanel, speedLimit],
  )
  // a board opened in another window shows the same
  const sender = useRef<ReturnType<typeof boardSender> | null>(null)
  useEffect(() => {
    const s = (sender.current = boardSender(BOARD_ID))
    return () => s.close()
  }, [])
  useEffect(() => {
    sender.current?.send(boardContent)
  }, [boardContent])
  const camName = camera?.name ?? clip.name

  return (
    <div className="space-y-6">
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px] min-[1700px]:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-3">
          <div className="mx-auto w-full max-w-[calc((100vh-400px)*16/9)] min-w-[min(100%,640px)]">
            {clipState.status === 'ready' ? (
              <ClipView key={`${clip.key} ${start}`} start={start} clip={clip} file={clipState.file} paused={paused} onPaused={setPaused} onEvent={onClipEvent} onPlate={onClipPlate} />
            ) : clipState.status !== 'loading' ? (
              <ClipMissing clip={clip} />
            ) : (
              <div className="aspect-video w-full rounded-[10px] bg-ink-3" role="status" aria-label="Loading the video" />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
            <Segmented
              label="What the camera shows"
              className="flex-wrap max-sm:w-full max-sm:[&>button]:flex-auto max-sm:[&>button]:justify-center max-sm:[&>button]:px-1.5"
              value={source}
              onChange={(v) => setParams({ source: v }, { replace: true })}
              options={clips.map((c) => ({ value: c.key, label: c.name }))}
            />
            <Button variant="secondary" size="md" icon={paused ? Play : Pause} onClick={() => setPaused((p) => !p)}>
              {paused ? 'Play' : 'Pause'}
            </Button>
            {clipState.status === 'ready' ? (
              <p className="text-[13px] leading-snug text-fg-2">
                {clipState.file.source.credit}.{' '}
                {clipState.file.source.page ? (
                  <a href={clipState.file.source.page} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1">
                    Source <ExternalLink aria-hidden className="size-3" />
                  </a>
                ) : null}
              </p>
            ) : null}
          </div>
          <Legend />

          <div className="grid items-start gap-x-5 gap-y-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="min-w-0 space-y-3">
            <LedPanel content={boardContent} />
            <section aria-labelledby="board-now" className="text-[14px] leading-snug text-fg-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 id="board-now" className="panel-title">
                  On the board now
                </h2>
              </div>
              <p className="mt-1.5">On-screen copy of LED board 01 beside {camName}.</p>
              <p className="mt-1 flex items-start gap-1.5 font-semibold text-fg">
                <EyeOff aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                {clip.road ? 'My own road test. The clip is shown as filmed, and the board shows no number plate.' : clip.own ? 'Faces stay blurred.' : 'Public video: faces stay blurred and no plate is shown, whatever the settings.'}
              </p>
              <a href={`${import.meta.env.BASE_URL}board/${BOARD_ID}`} target="trazeai-board" className="link mt-2 inline-flex items-center gap-1.5 font-semibold">
                Open the board in its own window <ExternalLink aria-hidden className="size-3.5" />
              </a>
            </section>
            </div>
            <PlateCheck
              read={plate?.source === source ? plate.read : null}
              hint={clip.road ? 'These are strangers, so their papers are not looked up. Open “Test a picture” to see the paper check.' : clip.own ? 'The next vehicle that comes close is read here.' : 'This camera is too far away to read a plate. My close pictures can be read: open “Test a picture”.'}
            />
          </div>
        </div>

        <EventFeed key={cameraId} cameraId={cameraId} onlyThis className="xl:sticky xl:top-[97px] xl:h-[calc(100vh-121px)]" />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
        {board.policy ? (
          <BoardPolicyPanel key={board.policy.updated_at} policy={board.policy} footageOverride />
        ) : (
          <div className="panel p-5 text-[14px] text-fg-2">Loading the board policy…</div>
        )}
        <BoardLog displays={board.displays} onRetracted={(id) => led.retract(id)} />
      </div>
    </div>
  )
}
