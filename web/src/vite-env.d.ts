/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string
  readonly VITE_DEMO_VIDEO_URL?: string
  readonly VITE_DETECTIONS_URL?: string
  readonly VITE_OSRM_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
