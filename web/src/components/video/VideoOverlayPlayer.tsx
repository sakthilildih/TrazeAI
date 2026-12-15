import { useEffect, useRef, useState, type ReactNode } from 'react'
import { EyeOff, FileJson, Pause, Play, Upload, VideoOff } from 'lucide-react'
import type { DetectionFrame, DetectionsFile, OverlayFlag } from '../../api/types'
import { DEMO_VIDEO_URL, DETECTIONS_URL } from '../../api/config'
import type { Simulation } from '../../sim/simulation'
import { drawAgents, drawOverlay, simTrails } from '../../sim/render'
import { pixelate, privacyRegions, type Box } from '../../sim/privacy'
import { useNow } from '../../lib/hooks'
import { osdStamp } from '../../lib/format'
import { cx } from '../../lib/cx'
import { Button, ProvenanceBadge } from '../ui/primitives'
import { CctvView } from '../cctv/CctvView'
import type { LedContent } from '../led/matrix'
import empty from '../../assets/stills/cctv-empty.webp'

export type PlayerMode = 'simulation' | 'footage'

/** A violation flag that first appeared on a track in the footage overlay. */
export interface FootageFlag {
  track_id: number
  flag: OverlayFlag
  speed_kmh: number | null
  /** Pixelated snapshot (faces and plates masked), or null if the video cannot be read. */
  snapshot: string | null
}

const BOARD_FLAGS: OverlayFlag[] = ['no_helmet', 'triple_riding', 'wrong_side', 'overspeed']

/* ------------------------------------------------------------------ OSD */

function Osd({
  cameraName,
  speedLimitKmh,
  badge,
  compact,
}: {
  cameraName: string
  speedLimitKmh: number
  badge: ReactNode
  compact?: boolean
}) {
  const now = useNow()
  return (
    <div className="pointer-events-none absolute inset-0">
      <div
        className={cx(
          'osd absolute flex items-start justify-between',
          compact ? 'inset-x-3 top-2.5 text-[11px]' : 'inset-x-4 top-3 text-[13px]',
        )}
      >
        <span>{cameraName}</span>
        <span className="tabular">{osdStamp(now)}</span>
      </div>
      <div className={cx('absolute flex items-end justify-between', compact ? 'inset-x-3 bottom-2.5' : 'inset-x-4 bottom-3.5')}>
        <div className="pointer-events-auto">{badge}</div>
        <SpeedSign kmh={speedLimitKmh} compact={compact} />
      </div>
    </div>
  )
}

function SpeedSign({ kmh, compact }: { kmh: number; compact?: boolean }) {
  return (
    <span
      title={`Speed limit for this camera: ${kmh} km/h`}
      className={cx(
        'numeral flex aspect-square shrink-0 items-center justify-center rounded-full bg-white text-[#111] shadow-[0_2px_8px_rgb(0_0_0/0.5)]',
        compact ? 'size-9 border-[4px] text-[15px]' : 'size-12 border-[5px] text-[21px]',
      )}
      style={{ borderColor: '#d8262c' }}
    >
      <span className="sr-only">Speed limit </span>
      {kmh}
    </span>
  )
}

/* ------------------------------------------------------------- flat view */

/** The simulation in 2D, for browsers without WebGL. */
function FlatView({ sim, paused, compact }: { sim: Simulation; paused: boolean; compact?: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pausedRef = useRef(paused)

  useEffect(() => {
    pausedRef.current = paused
  }, [paused])

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !wrap || !ctx) return
    let w = 0
    let h = 0
    let dpr = 1
    const resize = () => {
      const r = wrap.getBoundingClientRect()
      dpr = Math.min(2, window.devicePixelRatio || 1)
      w = r.width
      h = r.height
      canvas.width = Math.max(1, Math.round(w * dpr))
      canvas.height = Math.max(1, Math.round(h * dpr))
    }
    const ro = new ResizeObserver(resize)
    ro.observe(wrap)
    resize()
    let raf = 0
    let last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(0.25, (now - last) / 1000)
      last = now
      if (!pausedRef.current) {
        let rem = dt
        while (rem > 1e-4) {
          const s = Math.min(0.05, rem)
          sim.step(s)
          rem -= s
        }
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      const sx = w / 1920
      const sy = h / 1080
      drawAgents(ctx, sim, sx, sy)
      drawOverlay(ctx, sim.frame(), sx, sy, { trails: simTrails(sim), compact, minLabelHeight: compact ? 44 : 30 })
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [sim, compact])

  return (
    <div ref={wrapRef} className="absolute inset-0">
      <img src={empty} alt="" className="absolute inset-0 size-full object-cover" />
      <canvas ref={canvasRef} className="absolute inset-0 size-full" />
    </div>
  )
}

/* ----------------------------------------------------------- footage view */

function findFrame(frames: DetectionFrame[], t: number): number {
  let lo = 0
  let hi = frames.length - 1
  let best = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (frames[mid].t <= t) {
      best = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  return best
}

function trailsAt(frames: DetectionFrame[], idx: number, windowS = 1.6): Map<number, [number, number][]> {
  const out = new Map<number, [number, number][]>()
  if (idx < 0) return out
  const t0 = frames[idx].t - windowS
  let i = idx
  while (i > 0 && frames[i - 1].t >= t0) i--
  for (; i <= idx; i++)
    for (const o of frames[i].objects) {
      const p: [number, number] = [(o.bbox[0] + o.bbox[2]) / 2, o.bbox[3]]
      const arr = out.get(o.track_id)
      if (arr) arr.push(p)
      else out.set(o.track_id, [p])
    }
  return out
}

/** Draws the detections frame for media time t onto the canvas, letterboxed like the video. */
function paintDetections(
  canvas: HTMLCanvasElement,
  file: DetectionsFile,
  t: number,
  media: { w: number; h: number; el?: HTMLVideoElement } | null,
): DetectionFrame | null {
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const rect = canvas.getBoundingClientRect()
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
    canvas.width = Math.max(1, Math.round(rect.width * dpr))
    canvas.height = Math.max(1, Math.round(rect.height * dpr))
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, rect.width, rect.height)
  // content box of an object-fit: contain video (or the whole box for the illustration)
  const mw = media?.w || file.source.width
  const mh = media?.h || file.source.height
  const scale = Math.min(rect.width / mw, rect.height / mh)
  const dw = mw * scale
  const dh = mh * scale
  ctx.translate((rect.width - dw) / 2, (rect.height - dh) / 2)
  const idx = findFrame(file.frames, t)
  const frame = idx >= 0 && t - file.frames[idx].t < 0.35 ? file.frames[idx] : null
  const dst = { x: dw / file.source.width, y: dh / file.source.height }
  // Public sample footage: faces and plates are always masked, whatever the settings.
  if (media?.el && frame && media.w > 0) {
    const src = { x: media.w / file.source.width, y: media.h / file.source.height }
    for (const o of frame.objects)
      for (const r of privacyRegions(o)) pixelate(ctx, media.el, r, src, dst, { w: media.w, h: media.h })
  }
  drawOverlay(ctx, frame, dst.x, dst.y, {
    trails: trailsAt(file.frames, idx),
  })
  return frame
}

/** Crops a masked snapshot around a box from the video for the board's photo panel. */
function captureSnapshot(video: HTMLVideoElement, file: DetectionsFile, frame: DetectionFrame, bbox: Box): string | null {
  try {
    const kx = video.videoWidth / file.source.width
    const ky = video.videoHeight / file.source.height
    const [x1, y1, x2, y2] = bbox
    const w = x2 - x1
    const h = y2 - y1
    const side = Math.max(w * 1.3, h * 1.15)
    const cx = (x1 + x2) / 2
    const cy = (y1 + y2) / 2
    const crop: Box = [cx - side / 2, cy - side / 2, cx + side / 2, cy + side / 2]
    const out = document.createElement('canvas')
    out.width = 240
    out.height = 220
    const ctx = out.getContext('2d')
    if (!ctx) return null
    const s = { x: out.width / (crop[2] - crop[0]), y: out.height / (crop[3] - crop[1]) }
    ctx.drawImage(video, crop[0] * kx, crop[1] * ky, (crop[2] - crop[0]) * kx, (crop[3] - crop[1]) * ky, 0, 0, out.width, out.height)
    ctx.save()
    ctx.translate(-crop[0] * s.x, -crop[1] * s.y)
    for (const o of frame.objects)
      for (const r of privacyRegions(o)) pixelate(ctx, video, r, { x: kx, y: ky }, s, { w: video.videoWidth, h: video.videoHeight })
    ctx.restore()
    return out.toDataURL('image/jpeg', 0.82)
  } catch {
    return null // cross-origin video without CORS: no snapshot
  }
}

function isDetectionsFile(v: unknown): v is DetectionsFile {
  const f = v as DetectionsFile
  return (
    !!f &&
    f.schema === 'trazeai.detections/v1' &&
    Array.isArray(f.frames) &&
    typeof f.source?.width === 'number' &&
    typeof f.source?.height === 'number'
  )
}

type DetState =
  | { status: 'loading' }
  | { status: 'ready'; file: DetectionsFile; origin: 'bundled' | 'local'; name: string }
  | { status: 'error'; message: string }

function FootageView({
  cameraName,
  speedLimitKmh,
  onFlag,
}: {
  cameraName: string
  speedLimitKmh: number
  onFlag?: (f: FootageFlag) => void
}) {
  const onFlagRef = useRef(onFlag)
  useEffect(() => {
    onFlagRef.current = onFlag
  }, [onFlag])
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [localVideo, setLocalVideo] = useState<{ url: string; name: string } | null>(null)
  const [det, setDet] = useState<DetState>({ status: 'loading' })
  const [preview, setPreview] = useState(false)
  const [previewPlaying, setPreviewPlaying] = useState(true)
  const [previewT, setPreviewT] = useState(0)
  const playingRef = useRef(previewPlaying)
  const videoUrl = localVideo?.url ?? DEMO_VIDEO_URL

  useEffect(() => {
    playingRef.current = previewPlaying
  }, [previewPlaying])

  // bundled sample detections (public/mock/detections.sample.json or VITE_DETECTIONS_URL)
  useEffect(() => {
    let alive = true
    fetch(DETECTIONS_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json() as Promise<unknown>
      })
      .then((j) => {
        if (!alive) return
        if (!isDetectionsFile(j)) throw new Error('not a trazeai.detections/v1 file')
        setDet((d) => (d.status === 'ready' && d.origin === 'local' ? d : { status: 'ready', file: j, origin: 'bundled', name: DETECTIONS_URL }))
      })
      .catch((e: unknown) => {
        if (alive) setDet({ status: 'error', message: `Could not load ${DETECTIONS_URL} (${e instanceof Error ? e.message : String(e)})` })
      })
    return () => {
      alive = false
    }
  }, [])

  // revoke local object URLs
  useEffect(() => {
    const url = localVideo?.url
    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [localVideo])

  // sync overlay to the video's presentation time
  useEffect(() => {
    const v = videoRef.current
    const c = canvasRef.current
    if (!v || !c || det.status !== 'ready' || !videoUrl) return
    const file = det.file
    let stop = false
    let handle = 0
    const seen = new Set<string>()
    let lastT = 0
    const draw = (mediaTime: number) => {
      const frame = paintDetections(c, file, mediaTime, { w: v.videoWidth, h: v.videoHeight, el: v })
      if (mediaTime < lastT - 0.5) seen.clear() // looped
      lastT = mediaTime
      if (!frame || !onFlagRef.current || v.paused) return
      for (const o of frame.objects)
        for (const flag of o.flags ?? []) {
          if (!BOARD_FLAGS.includes(flag)) continue
          const key = `${o.track_id}:${flag}`
          if (seen.has(key)) continue
          seen.add(key)
          onFlagRef.current({
            track_id: o.track_id,
            flag,
            speed_kmh: o.speed_kmh ?? null,
            snapshot: flag === 'overspeed' ? null : captureSnapshot(v, file, frame, o.bbox),
          })
        }
    }
    const hasRvfc = 'requestVideoFrameCallback' in HTMLVideoElement.prototype
    if (hasRvfc) {
      const cb = (_now: number, meta: VideoFrameCallbackMetadata) => {
        if (stop) return
        draw(meta.mediaTime)
        handle = v.requestVideoFrameCallback(cb)
      }
      handle = v.requestVideoFrameCallback(cb)
    }
    // seeks while paused and the rVFC fallback
    const onSeek = () => draw(v.currentTime)
    v.addEventListener('seeked', onSeek)
    v.addEventListener('loadeddata', onSeek)
    let raf = 0
    if (!hasRvfc) {
      const loop = () => {
        draw(v.currentTime)
        raf = requestAnimationFrame(loop)
      }
      raf = requestAnimationFrame(loop)
    }
    const ro = new ResizeObserver(() => draw(v.currentTime))
    ro.observe(c)
    return () => {
      stop = true
      if (hasRvfc) v.cancelVideoFrameCallback(handle)
      cancelAnimationFrame(raf)
      v.removeEventListener('seeked', onSeek)
      v.removeEventListener('loadeddata', onSeek)
      ro.disconnect()
    }
  }, [det, videoUrl])

  // preview: sample JSON over the scene drawing, driven by a local clock
  useEffect(() => {
    const c = canvasRef.current
    if (!preview || videoUrl || !c || det.status !== 'ready') return
    const file = det.file
    const duration = file.source.duration_s || file.frames.at(-1)?.t || 1
    let raf = 0
    let last = performance.now()
    let t = 0
    let lastReport = 0
    const loop = (now: number) => {
      if (playingRef.current) t = (t + (now - last) / 1000) % duration
      last = now
      paintDetections(c, file, t, null)
      if (now - lastReport > 200) {
        lastReport = now
        setPreviewT(t)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [preview, det, videoUrl])

  const openVideo = (f: File | undefined) => {
    if (!f) return
    setLocalVideo({ url: URL.createObjectURL(f), name: f.name })
  }
  const openJson = async (f: File | undefined) => {
    if (!f) return
    try {
      const j: unknown = JSON.parse(await f.text())
      if (!isDetectionsFile(j)) throw new Error('Expected "schema": "trazeai.detections/v1" with source and frames.')
      setDet({ status: 'ready', file: j, origin: 'local', name: f.name })
    } catch (e) {
      setDet({ status: 'error', message: `${f.name}: ${e instanceof Error ? e.message : String(e)}` })
    }
  }

  const filePickers = (
    <div className="flex flex-wrap items-center gap-2">
      <FilePick accept="video/mp4,video/webm,video/quicktime" icon="video" onPick={openVideo}>
        Open video file
      </FilePick>
      <FilePick accept="application/json,.json" icon="json" onPick={(f) => void openJson(f)}>
        Open detections JSON
      </FilePick>
    </div>
  )

  const detNote =
    det.status === 'ready'
      ? `${det.origin === 'local' ? det.name : 'Sample detections'}: ${det.file.frames.length} frames${det.file.simulated ? ', simulated' : ''}`
      : det.status === 'error'
        ? det.message
        : 'Loading detections…'

  if (videoUrl) {
    return (
      <div className="absolute inset-0 bg-black">
        <video
          ref={videoRef}
          src={videoUrl}
          className="absolute inset-0 size-full object-contain"
          controls
          muted
          playsInline
          loop
          aria-label={`Footage for ${cameraName}`}
        />
        <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 size-full" />
        <div className="osd pointer-events-none absolute top-3 left-4 text-[13px]">{cameraName}</div>
        <div className="pointer-events-none absolute bottom-14 left-4 inline-flex items-center gap-1.5 rounded bg-black/75 px-2 py-1 text-[12.5px] font-semibold text-white">
          <EyeOff aria-hidden className="size-3.5" />
          Faces and plates masked: public sample footage
        </div>
        <div className="absolute top-2.5 right-3 flex max-w-[60%] flex-col items-end gap-1.5">
          <span className="rounded bg-black/70 px-2 py-1 text-[12px] text-white">{localVideo ? localVideo.name : 'Demo footage'}</span>
          <span className={cx('rounded bg-black/70 px-2 py-1 text-[12px]', det.status === 'error' ? 'text-marigold' : 'text-white')}>
            {detNote}
          </span>
          {det.status === 'ready' && det.file.simulated ? (
            <ProvenanceBadge kind="simulated" size="sm" title="This detections file came from the simulator, not from this video." />
          ) : null}
        </div>
      </div>
    )
  }

  if (preview && det.status === 'ready') {
    const dur = det.file.source.duration_s
    return (
      <div className="absolute inset-0">
        <img src={empty} alt="" className="absolute inset-0 size-full object-cover" />
        <canvas ref={canvasRef} className="absolute inset-0 size-full" />
        <Osd
          cameraName={cameraName}
          speedLimitKmh={speedLimitKmh}
          badge={
            <div className="flex items-center gap-2">
              <ProvenanceBadge kind="simulated" />
              <span className="rounded bg-black/65 px-2 py-0.5 text-[12.5px] text-white">
                Sample detections JSON over a drawing of the scene. No video loaded.
              </span>
            </div>
          }
        />
        <div className="absolute top-11 left-4 flex items-center gap-2">
          <Button size="sm" variant="secondary" icon={previewPlaying ? Pause : Play} onClick={() => setPreviewPlaying((p) => !p)}>
            {previewPlaying ? 'Pause' : 'Play'}
          </Button>
          <span className="osd tabular rounded bg-black/60 px-2 py-1 text-[12px]">
            {previewT.toFixed(1)} / {dur.toFixed(1)} s
          </span>
          <Button size="sm" variant="secondary" onClick={() => setPreview(false)}>
            Close preview
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="hatch-faint absolute inset-0 flex items-center justify-center bg-ink-0 max-sm:relative">
      <img src={empty} alt="" className="absolute inset-0 size-full object-cover opacity-[0.13] grayscale" />
      <div className="relative max-w-[520px] rounded-[12px] border border-line-strong bg-ink-1/95 px-7 py-6 max-sm:m-3 max-sm:px-4 max-sm:py-4 shadow-[0_20px_50px_rgb(0_0_0/0.5)]">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-full bg-ink-3 text-fg-2">
            <VideoOff aria-hidden className="size-5" />
          </span>
          <h3 className="font-display text-[22px] font-semibold">Demo footage not loaded yet</h3>
        </div>
        <p className="mt-3 text-[14.5px] leading-relaxed text-fg-2">
          Set <code className="font-mono text-[13px] text-fg">VITE_DEMO_VIDEO_URL</code> to a public-dataset clip, or open a
          local MP4 and its detections JSON. Files stay in this browser and are never uploaded.
        </p>
        <p className="mt-2 flex items-center gap-1.5 text-[13.5px] font-semibold text-fg">
          <EyeOff aria-hidden className="size-4 shrink-0" />
          Faces and plates masked: public sample footage
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {filePickers}
          <Button size="sm" variant="ghost" disabled={det.status !== 'ready'} onClick={() => setPreview(true)}>
            Preview sample detections
          </Button>
        </div>
        <p className={cx('mt-3 text-[12.5px]', det.status === 'error' ? 'text-warning' : 'text-fg-3')}>{detNote}</p>
      </div>
    </div>
  )
}

function FilePick({
  accept,
  icon,
  onPick,
  children,
}: {
  accept: string
  icon: 'video' | 'json'
  onPick: (f: File | undefined) => void
  children: ReactNode
}) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept={accept}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          onPick(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <Button size="sm" variant="secondary" icon={icon === 'video' ? Upload : FileJson} onClick={() => ref.current?.click()}>
        {children}
      </Button>
    </>
  )
}

/* --------------------------------------------------------------- player */

/**
 * Live player. "simulation": synthetic road users on the 3D street, labelled SIMULATION.
 * "footage": a <video> (VITE_DEMO_VIDEO_URL or a local file) with a canvas overlay drawn from a
 * detections JSON (trazeai.detections/v1) synced to the video's presentation time.
 */
export function VideoOverlayPlayer({
  mode,
  sim,
  paused,
  led,
  cameraName,
  speedLimitKmh,
  compact,
  className,
  onFootageFlag,
}: {
  mode: PlayerMode
  sim: Simulation
  paused: boolean
  /** What the LED board in the picture shows. Must be a stable object, see CctvView. */
  led: LedContent
  cameraName: string
  speedLimitKmh: number
  compact?: boolean
  className?: string
  /** Footage mode: called when a violation flag first appears on a track (drives the board). */
  onFootageFlag?: (f: FootageFlag) => void
}) {
  return (
    <div
      className={cx(
        'relative aspect-video w-full overflow-hidden rounded-[10px] bg-black ring-1 ring-line',
        // on a phone the "open a file" card is taller than the picture
        mode === 'footage' && 'max-sm:aspect-auto max-sm:min-h-[56vw]',
        className,
      )}
      role="region"
      aria-label={mode === 'simulation' ? `Simulated view of ${cameraName}` : `Footage view of ${cameraName}`}
    >
      {mode === 'simulation' ? (
        <>
          <CctvView sim={sim} paused={paused} led={led} compact={compact} fallback={<FlatView sim={sim} paused={paused} compact={compact} />} />
          <Osd
            cameraName={cameraName}
            speedLimitKmh={speedLimitKmh}
            compact={compact}
            badge={
              <div className="flex items-center gap-2">
                <ProvenanceBadge kind="simulation" size={compact ? 'sm' : 'md'} />
                {!compact ? (
                  <span className="rounded bg-black/60 px-2 py-0.5 text-[12.5px] text-white">
                    Synthetic road users drawn in the browser. Not real footage.
                  </span>
                ) : null}
              </div>
            }
          />
          {paused ? (
            <div className="osd pointer-events-none absolute top-11 left-4 rounded bg-black/55 px-2 py-0.5 text-[12px]">
              Paused
            </div>
          ) : null}
        </>
      ) : (
        <FootageView cameraName={cameraName} speedLimitKmh={speedLimitKmh} onFlag={onFootageFlag} />
      )}
    </div>
  )
}
