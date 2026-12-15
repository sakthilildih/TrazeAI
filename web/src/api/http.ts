import { ApiError, type LiveStream, type TrazeApi } from './client'
import type { StreamMessage, StreamStatus } from './types'

/**
 * REST + WebSocket client for the TRAZEAI server (FastAPI). Endpoints: docs/API_CONTRACT.md.
 * Auth: if the server issues a bearer token, store it in sessionStorage["trazeai.token"].
 */
export function createHttpApi(baseUrl: string, wsBase: string): TrazeApi {
  const headers = (): HeadersInit => {
    const token = sessionStorage.getItem('trazeai.token')
    return {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }
  }

  async function request<T>(method: string, path: string, body?: unknown, query?: Record<string, unknown>): Promise<T> {
    const url = new URL(baseUrl + path)
    if (query)
      for (const [k, v] of Object.entries(query)) {
        if (v === undefined || v === null || v === '') continue
        url.searchParams.set(k, Array.isArray(v) ? v.join(',') : String(v))
      }
    const res = await fetch(url, {
      method,
      headers: headers(),
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (!res.ok) {
      let detail = res.statusText
      try {
        const j = (await res.json()) as { detail?: string }
        if (j.detail) detail = j.detail
      } catch {
        /* non-JSON error body */
      }
      throw new ApiError(res.status, `${method} ${path} failed: ${detail}`)
    }
    return (await res.json()) as T
  }

  let streamSingleton: LiveStream | null = null

  return {
    mode: 'live',
    health: () => request('GET', '/api/health'),
    listCameras: () => request('GET', '/api/cameras'),
    saveCalibration: (id, calibration) => request('PUT', `/api/cameras/${encodeURIComponent(id)}/calibration`, calibration),
    saveZones: (id, zones) => request('PUT', `/api/cameras/${encodeURIComponent(id)}/zones`, { zones }),
    listEvents: (q = {}) =>
      request('GET', '/api/events', undefined, {
        type: q.types,
        camera_id: q.camera_id,
        status: q.status,
        since: q.since,
        limit: q.limit,
      }),
    getEvent: (id) => request('GET', `/api/events/${encodeURIComponent(id)}`),
    reviewEvent: (id, decision, reason) =>
      request('POST', `/api/events/${encodeURIComponent(id)}/review`, { decision, reason }),
    revealEvidence: (id, reason) => request('POST', `/api/events/${encodeURIComponent(id)}/reveal`, { reason }),
    reblurEvidence: (id) => request('POST', `/api/events/${encodeURIComponent(id)}/reblur`, {}),
    listAudit: (q = {}) => request('GET', '/api/audit', undefined, q),
    acknowledgeCrash: (id) => request('POST', `/api/crashes/${encodeURIComponent(id)}/acknowledge`, {}),
    dispatchCrash: (id, targets) => request('POST', `/api/crashes/${encodeURIComponent(id)}/dispatch`, { targets }),
    getCrashReport: (id) => request('GET', `/api/crashes/${encodeURIComponent(id)}/report`),
    nearestHospitals: (at, limit = 3) =>
      request('GET', '/api/hospitals/nearest', undefined, { lat: at.lat, lon: at.lon, limit }),
    getAnalytics: (q) => request('GET', '/api/analytics', undefined, { days: q.days, camera_id: q.camera_id }),
    getPedestrianSummary: (q) => request('GET', '/api/pedestrian', undefined, q),
    listDocumentFlags: () => request('GET', '/api/documents', undefined, { status: 'flagged' }),
    lookupDocuments: (plate) => request('POST', '/api/documents/lookup', { plate }),
    getAccuracy: () => request('GET', '/api/accuracy'),
    getLedMessage: (boardId) => request('GET', `/api/led/${encodeURIComponent(boardId)}`),
    getBoardPolicy: (boardId) => request('GET', `/api/led/${encodeURIComponent(boardId)}/policy`),
    saveBoardPolicy: (policy) => request('PUT', `/api/led/${encodeURIComponent(policy.board_id)}/policy`, policy),
    listBoardDisplays: (boardId, q = {}) =>
      request('GET', `/api/led/${encodeURIComponent(boardId)}/displays`, undefined, { limit: q.limit }),
    retractBoardDisplay: (displayId) =>
      request('POST', `/api/led/displays/${encodeURIComponent(displayId)}/retract`, { reason: 'false_alarm' }),
    stream: () => {
      if (!streamSingleton) streamSingleton = createWebSocketStream(`${wsBase}/ws/events`)
      return streamSingleton
    },
  }
}

/** WebSocket stream with exponential back-off reconnects. */
export function createWebSocketStream(url: string): LiveStream {
  const handlers = new Set<(m: StreamMessage) => void>()
  const statusHandlers = new Set<(s: StreamStatus) => void>()
  let status: StreamStatus = 'connecting'
  let socket: WebSocket | null = null
  let retry = 0
  let closed = false
  let timer: number | null = null

  const setStatus = (s: StreamStatus) => {
    status = s
    statusHandlers.forEach((h) => h(s))
  }

  const connect = () => {
    if (closed) return
    setStatus('connecting')
    socket = new WebSocket(url)
    socket.onopen = () => {
      retry = 0
      setStatus('open')
    }
    socket.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as StreamMessage
        handlers.forEach((h) => h(msg))
      } catch {
        /* ignore malformed frames */
      }
    }
    socket.onclose = () => {
      setStatus('closed')
      if (closed) return
      const delay = Math.min(15000, 500 * 2 ** retry++)
      timer = window.setTimeout(connect, delay)
    }
    socket.onerror = () => socket?.close()
  }
  connect()

  return {
    subscribe(h) {
      handlers.add(h)
      return () => handlers.delete(h)
    },
    onStatus(h) {
      statusHandlers.add(h)
      return () => statusHandlers.delete(h)
    },
    status: () => status,
    close() {
      closed = true
      if (timer) window.clearTimeout(timer)
      socket?.close()
    },
  }
}
