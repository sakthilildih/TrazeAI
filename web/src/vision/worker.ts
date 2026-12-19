/**
 * Runs the five models on one photo, in a background thread of the browser. The photo is never sent anywhere.
 * Same steps as engine/photo.py. The model files are in public/vision.
 */
import type * as Ort from 'onnxruntime-web'
import type { Box, CrashLook, PhotoResult, Progress, SeenBike, SeenPlate } from './types'
import { headsOn, indianNumber, phoneAt, singles, SURE, type Row } from './rules'

type Name = 'helmet' | 'plate' | 'phone' | 'riders' | 'read' | 'vehicles' | 'crash'
const SIZE = { helmet: 640, plate: 640, phone: 480, riders: 224, vehicles: 960, crash: 224 }
const LETTERS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const FILES = `${import.meta.env.BASE_URL}vision/`
/** Download size of each model, to show how far it is. */
const BYTES: Record<Name, number> = { helmet: 9_700_000, plate: 9_700_000, phone: 9_700_000, riders: 5_600_000, read: 15_800_000, vehicles: 9_800_000, crash: 5_600_000 }

const say = (id: number, m: { progress: Progress } | { result: PhotoResult | CrashLook[] } | { error: string }) => self.postMessage({ id, ...m })

/* ------------------------------------------------------------------ models */

let ort: typeof Ort
let device: 'webgpu' | 'wasm' = 'wasm'
const sessions = new Map<Name, Promise<Ort.InferenceSession>>()
let loaded = 0
let onLoad: (() => void) | null = null

/** The graphics card takes one job at a time: a model that starts, or a model that runs. */
let queue: Promise<unknown> = Promise.resolve()
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const mine = queue.then(job)
  queue = mine.catch(() => null)
  return mine
}

async function bytes(file: string, count = true): Promise<ArrayBuffer> {
  const r = await fetch(FILES + file)
  if (!r.ok || !r.body) throw new Error(`The model file ${file} is missing`)
  const parts: Uint8Array[] = []
  let n = 0
  for (const reader = r.body.getReader(); ; ) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
    n += value.length
    if (count) {
      loaded += value.length
      onLoad?.()
    }
  }
  const out = new Uint8Array(n)
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out.buffer
}

/** The weights are stored as 8-bit numbers with one scale for each channel. This makes normal numbers of them. */
function unpack(raw: ArrayBuffer, table: { bytes: number; tensors: [number, number, number][] }): Uint8Array {
  const out = new Float32Array(table.bytes / 4)
  let at = 0
  for (const [n, channels, start] of table.tensors) {
    if (channels) {
      const scale = new Float32Array(raw, start, channels)
      const small = new Int8Array(raw, start + 4 * channels, n)
      const each = n / channels
      for (let c = 0, i = 0; c < channels; c++) for (const end = i + each; i < end; i++) out[at + i] = small[i] * scale[c]
    } else out.set(new Float32Array(raw, start, n), at)
    at += n
  }
  return new Uint8Array(out.buffer)
}

function model(name: Name): Promise<Ort.InferenceSession> {
  let s = sessions.get(name)
  if (!s) {
    s = (async () => {
      const [graph, raw, table] = await Promise.all([bytes(`${name}.onnx`), bytes(`${name}.bin`), bytes(`${name}.json`, false)])
      const data = unpack(raw, JSON.parse(new TextDecoder().decode(table)))
      return inTurn(() =>
        ort.InferenceSession.create(new Uint8Array(graph), {
          executionProviders: device === 'webgpu' ? ['webgpu', 'wasm'] : ['wasm'],
          externalData: [{ path: 'w', data }],
        }),
      )
    })()
    sessions.set(name, s)
    s.catch(() => sessions.delete(name))
  }
  return s
}

let ready: Promise<void> | null = null
/** WebGPU when the browser has it, otherwise the processor. */
function start(): Promise<void> {
  ready ??= (async () => {
    const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu
    const adapter = await gpu?.requestAdapter().catch(() => null)
    if (adapter) {
      ort = await import('onnxruntime-web/webgpu')
      device = 'webgpu'
    } else ort = await import('onnxruntime-web/wasm')
    ort.env.logLevel = 'error'
    if (!self.crossOriginIsolated) ort.env.wasm.numThreads = 1
  })()
  return ready
}

async function run(name: Name, input: Float32Array, dims: number[]): Promise<{ data: Float32Array; dims: readonly number[] }> {
  const s = await model(name)
  return inTurn(async () => {
    const out = (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', input, dims) }))[s.outputNames[0]]
    return { data: out.data as Float32Array, dims: out.dims }
  })
}

/* ---------------------------------------------------------------- pictures */

function pixels(photo: OffscreenCanvas, [x1, y1, x2, y2]: Box, w: number, h: number, x = 0, y = 0, cw = w, ch = h): Uint8ClampedArray {
  const c = new OffscreenCanvas(cw, ch)
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.fillStyle = 'rgb(114 114 114)'
  g.fillRect(0, 0, cw, ch)
  g.imageSmoothingQuality = 'high'
  g.drawImage(photo, x1, y1, x2 - x1, y2 - y1, x, y, w, h)
  return g.getImageData(0, 0, cw, ch).data
}

/** A part of the photo in the middle of a grey square, as the models want it. */
function square(photo: OffscreenCanvas, part: Box, size: number, grey: boolean) {
  const k = size / Math.max(part[2] - part[0], part[3] - part[1])
  const w = Math.max(1, Math.min(size, Math.round((part[2] - part[0]) * k)))
  const h = Math.max(1, Math.min(size, Math.round((part[3] - part[1]) * k)))
  const x = Math.floor((size - w) / 2)
  const y = Math.floor((size - h) / 2)
  const d = pixels(photo, part, w, h, x, y, size, size)
  const n = size * size
  const out = new Float32Array(3 * n)
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    const [r, g, b] = [d[j], d[j + 1], d[j + 2]]
    const l = grey ? Math.round(0.299 * r + 0.587 * g + 0.114 * b) : 0
    out[i] = (grey ? l : r) / 255
    out[i + n] = (grey ? l : g) / 255
    out[i + 2 * n] = (grey ? l : b) / 255
  }
  return { out, k, x, y }
}

/** Runs a model on a part of the photo. Rows of x1, y1, x2, y2, how sure, class, in pixels of the photo. */
async function find(name: 'helmet' | 'plate' | 'phone' | 'vehicles', photo: OffscreenCanvas, part: Box, least: number, grey = false): Promise<Row[]> {
  const size = SIZE[name]
  const { out, k, x, y } = square(photo, part, size, grey)
  const { data, dims } = await run(name, out, [1, 3, size, size])
  const [, values, n] = dims
  const rows: Row[] = []
  for (let i = 0; i < n; i++) {
    let sure = 0
    let kind = 0
    for (let c = 4; c < values; c++)
      if (data[c * n + i] > sure) {
        sure = data[c * n + i]
        kind = c - 4
      }
    if (sure < least) continue
    const [cx, cy, w, h] = [data[i], data[n + i], data[2 * n + i], data[3 * n + i]]
    rows.push([(cx - w / 2 - x) / k + part[0], (cy - h / 2 - y) / k + part[1], (cx + w / 2 - x) / k + part[0], (cy + h / 2 - y) / k + part[1], sure, kind])
  }
  return singles(rows, 0.5, true)
}

const inside = (b: Box, photo: OffscreenCanvas): Box => [
  Math.max(0, Math.floor(b[0])),
  Math.max(0, Math.floor(b[1])),
  Math.min(photo.width, Math.ceil(b[2])),
  Math.min(photo.height, Math.ceil(b[3])),
]

/* ------------------------------------------------------------------- plate */

async function readLine(photo: OffscreenCanvas, part: Box): Promise<{ text: string; sure: number }> {
  const w = Math.min(640, Math.max(16, Math.round(((part[2] - part[0]) * 48) / (part[3] - part[1]))))
  const wide = Math.max(w, 320)
  const d = pixels(photo, part, w, 48)
  const x = new Float32Array(3 * 48 * wide)
  for (let r = 0; r < 48; r++)
    for (let c = 0; c < w; c++) for (let k = 0; k < 3; k++) x[k * 48 * wide + r * wide + c] = (d[(r * w + c) * 4 + (2 - k)] / 255 - 0.5) / 0.5
  const { data, dims } = await run('read', x, [1, 3, 48, wide])
  const [steps, kinds] = [dims[1], dims[2]]
  let text = ''
  let total = 0
  for (let i = 0, before = 0; i < steps; i++) {
    let best = 0
    for (let k = 1; k < kinds; k++) if (data[i * kinds + k] > data[i * kinds + best]) best = k
    if (best && best !== before) {
      text += LETTERS[best - 1]
      total += data[i * kinds + best]
    }
    before = best
  }
  return { text, sure: text ? total / text.length : 0 }
}

/** Plates have one line or two. Both are tried, and the one that gives an Indian number is taken. */
async function readPlate(photo: OffscreenCanvas, box: Row): Promise<SeenPlate> {
  const w = box[2] - box[0]
  const h = box[3] - box[1]
  const p = inside([box[0] - 0.03 * w, box[1] - 0.05 * h, box[2] + 0.03 * w, box[3] + 0.05 * h], photo)
  const tall = p[3] - p[1]
  const seen: SeenPlate = { box: box.slice(0, 4) as Box, text: '', valid: false, sure: 0 }
  if (tall < 12 || p[2] - p[0] < 30) return seen
  const tries: { text: string; sure: number }[] = []
  if (w / h < 3.4)
    for (const a of [0.5, 0.45, 0.55]) {
      const top = await readLine(photo, [p[0], p[1], p[2], p[1] + (a + 0.05) * tall])
      const low = await readLine(photo, [p[0], p[1] + (a - 0.05) * tall, p[2], p[3]])
      tries.push({ text: top.text + low.text, sure: Math.min(top.sure, low.sure) })
    }
  if (w / h > 2.2) tries.push(await readLine(photo, p))
  let best = -Infinity
  for (const t of tries) {
    const n = indianNumber(t.text)
    const good = n ? t.sure - 0.12 * n.changed : t.sure - 1
    if (good > best) {
      best = good
      Object.assign(seen, { text: n?.text ?? t.text, valid: !!n, sure: t.sure })
    }
  }
  return seen
}

/* ------------------------------------------------------------------- photo */

async function check(id: number, bitmap: ImageBitmap): Promise<PhotoResult> {
  const photo = new OffscreenCanvas(bitmap.width, bitmap.height)
  photo.getContext('2d')!.drawImage(bitmap, 0, 0)
  bitmap.close()
  const whole: Box = [0, 0, photo.width, photo.height]
  await start()
  const names: Name[] = ['helmet', 'plate', 'riders', 'phone', 'read']
  const total = names.reduce((s, n) => s + BYTES[n], 0)
  onLoad = () => say(id, { progress: { step: 'models', loaded: Math.min(loaded, total), total } })
  await Promise.all(names.map(model))
  onLoad = null
  say(id, { progress: { step: 'riders' } })
  const t0 = performance.now()

  const first = await find('helmet', photo, whole, 0.25)
  const bikes = singles(first.filter((r) => r[5] === 0 && r[4] >= SURE.bike), 0.55, false, true)
    .sort((a, b) => b[3] - b[1] - (a[3] - a[1]))
    .slice(0, 6)
  const plates = (await find('plate', photo, whole, 0.25, true)).filter((r) => r[4] >= SURE.plate)
  const seen: SeenBike[] = []
  for (const b of bikes) {
    const [w, h] = [b[2] - b[0], b[3] - b[1]]
    const part = inside([b[0] - 0.1 * h, b[1] - 0.1 * h, b[2] + 0.1 * h, b[3] + 0.1 * h], photo)
    const heads = headsOn(b, await find('helmet', photo, part, 0.25), await find('helmet', photo, part, 0.25, true))
    if (!heads.length) continue // a parked bike, or not a bike at all
    const phone = phoneAt(await find('phone', photo, part, 0.25), heads, b)
    const grown = inside([b[0] - 0.08 * w, b[1] - 0.08 * h, b[2] + 0.08 * w, b[3] + 0.08 * h], photo)
    const three = (await run('riders', square(photo, grown, SIZE.riders, false).out, [1, 3, SIZE.riders, SIZE.riders])).data[1]
    const mine = [...plates, ...(await find('plate', photo, part, 0.25, true))]
      .filter((p) => {
        const [x, y] = [(p[0] + p[2]) / 2, (p[1] + p[3]) / 2]
        return p[4] >= SURE.plate && x > b[0] && x < b[2] && y > b[1] + 0.4 * h && y < b[3]
      })
      .sort((p, q) => q[4] - p[4])[0]
    say(id, { progress: { step: 'plate' } })
    seen.push({ box: b.slice(0, 4) as Box, heads, three, phone, plate: mine ? await readPlate(photo, mine) : null })
  }
  const others = plates.filter((p) => !bikes.some((b) => (p[0] + p[2]) / 2 > b[0] && (p[0] + p[2]) / 2 < b[2] && (p[1] + p[3]) / 2 > b[1] && (p[1] + p[3]) / 2 < b[3]))
  const rest: SeenPlate[] = []
  for (const p of others.slice(0, 6)) rest.push(await readPlate(photo, p))
  return { width: photo.width, height: photo.height, bikes: seen, plates: rest, ms: performance.now() - t0, device }
}

/** Classes of plain YOLO: bicycle, car, motorbike, bus, truck. */
const VEHICLES = [1, 2, 3, 5, 7]

/** Cuts out every vehicle with the road around it and asks the crash model. Same steps as training/crash.py. */
async function crash(id: number, bitmap: ImageBitmap): Promise<CrashLook[]> {
  const photo = new OffscreenCanvas(bitmap.width, bitmap.height)
  photo.getContext('2d')!.drawImage(bitmap, 0, 0)
  bitmap.close()
  await start()
  const total = BYTES.vehicles + BYTES.crash
  let base = -1
  onLoad = () => {
    if (base < 0) base = loaded
    say(id, { progress: { step: 'models', loaded: Math.min(loaded - base, total), total } })
  }
  await Promise.all([model('vehicles'), model('crash')])
  onLoad = null
  const boxes = singles((await find('vehicles', photo, [0, 0, photo.width, photo.height], 0.2)).filter((r) => VEHICLES.includes(r[5])), 0.7)
  const out: CrashLook[] = []
  for (const b of boxes.slice(0, 24)) {
    const s = Math.max(2 * Math.max(b[2] - b[0], b[3] - b[1]), 96) / 2
    const [x, y] = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]
    const { data } = await run('crash', square(photo, [x - s, y - s, x + s, y + s], SIZE.crash, false).out, [1, 3, SIZE.crash, SIZE.crash])
    out.push({ box: b.slice(0, 4) as Box, sure: data[0] })
  }
  return out.sort((a, b) => b.sure - a.sure)
}

let turn: Promise<unknown> = Promise.resolve()
self.onmessage = (e: MessageEvent<{ id: number; bitmap: ImageBitmap; kind: 'photo' | 'crash' }>) => {
  const { id, bitmap, kind } = e.data
  turn = turn.then(() =>
    (kind === 'crash' ? crash(id, bitmap) : check(id, bitmap)).then(
      (result) => say(id, { result }),
      (err: unknown) => say(id, { error: err instanceof Error ? err.message : String(err) }),
    ),
  )
}
