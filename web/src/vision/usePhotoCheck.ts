/** Runs the models on one photo and tells how far they are. A newer photo stops the older one. */
import { useCallback, useRef, useState } from 'react'
import { checkPhoto, openPhoto } from './client'
import type { PhotoResult, Progress } from './types'

type State =
  | { at: 'empty' }
  | { at: 'working'; url: string; progress: Progress | null }
  | { at: 'done'; url: string; result: PhotoResult }
  | { at: 'failed'; url: string | null; why: string }

const MIN_MS = 3600

export function usePhotoCheck() {
  const [state, setState] = useState<State>({ at: 'empty' })
  const run = useRef(0)

  const check = useCallback(async (file: Blob) => {
    const mine = ++run.current
    const url = URL.createObjectURL(file)
    const set = (s: State) => mine === run.current && setState(s)
    set({ at: 'working', url, progress: null })
    let bitmap: ImageBitmap
    try {
      bitmap = await openPhoto(file)
    } catch {
      return set({ at: 'failed', url: null, why: 'This file is not a photo the browser can open. Use a JPG or PNG.' })
    }
    try {
      const t0 = Date.now()
      const result = await checkPhoto(bitmap, (progress) => set({ at: 'working', url, progress }))
      // Let the steps show for a few seconds, so the answer does not pop up out of nowhere.
      await new Promise((r) => setTimeout(r, Math.max(0, MIN_MS - (Date.now() - t0))))
      set({ at: 'done', url, result })
    } catch (e) {
      set({ at: 'failed', url, why: e instanceof Error ? e.message : 'The models could not run in this browser.' })
    }
  }, [])

  return { state, check }
}
