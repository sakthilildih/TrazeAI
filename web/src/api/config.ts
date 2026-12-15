/**
 * One switch: VITE_API_URL. Empty (the default) = built-in mock generator + "DEMO DATA" indicator.
 * Set it to the TRAZEAI server (e.g. http://localhost:8000) to use the real REST + WebSocket API.
 */
const raw = (import.meta.env.VITE_API_URL ?? '').trim()

export const API_URL = raw.replace(/\/+$/, '')
export const IS_MOCK = API_URL === ''

/** ws:// or wss:// base derived from the API URL. */
export const WS_URL = API_URL.replace(/^http/, 'ws')

export const DEMO_VIDEO_URL = (import.meta.env.VITE_DEMO_VIDEO_URL ?? '').trim()
export const DETECTIONS_URL = (import.meta.env.VITE_DETECTIONS_URL ?? '/mock/detections.sample.json').trim()
export const OSRM_URL = (import.meta.env.VITE_OSRM_URL ?? '').trim().replace(/\/+$/, '')

export const APP_VERSION = '0.1.0'
