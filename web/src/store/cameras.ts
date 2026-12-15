import { useSyncExternalStore } from 'react'
import { api } from '../api'
import type { Camera } from '../api/types'

let cameras: Camera[] | null = null
let loading = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

function load() {
  if (loading) return
  loading = true
  api
    .listCameras()
    .then((list) => {
      cameras = list
      emit()
    })
    .catch(() => {
      loading = false
    })
}

export function useCameras(): Camera[] | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      if (!cameras) load()
      return () => listeners.delete(cb)
    },
    () => cameras,
    () => cameras,
  )
}

export function setCamera(updated: Camera) {
  cameras = (cameras ?? []).map((c) => (c.id === updated.id ? updated : c))
  emit()
}

/** Display name; falls back to the id before the list has loaded. */
export function cameraName(id: string, list: Camera[] | null = cameras): string {
  return list?.find((c) => c.id === id)?.name ?? id.replace(/^cam-(\d+)$/, 'Demo Camera $1')
}
