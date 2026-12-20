/**
 * Real road videos that the engine has gone through (engine/run.py). Each clip is a folder in
 * public/footage with the video (public clips have faces and plates blurred into the picture), the detections file and
 * one set of pictures per violation.
 */
import { useEffect, useState } from 'react'
import type { Camera, DetectionsFile } from '../api/types'

export interface Clip {
  key: string
  /** I filmed it on a public road. It is shown as filmed, but no plate is looked up. */
  road?: boolean
  /** Speed limit used for the test, km/h. */
  limit?: number
  /** Filmed by us, and everyone in it agreed: the plate may be read and its papers checked. */
  own?: boolean
  /** Camera id the events are filed under. */
  cameraId: string
  name: string
  /** Where to get the video when it is not in the repository. */
  get: string | null
}

export const CLIPS: Clip[] = [
  { key: 'junction', cameraId: 'clip-junction', name: 'Junction', get: null, road: true, limit: 50 },
  { key: 'market', cameraId: 'clip-market', name: 'Market road', get: null, road: true, limit: 50 },
  { key: 'wall-c', cameraId: 'clip-wall-c', name: 'Metro road 1', get: null, road: true, limit: 50 },
  { key: 'wall-b', cameraId: 'clip-wall-b', name: 'Metro road 2', get: null, road: true, limit: 50 },
  { key: 'wall-a', cameraId: 'clip-wall-a', name: 'Metro road 3', get: null, road: true, limit: 50 },
  { key: 'street-test', cameraId: 'clip-street-test', name: 'My street test', get: null, own: true },
  { key: 'mumbai', cameraId: 'clip-mumbai', name: 'Mumbai road', get: 'https://pixabay.com/videos/id-120678/' },
  { key: 'mandalay', cameraId: 'clip-mandalay', name: 'Mandalay junction', get: null },
]

export const clipUrl = (clip: Clip, file: string) => `${import.meta.env.BASE_URL}footage/${clip.key}/${file}`

/** The sample pictures (public/samples) as one more camera: it looks from near, so plates can be read. */
export const CLOSE_CAMERA = 'clip-close'
export const CLOSE_CREDIT = 'Tamil Nadu, used with permission. Faces are blurred'

/** My own road test clips: shown as filmed, nothing is blurred in them. */
export const isRoadTest = (cameraId: string) => CLIPS.some((c) => c.road && c.cameraId === cameraId)

/** The clips as cameras, so their events can be filtered and reviewed like any other. */
export const CLIP_CAMERAS: Camera[] = [...CLIPS, { cameraId: CLOSE_CAMERA, name: 'Close camera' } as Clip].map((c) => ({
  id: c.cameraId,
  name: c.name,
  lat: 0,
  lon: 0,
  status: 'online',
  scene: 'Recorded road video',
  stream: { kind: 'file', label: c.road ? 'My road test, Chennai' : c.own ? 'My own test video, faces blurred' : 'Public video, faces and plates blurred', public_sample: true },
  frame: { width: 1920, height: 1080, fps: 30 },
  speed_limit_kmh: c.limit ?? 40,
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
