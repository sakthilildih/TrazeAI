import type { TrazeApi } from './client'
import { API_URL, IS_MOCK, WS_URL } from './config'
import { createHttpApi } from './http'
import { createMockApi, type MockDemoControls } from './mock/mockApi'

const mock = IS_MOCK ? createMockApi() : null

/** The single API instance. VITE_API_URL empty -> mock generator; set -> real server. */
export const api: TrazeApi = mock ?? createHttpApi(API_URL, WS_URL)

/** Demo-only controls (simulation events, staged crash). null when connected to a real server. */
export const demo: MockDemoControls | null = mock?.demo ?? null

export { IS_MOCK }
export type { TrazeApi }
