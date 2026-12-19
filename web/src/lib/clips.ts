/**
 * Real road videos that the engine has gone through (engine/run.py). Each clip is a folder in
 * public/footage with the video (faces and plates blurred into the picture), the detections file and
 * one set of pictures per violation.
 */
import { useEffect, useState } from 'react'
import type { Camera, DetectionsFile, EvidenceMoment } from '../api/types'

export interface Clip {
  key: string
  /** Filmed by us, and everyone in it agreed: the plate may be read and its papers checked. */
  own?: boolean
  /** Camera id the events are filed under. */
  cameraId: string
  name: string
  /** Where to get the video when it is not in the repository. */
  get: string | null
}

export const CLIPS: Clip[] = [
  { key: 'street-test', cameraId: 'clip-street-test', name: 'Our street test', get: null, own: true },
  { key: 'mumbai', cameraId: 'clip-mumbai', name: 'Mumbai road', get: 'https://pixabay.com/videos/id-120678/' },
  { key: 'mandalay', cameraId: 'clip-mandalay', name: 'Mandalay junction', get: null },
]

export const clipUrl = (clip: Clip, file: string) => `${import.meta.env.BASE_URL}footage/${clip.key}/${file}`

/** The sample pictures (public/samples) as one more camera: it looks from near, so plates can be read. */
export const CLOSE_CAMERA = 'clip-close'
export const CLOSE_CREDIT = 'Tamil Nadu, used with permission. The number plate is invented to protect the rider'

/** The clips as cameras, so their events can be filtered and reviewed like any other. */
export const CLIP_CAMERAS: Camera[] = [...CLIPS, { cameraId: CLOSE_CAMERA, name: 'Close camera', own: false }].map((c) => ({
  id: c.cameraId,
  name: c.name,
  lat: 0,
  lon: 0,
  status: 'online',
  scene: 'Recorded road video',
  stream: { kind: 'file', label: c.own ? 'Our own test video, faces blurred' : 'Public video, faces and plates blurred', public_sample: true },
  frame: { width: 1920, height: 1080, fps: 30 },
  speed_limit_kmh: 40,
  calibration: null,
  zones: [],
  led_board_id: 'led-01',
}))

/** Cameras with a place on the map and settings to change. Recorded clips have neither. */
export const isInstalled = (c: Camera) => !c.stream.public_sample

export type ClipState =
  | { status: 'loading' }
  | { status: 'ready'; file: DetectionsFile }
  /** The results are here, the video is not: its licence does not allow passing it on. */
  | { status: 'no_video'; file: DetectionsFile }
  | { status: 'missing' }

const loads = new Map<string, Promise<ClipState>>()

/** A dev server answers a missing file with the start page, so the type of the answer is checked too. */
async function load(clip: Clip): Promise<ClipState> {
  try {
    const [data, video] = await Promise.all([fetch(clipUrl(clip, 'detections.json')), fetch(clipUrl(clip, 'video.mp4'), { method: 'HEAD' })])
    if (!data.ok || !data.headers.get('content-type')?.includes('json')) return { status: 'missing' }
    const file = (await data.json()) as DetectionsFile
    if (file.schema !== 'trazeai.detections/v1') return { status: 'missing' }
    return { status: video.ok && video.headers.get('content-type')?.startsWith('video/') ? 'ready' : 'no_video', file }
  } catch {
    return { status: 'missing' }
  }
}

export function loadClip(clip: Clip): Promise<ClipState> {
  let p = loads.get(clip.key)
  if (!p) loads.set(clip.key, (p = load(clip)))
  return p
}

export function useClip(clip: Clip | undefined): ClipState {
  const [state, setState] = useState<{ key: string; value: ClipState } | null>(null)
  useEffect(() => {
    if (!clip) return
    let alive = true
    void loadClip(clip).then((value) => {
      if (alive) setState({ key: clip.key, value })
    })
    return () => {
      alive = false
    }
  }, [clip])
  return clip && state?.key === clip.key ? state.value : { status: 'loading' }
}

/**
 * Three real CCTV pictures of a crash for the staged alert, made by engine/crash.py. They belong to their
 * authors and are not in the repository; without them the alert shows a drawing.
 */
export const CRASH_CREDIT = 'Kaggle, Accident Detection From CCTV Footage, Charan Kumar'
const CRASH_PICTURES: EvidenceMoment[] = [
  { url: 'before.jpg', label: 'Before' },
  { url: 'hit.jpg', label: 'The hit', box: [0.175, 0.47, 0.535, 0.985], mark: 'Car hits two-wheeler' },
  { url: 'down.jpg', label: 'Rider on the road', box: [0.505, 0.635, 0.665, 0.845], mark: 'Person down' },
].map((m) => ({ ...m, url: `${import.meta.env.BASE_URL}footage/crash/${m.url}` }) as EvidenceMoment)

export async function loadCrashPictures(): Promise<EvidenceMoment[] | null> {
  const there = await Promise.all(
    CRASH_PICTURES.map((m) => fetch(m.url, { method: 'HEAD' }).then((r) => r.ok && !!r.headers.get('content-type')?.startsWith('image/'), () => false)),
  )
  return there.every(Boolean) ? CRASH_PICTURES : null
}
