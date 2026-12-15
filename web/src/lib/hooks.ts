import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

/* ---------------------------------------------------------- reduced motion */

const RM_QUERY = '(prefers-reduced-motion: reduce)'

function subscribeReducedMotion(cb: () => void) {
  const mq = window.matchMedia(RM_QUERY)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(RM_QUERY).matches,
    () => false,
  )
}

/* ------------------------------------------------------------------- clock */

let nowValue = Date.now()
const nowListeners = new Set<() => void>()
let nowTimer: number | null = null

function subscribeNow(cb: () => void) {
  nowListeners.add(cb)
  if (nowTimer === null) {
    nowValue = Date.now()
    nowTimer = window.setInterval(() => {
      nowValue = Date.now()
      nowListeners.forEach((l) => l())
    }, 1000)
  }
  return () => {
    nowListeners.delete(cb)
    if (nowListeners.size === 0 && nowTimer !== null) {
      window.clearInterval(nowTimer)
      nowTimer = null
    }
  }
}

/** Wall clock that ticks once a second (shared timer). */
export function useNow(): number {
  return useSyncExternalStore(subscribeNow, () => nowValue, () => nowValue)
}

/* ------------------------------------------------------------ element size */

export function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect
      setSize((s) =>
        Math.abs(s.width - r.width) < 0.5 && Math.abs(s.height - r.height) < 0.5
          ? s
          : { width: r.width, height: r.height },
      )
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, size] as const
}

/* ---------------------------------------------------------------- async data */

export interface AsyncState<T> {
  data: T | undefined
  error: Error | null
  loading: boolean
}

/**
 * Loads data for a key. Keeps the previous data while a new key loads (no skeleton flash).
 * The loader is read from a ref that is refreshed after each render.
 */
export function useAsync<T>(key: string, loader: () => Promise<T>): AsyncState<T> & { reload: () => void } {
  const loaderRef = useRef(loader)
  const [state, setState] = useState<{ key: string | null; data: T | undefined; error: Error | null }>({
    key: null,
    data: undefined,
    error: null,
  })
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    loaderRef.current = loader
  })

  useEffect(() => {
    let alive = true
    loaderRef
      .current()
      .then((data) => {
        if (alive) setState({ key, data, error: null })
      })
      .catch((error: unknown) => {
        if (alive)
          setState((s) => ({
            key,
            data: s.data,
            error: error instanceof Error ? error : new Error(String(error)),
          }))
      })
    return () => {
      alive = false
    }
  }, [key, nonce])

  return {
    data: state.data,
    error: state.error,
    loading: state.key !== key,
    reload: () => setNonce((n) => n + 1),
  }
}
