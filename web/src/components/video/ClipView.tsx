/**
 * A real road video with the engine's boxes drawn on it. In public clips, faces and plates are blurred in the video
 * itself (engine/run.py), so nothing has to be hidden here. Under it, a timeline with a mark for
 * every violation: one click goes there.
 */
import { useEffect, useRef } from 'react'
import { EyeOff } from 'lucide-react'
import type { ClipEvent, ClipPlate, DetectedObject, DetectionFrame, DetectionsFile } from '../../api/types'
import { clipUrl, type Clip } from '../../lib/clips'
import { isSure } from '../../lib/boardPolicy'
import { EVENT_LABEL } from '../../lib/format'
import { drawOverlay } from '../../lib/overlay'
import { SpeedSign } from './SpeedSign'

type Box = [number, number, number, number]

/** The box of a road user after it moved; the heads on it move along. */
function moved(o: DetectedObject, to: Box): DetectedObject {
  const [x1, y1, x2, y2] = o.bbox
  const kx = (to[2] - to[0]) / Math.max(1, x2 - x1)
  const ky = (to[3] - to[1]) / Math.max(1, y2 - y1)
  const at = ([a, b, c, d]: Box): Box => [to[0] + (a - x1) * kx, to[1] + (b - y1) * ky, to[0] + (c - x1) * kx, to[1] + (d - y1) * ky]
  return { ...o, bbox: to, riders: o.riders?.map((r) => (r.bbox ? { ...r, bbox: at(r.bbox) } : r)) }
}

/** The engine looks ten times a second and the video has more pictures, so boxes move in a straight line in between. */
function frameAt(frames: DetectionFrame[], t: number): DetectionFrame | null {
  let lo = 0
  let hi = frames.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (frames[mid].t <= t + 1e-3) lo = mid
    else hi = mid - 1
  }
  const a = frames[lo]
  const b = frames[lo + 1]
  if (!a || a.t > t + 1e-3 || t - a.t > 0.35) return null
  if (!b || b.t - a.t > 0.35) return a
  const f = (t - a.t) / (b.t - a.t)
  const next = new Map(b.objects.map((o) => [o.track_id, o.bbox]))
  return {
    t,
    objects: a.objects.map((o) => {
      const to = next.get(o.track_id)
      return to ? moved(o, o.bbox.map((v, i) => v + (to[i] - v) * f) as Box) : o
    }),
  }
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function ClipView({
  clip,
  file,
  paused,
  start = 0,
  onEvent,
  onPlate,
  onPaused,
}: {
  clip: Clip
  file: DetectionsFile
  paused: boolean
  /** Second to begin at. */
  start?: number
  /** A violation has just been decided in the video. Comes again each time the clip repeats. */
  onEvent: (e: ClipEvent) => void
  /** A number plate has just been read (my own videos only). */
  onPlate?: (p: ClipPlate) => void
  onPaused: (paused: boolean) => void
}) {
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const slider = useRef<HTMLInputElement>(null)
  const done = useRef<HTMLSpanElement>(null)
  const time = useRef<HTMLSpanElement>(null)
  const report = useRef(onEvent)
  const readPlate = useRef(onPlate)
  const { width, height, duration_s: length } = file.source
  const marks = (file.events ?? []).filter(isSure)

  useEffect(() => {
    report.current = onEvent
    readPlate.current = onPlate
  }, [onEvent, onPlate])

  useEffect(() => {
    if (video.current && start) video.current.currentTime = start
  }, [start])

  useEffect(() => {
    const v = video.current
    if (!v) return
    if (paused) v.pause()
    else v.play().catch(() => onPaused(true))
  }, [paused, file, onPaused])

  useEffect(() => {
    const v = video.current
    const c = canvas.current
    const g = c?.getContext('2d')
    if (!v || !c || !g) return
    let last = start
    let handle = 0
    const draw = (t: number) => {
      const r = c.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const w = Math.max(1, Math.round(r.width * dpr))
      const h = Math.max(1, Math.round(r.height * dpr))
      if (c.width !== w || c.height !== h) Object.assign(c, { width: w, height: h })
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.clearRect(0, 0, r.width, r.height)
      drawOverlay(g, frameAt(file.frames, t), r.width / width, r.height / height, {
        width: r.width,
        height: r.height,
        minLabelHeight: 46,
        short: true,
      })
      const part = `${Math.min(100, (t / length) * 100)}%`
      if (done.current) done.current.style.width = part
      if (time.current) time.current.textContent = `${clock(t)} / ${clock(length)}`
      if (slider.current) slider.current.value = String(t)
      if (!v.paused && !v.seeking) {
        for (const e of file.events ?? []) if (e.t > last && e.t <= t) report.current(e)
        for (const p of file.plates ?? []) if (p.t > last && p.t <= t) readPlate.current?.(p)
      }
      last = t
    }
    // a jump on the timeline, or the start of the next round, must not report everything in between
    const jump = () => {
      last = v.currentTime
    }
    const each = (_now: number, meta: VideoFrameCallbackMetadata) => {
      draw(meta.mediaTime)
      handle = v.requestVideoFrameCallback(each)
    }
    handle = v.requestVideoFrameCallback(each)
    const now = () => draw(v.currentTime)
    v.addEventListener('seeking', jump)
    v.addEventListener('seeked', now)
    v.addEventListener('loadeddata', now)
    const size = new ResizeObserver(now)
    size.observe(c)
    return () => {
      v.cancelVideoFrameCallback(handle)
      v.removeEventListener('seeking', jump)
      v.removeEventListener('seeked', now)
      v.removeEventListener('loadeddata', now)
      size.disconnect()
    }
  }, [file, width, height, length, start])

  return (
    <div className="space-y-2.5">
      <div
        role="region"
        aria-label={`Road video: ${clip.name}`}
        className="relative w-full overflow-hidden rounded-[10px] bg-black ring-1 ring-line"
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        <video ref={video} src={clipUrl(clip, 'video.mp4')} muted playsInline loop preload="auto" className="absolute inset-0 size-full" />
        <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
        <p className="osd pointer-events-none absolute top-3 left-4 text-[13px] max-sm:top-2 max-sm:left-2.5 max-sm:text-[11px]">{file.source.place ?? clip.name}</p>
        <p className="pointer-events-none absolute bottom-3.5 left-4 inline-flex items-center gap-1.5 rounded bg-black/70 px-2 py-1 text-[12.5px] font-semibold text-white max-sm:bottom-2 max-sm:left-2 max-sm:text-[11px]">
          <EyeOff aria-hidden className="size-3.5" />
          {clip.road ? 'My road test, Chennai' : clip.own ? 'Real video, faces blurred' : 'Real video, faces and plates blurred'}
        </p>
        <div className="pointer-events-none absolute right-4 bottom-3 max-sm:right-2 max-sm:bottom-2">
          <SpeedSign kmh={file.source.speed_limit_kmh ?? 40} title="Speed limit set for this demo. The real limit of this road is not known." />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative h-7 min-w-0 flex-1 rounded-[6px] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-info">
          <span aria-hidden className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-ink-3" />
          <span ref={done} aria-hidden className="absolute top-1/2 left-0 h-1.5 -translate-y-1/2 rounded-full bg-asphalt" />
          {marks.map((e) => (
            <span
              key={e.id}
              aria-hidden
              className="absolute top-1/2 h-4.5 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full ring-1 ring-white"
              style={{ left: `${(e.t / length) * 100}%`, background: e.type === 'overspeed' ? '#e79a00' : '#d9303a' }}
              title={`${clock(e.t)} ${EVENT_LABEL[e.type]}`}
            />
          ))}
          <input
            ref={slider}
            type="range"
            min={0}
            max={length}
            step={0.1}
            defaultValue={0}
            aria-label={`Position in the video. ${marks.length} violations are marked.`}
            onChange={(ev) => {
              if (video.current) video.current.currentTime = Number(ev.target.value)
            }}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </div>
        <span ref={time} className="tabular shrink-0 text-[13px] text-fg-2">
          0:00 / {clock(length)}
        </span>
      </div>
    </div>
  )
}

/** Shown when a clip is not on this computer. */
export function ClipMissing({ clip }: { clip: Clip }) {
  return (
    <div className="flex aspect-video w-full flex-col items-start justify-center gap-3 rounded-[10px] bg-asphalt px-[8%] text-white max-sm:aspect-auto max-sm:py-8">
      <h3 className="font-display text-[22px] font-[650]">This video is not on this computer</h3>
      {clip.get ? (
        <p className="max-w-[56ch] text-[15px] leading-relaxed">
          I may show it, but not pass the file on.{' '}
          <a href={clip.get} target="_blank" rel="noreferrer" className="font-semibold text-white underline underline-offset-2">
            Download it from Pixabay
          </a>
          , then follow the two steps in engine/README.md.
        </p>
      ) : (
        <p className="max-w-[56ch] text-[15px] leading-relaxed">Make it with the command in engine/README.md.</p>
      )}
    </div>
  )
}
