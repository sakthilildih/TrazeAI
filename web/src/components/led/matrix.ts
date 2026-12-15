/**
 * What the LED board shows, one canvas pixel per LED (160 x 48). The same image feeds the board in
 * the 3D street and the boards drawn on the page, so they always agree.
 *
 * Letters are drawn with a 2-dot pen along short paths, which gives the bold, slightly clipped
 * shapes of a roadside board. Lines that are too long for that fall back to the 5x7 font.
 */
import type { LedKind, LedTone } from '../../api/types'
import { GLYPH_H, GLYPH_W, glyph } from './font5x7'

export const LED_COLS = 160
export const LED_ROWS = 48
/** Width of the picture panel on the left, in LEDs. */
export const PANEL = 48

export const LED_COLOUR: Record<LedTone, string> = { red: '#ff3a2c', amber: '#ffb01f', green: '#35f094' }

/** Pen paths on a grid; the pen covers 2 x 2 dots. Glyphs are 12 dots high. */
const PEN: Record<string, string> = {
  A: '0,10 0,2 2,0 3,0 5,2 5,10;0,6 5,6',
  B: '0,0 0,10;0,0 4,0 5,1 5,4 4,5 0,5;4,5 5,6 5,9 4,10 0,10',
  C: '5,2 5,1 4,0 1,0 0,1 0,9 1,10 4,10 5,9 5,8',
  D: '0,0 0,10 3,10 5,8 5,2 3,0 0,0',
  E: '5,0 0,0 0,10 5,10;0,5 4,5',
  F: '5,0 0,0 0,10;0,5 4,5',
  G: '5,2 5,1 4,0 1,0 0,1 0,9 1,10 4,10 5,9 5,5 3,5',
  H: '0,0 0,10;5,0 5,10;0,5 5,5',
  I: '0,0 0,10',
  J: '5,0 5,9 4,10 1,10 0,9 0,8',
  K: '0,0 0,10;5,0 5,1 1,5 5,9 5,10',
  L: '0,0 0,10 5,10',
  M: '0,10 0,0 3,4 6,0 6,10',
  N: '0,10 0,0 0,1 5,9;5,0 5,10',
  O: '1,0 4,0 5,1 5,9 4,10 1,10 0,9 0,1 1,0',
  P: '0,10 0,0 4,0 5,1 5,4 4,5 0,5',
  Q: '1,0 4,0 5,1 5,9 4,10 1,10 0,9 0,1 1,0;3,7 5,10',
  R: '0,10 0,0 4,0 5,1 5,4 4,5 0,5;2,5 5,9 5,10',
  S: '5,1 4,0 1,0 0,1 0,4 1,5 4,5 5,6 5,9 4,10 1,10 0,9',
  T: '0,0 4,0;2,0 2,10',
  U: '0,0 0,9 1,10 4,10 5,9 5,0',
  V: '0,0 0,5 2,10 3,10 5,5 5,0',
  W: '0,0 0,10 3,6 6,10 6,0',
  X: '0,0 0,1 5,9 5,10;5,0 5,1 0,9 0,10',
  Y: '0,0 0,3 2,5 2,10;4,0 4,3 2,5',
  Z: '0,0 5,0 5,1 0,9 0,10 5,10',
  '0': '1,0 4,0 5,1 5,9 4,10 1,10 0,9 0,1 1,0',
  '1': '0,2 2,0 2,10',
  '2': '0,1 1,0 4,0 5,1 5,4 0,9 0,10 5,10',
  '3': '0,1 1,0 4,0 5,1 5,4 4,5 2,5;4,5 5,6 5,9 4,10 1,10 0,9',
  '4': '4,10 4,0 0,6 0,7 5,7',
  '5': '5,0 0,0 0,4 4,4 5,5 5,9 4,10 1,10 0,9',
  '6': '5,1 4,0 1,0 0,1 0,9 1,10 4,10 5,9 5,6 4,5 0,5',
  '7': '0,0 5,0 5,1 2,7 2,10',
  '8': '1,0 4,0 5,1 5,4 4,5 1,5 0,4 0,1 1,0;1,5 0,6 0,9 1,10 4,10 5,9 5,6 4,5',
  '9': '5,5 1,5 0,4 0,1 1,0 4,0 5,1 5,9 4,10 1,10 0,9',
  '•': '0,4 2,4 2,6 0,6 0,4',
  '%': '5,0 5,1 0,9 0,10;0,0 0,1;5,9 5,10',
  '.': '0,10 0,10',
  ',': '0,10 0,11',
  ':': '0,3 0,3;0,8 0,8',
  '!': '0,0 0,6;0,10 0,10',
  "'": '0,0 0,2',
  '-': '0,5 3,5',
  '+': '0,5 4,5;2,3 2,7',
  '/': '4,0 4,1 0,9 0,10',
  '(': '2,0 0,2 0,8 2,10',
  ')': '0,0 2,2 2,8 0,10',
}
const BIG_H = 12

interface Glyph {
  dots: [number, number][]
  w: number
}
const penCache = new Map<string, Glyph | null>()

function bigGlyph(ch: string): Glyph | null {
  const hit = penCache.get(ch)
  if (hit !== undefined) return hit
  const src = PEN[ch]
  if (!src) {
    penCache.set(ch, null)
    return null
  }
  const on = new Set<number>()
  let w = 0
  const stamp = (x: number, y: number) => {
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      if (y + dy < 0 || y + dy > BIG_H) continue
      on.add((y + dy) * 64 + x + dx)
      w = Math.max(w, x + dx + 1)
    }
  }
  for (const part of src.split(';')) {
    const pts = part.split(' ').map((p) => p.split(',').map(Number) as [number, number])
    stamp(...pts[0])
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1]
      const [x1, y1] = pts[i]
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
      for (let k = 1; k <= n; k++) stamp(Math.round(x0 + ((x1 - x0) * k) / n), Math.round(y0 + ((y1 - y0) * k) / n))
    }
  }
  const g = { dots: [...on].map((v) => [v % 64, v >> 6] as [number, number]), w }
  penCache.set(ch, g)
  return g
}

const SPACE = 4

function bigWidth(text: string): number | null {
  let w = 0
  for (const ch of text) {
    if (ch === ' ') w += SPACE
    else {
      const g = bigGlyph(ch)
      if (!g) return null
      w += g.w + 1
    }
  }
  return w - 1
}

const smallWidth = (text: string) => text.length * (GLYPH_W + 1) - 1

/** Lays the lines out in a box and calls `dot` for every lit LED. */
function layout(lines: string[], x0: number, cols: number, rows: number, dot: (x: number, y: number) => void) {
  const items = lines.map((raw) => {
    const text = raw.toUpperCase()
    const w = bigWidth(text)
    return w !== null && w <= cols ? { text, big: true, w } : { text, big: false, w: smallWidth(text) }
  })
  const height = (gap: number) => items.reduce((s, i) => s + (i.big ? BIG_H : GLYPH_H), 0) + gap * (items.length - 1)
  while (height(2) > rows && items.some((i) => i.big)) {
    const last = items.findLastIndex((i) => i.big)
    items[last] = { ...items[last], big: false, w: smallWidth(items[last].text) }
  }
  const gap = Math.min(5, Math.max(2, Math.floor((rows - height(0)) / (items.length + 1))))
  let y = Math.round((rows - height(gap)) / 2)
  for (const it of items) {
    let x = x0 + Math.max(0, Math.round((cols - it.w) / 2))
    for (const ch of it.text) {
      if (it.big) {
        if (ch === ' ') x += SPACE
        else {
          const g = bigGlyph(ch)!
          for (const [dx, dy] of g.dots) dot(x + dx, y + dy)
          x += g.w + 1
        }
      } else {
        const g = glyph(ch)
        for (let r = 0; r < GLYPH_H; r++) for (let c = 0; c < GLYPH_W; c++) if (g[r][c]) dot(x + c, y + r)
        x += GLYPH_W + 1
      }
    }
    y += (it.big ? BIG_H : GLYPH_H) + gap
  }
}

/* -------------------------------------------------------------- pictograms */

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

/** Two-wheeler with n people, side view, for the 48 x 48 panel. */
function bike(c: Ctx, people: number, colour: string, helmets: boolean) {
  c.save()
  c.strokeStyle = c.fillStyle = colour
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.lineWidth = 2.4
  for (const x of [13, 35]) {
    c.beginPath()
    c.arc(x, 35.5, 4.6, 0, Math.PI * 2)
    c.stroke()
  }
  c.lineWidth = 3
  c.beginPath()
  c.moveTo(13, 33)
  c.lineTo(20, 27.5)
  c.lineTo(30, 27.5)
  c.lineTo(35, 35)
  c.moveTo(35, 35)
  c.lineTo(32.5, 20.5)
  c.stroke()
  const seats = people === 1 ? [24] : people === 2 ? [26, 17.5] : [28, 20.5, 13]
  seats.forEach((x, i) => {
    c.lineWidth = 3.4
    c.beginPath()
    c.moveTo(x - 1, 25)
    c.lineTo(x + 1, 17)
    if (i === 0) c.lineTo(x + 5, 21)
    c.stroke()
    c.beginPath()
    c.arc(x + 1.6, 11.4, 3, 0, Math.PI * 2)
    c.fill()
    if (helmets) {
      c.beginPath()
      c.arc(x + 1.6, 11, 4.4, Math.PI * 0.95, Math.PI * 2.1)
      c.fill()
    }
  })
  c.restore()
}

function ring(c: Ctx, slash = false) {
  c.strokeStyle = '#ff3a2c'
  c.lineWidth = 4
  c.beginPath()
  c.arc(24, 24, 20.5, 0, Math.PI * 2)
  c.stroke()
  if (slash) {
    c.lineWidth = 3.4
    c.beginPath()
    c.moveTo(9.5, 9.5)
    c.lineTo(38.5, 38.5)
    c.stroke()
  }
}

/** Draws a picture for the message kind into the left panel. */
export function pictogram(c: Ctx, kind: LedKind, lines: string[], speedLimit: number) {
  const text = lines.join(' ')
  if (kind === 'speed') {
    c.fillStyle = '#f7f7f2'
    c.beginPath()
    c.arc(24, 24, 19, 0, Math.PI * 2)
    c.fill()
    ring(c)
    c.fillStyle = '#000'
    const label = String(speedLimit)
    layout([label], 24 - 14, 28, 48, (x, y) => c.fillRect(x, y, 1, 1))
  } else if (kind === 'yield') {
    c.fillStyle = '#1763d6'
    c.fillRect(4, 4, 40, 40)
    c.fillStyle = '#f7f7f2'
    c.beginPath()
    c.moveTo(24, 8)
    c.lineTo(41, 39)
    c.lineTo(7, 39)
    c.fill()
    c.strokeStyle = c.fillStyle = '#000'
    c.lineWidth = 2.6
    c.lineCap = 'round'
    c.beginPath()
    c.arc(24.5, 17.5, 2.2, 0, Math.PI * 2)
    c.fill()
    c.beginPath()
    c.moveTo(24, 21)
    c.lineTo(23, 28)
    c.lineTo(19, 35)
    c.moveTo(23, 28)
    c.lineTo(28, 35)
    c.moveTo(24, 22.5)
    c.lineTo(29, 26)
    c.stroke()
  } else if (kind === 'hazard') {
    c.fillStyle = '#ffb01f'
    c.beginPath()
    c.moveTo(24, 4)
    c.lineTo(45, 42)
    c.lineTo(3, 42)
    c.fill()
    c.fillStyle = '#000'
    c.fillRect(22, 16, 4, 14)
    c.fillRect(22, 33, 4, 4)
  } else if (kind === 'violation') {
    if (/TRIPLE/.test(text)) bike(c, 3, '#ffffff', false)
    else if (/WRONG/.test(text)) {
      c.fillStyle = '#ff3a2c'
      c.beginPath()
      c.arc(24, 24, 21, 0, Math.PI * 2)
      c.fill()
      c.fillStyle = '#fff'
      c.fillRect(10, 20, 28, 8)
      return
    } else bike(c, 1, '#ffffff', false)
    ring(c, /TRIPLE/.test(text))
  } else {
    // a helmet, with a tick
    c.fillStyle = '#35f094'
    c.beginPath()
    c.moveTo(6, 30)
    c.bezierCurveTo(4, 12, 15, 5, 25, 5)
    c.bezierCurveTo(36, 5, 42, 13, 42, 23)
    c.lineTo(42, 30)
    c.lineTo(24, 30)
    c.lineTo(21, 34)
    c.lineTo(8, 34)
    c.fill()
    c.fillStyle = '#000'
    c.beginPath()
    c.moveTo(24, 16)
    c.lineTo(41, 16)
    c.lineTo(41.5, 24)
    c.lineTo(25, 24)
    c.quadraticCurveTo(20, 20, 24, 16)
    c.fill()
    c.strokeStyle = '#fff'
    c.lineWidth = 3
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.beginPath()
    c.moveTo(27, 39)
    c.lineTo(31, 43)
    c.lineTo(39, 34.5)
    c.stroke()
  }
}

/* ------------------------------------------------------------------- frame */

export interface LedContent {
  lines: string[]
  tone: LedTone
  kind: LedKind
  /** Snapshot for the picture panel. Without one, violations show a pictogram. */
  photo?: CanvasImageSource | null
  /** False leaves the whole board to the text. */
  panel?: boolean
  speedLimit?: number
  /** Lines to show in Tamil instead, drawn with the device's own Tamil font. */
  tamil?: string[]
}

export const TAMIL_FONT = '"Tamil Sangam MN", "Noto Sans Tamil", "Nirmala UI", "Latha", sans-serif'

let tamilOk: boolean | null = null
/** True when this device can draw Tamil letters. */
export function canDrawTamil(): boolean {
  if (tamilOk !== null) return tamilOk
  const c = document.createElement('canvas')
  c.width = 40
  c.height = 24
  const g = c.getContext('2d', { willReadFrequently: true })
  if (!g) return (tamilOk = false)
  const draw = (s: string) => {
    g.clearRect(0, 0, 40, 24)
    g.font = `18px ${TAMIL_FONT}`
    g.fillText(s, 2, 18)
    return g.getImageData(0, 0, 40, 24).data.join()
  }
  const letter = draw('\u0B95')
  return (tamilOk = letter !== draw('\u{10fffd}') && letter !== draw('\u0BAA'))
}

/** Tamil has no dot-matrix font here, so it is drawn small and cut to whole LEDs. */
function tamilDots(lines: string[], x0: number, cols: number, dot: (x: number, y: number) => void) {
  const k = 4
  const c = document.createElement('canvas')
  c.width = cols * k
  c.height = LED_ROWS * k
  const g = c.getContext('2d', { willReadFrequently: true })
  if (!g) return
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#fff'
  let size = 19 * k
  g.font = `700 ${size}px ${TAMIL_FONT}`
  const widest = Math.max(...lines.map((l) => g.measureText(l).width))
  size = Math.min(size, (size * (cols - 4) * k) / widest)
  g.font = `700 ${size}px ${TAMIL_FONT}`
  lines.forEach((l, i) => g.fillText(l, c.width / 2, ((i + 0.5) / lines.length) * c.height * 0.92 + c.height * 0.04))
  const d = g.getImageData(0, 0, c.width, c.height).data
  for (let y = 0; y < LED_ROWS; y++)
    for (let x = 0; x < cols; x++) {
      let a = 0
      for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) a += d[((y * k + j) * c.width + x * k + i) * 4 + 3]
      if (a / (k * k) > 112) dot(x0 + x, y)
    }
}

/** Paints a full board: black where LEDs are off. */
export function paintLed(c: Ctx, m: LedContent) {
  c.save()
  c.globalCompositeOperation = 'source-over'
  c.globalAlpha = 1
  c.fillStyle = '#000'
  c.fillRect(0, 0, LED_COLS, LED_ROWS)
  const panel = m.panel !== false
  if (panel) {
    if (m.photo) {
      c.imageSmoothingEnabled = true
      c.imageSmoothingQuality = 'high'
      c.drawImage(m.photo, 1, 1, PANEL - 2, LED_ROWS - 2)
    } else pictogram(c, m.kind, m.lines, m.speedLimit ?? 40)
  }
  c.fillStyle = LED_COLOUR[m.tone]
  const x0 = panel ? PANEL + 2 : 2
  const dot = (x: number, y: number) => c.fillRect(x, y, 1, 1)
  if (m.tamil && canDrawTamil()) tamilDots(m.tamil, x0, LED_COLS - x0 - 2, dot)
  else layout(m.lines, x0, LED_COLS - x0 - 2, LED_ROWS, dot)
  c.restore()
}

export function ledKey(m: LedContent): string {
  return `${m.tone}|${m.kind}|${m.panel !== false}|${m.photo ? 'photo' : ''}|${(m.tamil ?? m.lines).join('\n')}`
}
