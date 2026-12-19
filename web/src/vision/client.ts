/** Sends a photo to the background thread and gives back what the models saw. */
import type { CrashLook, PhotoResult, Progress } from './types'

type Result = PhotoResult | CrashLook[]
type Answer = { id: number; progress?: Progress; result?: Result; error?: string }

let worker: Worker | null = null
let last = 0
const waiting = new Map<number, { resolve: (r: Result) => void; reject: (e: Error) => void; onProgress?: (p: Progress) => void }>()

function thread(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<Answer>) => {
      const { id, progress, result, error } = e.data
      const job = waiting.get(id)
      if (!job) return
      if (progress) return job.onProgress?.(progress)
      waiting.delete(id)
      if (result) job.resolve(result)
      else job.reject(new Error(error))
    }
    worker.onerror = (e) => {
      for (const job of waiting.values()) job.reject(new Error(e.message || 'The models could not start in this browser'))
      waiting.clear()
      worker = null
    }
  }
  return worker
}

/** The longest side the models get. Larger photos are made smaller first; a plate is still sharp at this size. */
const LONGEST = 2560

export async function openPhoto(file: Blob): Promise<ImageBitmap> {
  const full = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const k = LONGEST / Math.max(full.width, full.height)
  if (k >= 1) return full
  const small = await createImageBitmap(full, { resizeWidth: Math.round(full.width * k), resizeHeight: Math.round(full.height * k), resizeQuality: 'high' })
  full.close()
  return small
}

function ask(kind: 'photo' | 'crash', bitmap: ImageBitmap, onProgress?: (p: Progress) => void): Promise<Result> {
  const id = ++last
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject, onProgress })
    thread().postMessage({ id, bitmap, kind }, [bitmap])
  })
}

export const checkPhoto = (bitmap: ImageBitmap, onProgress?: (p: Progress) => void) => ask('photo', bitmap, onProgress) as Promise<PhotoResult>

/** Every vehicle in the picture with its crash score, the highest first. */
export const lookForCrash = (bitmap: ImageBitmap, onProgress?: (p: Progress) => void) => ask('crash', bitmap, onProgress) as Promise<CrashLook[]>
