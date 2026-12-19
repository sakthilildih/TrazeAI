/** Everything printed in the street: road signs, shop boards, number plate, letters on the road. */
import { canDrawTamil, TAMIL_FONT as TAMIL } from '../../../web/src/components/led/matrix'
import type { DecalArt } from './world.ts'

export const ATLAS = 2048

type Rect = readonly [x: number, y: number, w: number, h: number]

export const CELLS: Record<DecalArt, Rect> = {
  speed40: [0, 0, 384, 384],
  crossing: [384, 0, 384, 384],
  school: [768, 0, 384, 384],
  helmet: [1152, 0, 384, 384],
  slow: [1536, 0, 512, 768],
  plateHero: [0, 384, 384, 288],
  schoolName: [384, 384, 1152, 144],
  busStop: [384, 528, 768, 160],
  shop0: [0, 768, 1024, 224],
  shop1: [1024, 768, 1024, 224],
  shop2: [0, 992, 1024, 224],
  shop3: [1024, 992, 1024, 224],
  shop4: [0, 1216, 1024, 224],
  shop5: [1024, 1216, 1024, 224],
  shop6: [0, 1440, 1024, 224],
  shop7: [1024, 1440, 1024, 224],
}

const FACE = '"Archivo Variable", "Arial Narrow", sans-serif'

function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, weight: number, stretch: number, max: number, font = FACE) {
  g.font = `${weight} ${size}px ${font}`
  if ('fontStretch' in g) g.fontStretch = (stretch <= 62 ? 'extra-condensed' : stretch <= 75 ? 'condensed' : stretch <= 88 ? 'semi-condensed' : 'normal') as CanvasFontStretch
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  g.fillText(s, x, y, max)
}

function walker(g: CanvasRenderingContext2D, x: number, y: number, s: number) {
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.beginPath()
  g.arc(x, y - s * 0.86, s * 0.11, 0, Math.PI * 2)
  g.fill()
  g.lineWidth = s * 0.15
  g.beginPath()
  g.moveTo(x, y - s * 0.66)
  g.lineTo(x - s * 0.04, y - s * 0.36)
  g.stroke()
  g.lineWidth = s * 0.11
  g.beginPath()
  g.moveTo(x - s * 0.04, y - s * 0.36)
  g.lineTo(x - s * 0.22, y)
  g.moveTo(x - s * 0.04, y - s * 0.36)
  g.lineTo(x + s * 0.14, y - s * 0.18)
  g.lineTo(x + s * 0.18, y)
  g.stroke()
  g.lineWidth = s * 0.085
  g.beginPath()
  g.moveTo(x - s * 0.22, y - s * 0.4)
  g.lineTo(x - s * 0.02, y - s * 0.64)
  g.lineTo(x + s * 0.22, y - s * 0.44)
  g.stroke()
}

const SHOP: [bg: string, fg: string, english: string, tamil: string | null, accent: string][] = [
  ['#c8202c', '#ffffff', 'TEA STALL', 'டீ கடை', '#ffd23f'],
  ['#0d7a4f', '#ffffff', 'MEDICALS', 'மருந்தகம்', '#ffffff'],
  ['#ffc629', '#20242b', 'XEROX', null, '#d3202a'],
  ['#7a2e8f', '#ffe9a8', 'BAKERY', 'பேக்கரி', '#ff9ecf'],
  ['#0b57c4', '#ffffff', 'MOBILES', null, '#ffc629'],
  ['#f4eee2', '#9c2f2f', 'TAILORS', null, '#2f6f8f'],
  ['#21425f', '#ffffff', 'HARDWARE', null, '#ff8a3d'],
  ['#e8641b', '#ffffff', 'PUNCTURE SHOP', null, '#20242b'],
]

export function paintAtlas(canvas: HTMLCanvasElement, plate: string) {
  canvas.width = ATLAS
  canvas.height = ATLAS
  const g = canvas.getContext('2d')
  if (!g) return
  g.clearRect(0, 0, ATLAS, ATLAS)
  const tamil = canDrawTamil()
  const cell = (art: DecalArt, fn: (w: number, h: number) => void) => {
    const [x, y, w, h] = CELLS[art]
    g.save()
    g.beginPath()
    g.rect(x, y, w, h)
    g.clip()
    g.translate(x, y)
    fn(w, h)
    g.restore()
  }
  const disc = (w: number, fill: string, r = 0.485) => {
    g.fillStyle = fill
    g.beginPath()
    g.arc(w / 2, w / 2, w * r, 0, Math.PI * 2)
    g.fill()
  }

  cell('speed40', (w) => {
    disc(w, '#d3202a')
    disc(w, '#ffffff', 0.375)
    g.fillStyle = '#15171c'
    text(g, '40', w / 2, w * 0.655, w * 0.46, 800, 75, w * 0.6)
  })
  cell('crossing', (w) => {
    g.fillStyle = '#0b57c4'
    g.beginPath()
    g.roundRect(4, 4, w - 8, w - 8, w * 0.06)
    g.fill()
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.moveTo(w / 2, w * 0.13)
    g.lineTo(w * 0.9, w * 0.83)
    g.lineTo(w * 0.1, w * 0.83)
    g.fill()
    g.fillStyle = g.strokeStyle = '#15171c'
    walker(g, w * 0.51, w * 0.73, w * 0.46)
    for (let i = 0; i < 5; i++) g.fillRect(w * (0.26 + i * 0.105), w * 0.755, w * 0.055, w * 0.045)
  })
  cell('school', (w) => {
    g.lineJoin = 'round'
    g.fillStyle = '#ffffff'
    g.strokeStyle = '#d3202a'
    g.lineWidth = w * 0.09
    g.beginPath()
    g.moveTo(w / 2, w * 0.1)
    g.lineTo(w * 0.93, w * 0.86)
    g.lineTo(w * 0.07, w * 0.86)
    g.closePath()
    g.fill()
    g.stroke()
    g.fillStyle = g.strokeStyle = '#15171c'
    walker(g, w * 0.43, w * 0.77, w * 0.36)
    walker(g, w * 0.6, w * 0.77, w * 0.28)
  })
  cell('helmet', (w) => {
    disc(w, '#0b57c4')
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.moveTo(w * 0.22, w * 0.6)
    g.bezierCurveTo(w * 0.2, w * 0.32, w * 0.36, w * 0.24, w * 0.52, w * 0.24)
    g.bezierCurveTo(w * 0.7, w * 0.24, w * 0.79, w * 0.38, w * 0.79, w * 0.52)
    g.lineTo(w * 0.79, w * 0.62)
    g.lineTo(w * 0.52, w * 0.62)
    g.lineTo(w * 0.47, w * 0.7)
    g.lineTo(w * 0.25, w * 0.7)
    g.fill()
    g.fillStyle = '#0b57c4'
    g.beginPath()
    g.roundRect(w * 0.5, w * 0.4, w * 0.32, w * 0.13, w * 0.04)
    g.fill()
  })
  cell('slow', (w, h) => {
    g.fillStyle = 'rgba(246,247,244,0.94)'
    g.save()
    g.scale(1, h / 300)
    text(g, 'SLOW', w / 2, 262, 290, 800, 75, w * 0.96)
    g.restore()
  })
  cell('plateHero', (w, h) => {
    g.fillStyle = '#15171c'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.roundRect(8, 8, w - 16, h - 16, 18)
    g.fill()
    g.fillStyle = '#15171c'
    const parts = plate.split(' ')
    text(g, parts.slice(0, 2).join(' '), w / 2, h * 0.46, h * 0.44, 750, 88, w * 0.86)
    text(g, parts.slice(2).join(' '), w / 2, h * 0.87, h * 0.44, 750, 88, w * 0.86)
  })
  cell('schoolName', (w, h) => {
    g.fillStyle = '#0b57c4'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#ffffff'
    if (tamil) {
      text(g, 'பள்ளி', w * 0.26, h * 0.7, h * 0.56, 700, 100, w * 0.4, TAMIL)
      text(g, 'SCHOOL', w * 0.68, h * 0.76, h * 0.74, 800, 100, w * 0.56)
    } else text(g, 'SCHOOL', w / 2, h * 0.78, h * 0.8, 800, 100, w * 0.9)
  })
  cell('busStop', (w, h) => {
    g.fillStyle = '#0b57c4'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#ffffff'
    text(g, 'BUS STOP', w / 2, h * 0.77, h * 0.74, 800, 88, w * 0.92)
  })
  SHOP.forEach(([bg, fg, en, ta, accent], i) =>
    cell(`shop${i}` as DecalArt, (w, h) => {
      g.fillStyle = bg
      g.fillRect(0, 0, w, h)
      g.fillStyle = accent
      g.fillRect(0, h - 16, w, 16)
      if (i === 1) {
        g.fillRect(52, h * 0.38, 92, 32)
        g.fillRect(82, h * 0.38 - 30, 32, 92)
      }
      g.fillStyle = fg
      if (ta && tamil) {
        text(g, ta, w * (i === 1 ? 0.36 : 0.28), h * 0.62, h * 0.42, 700, 100, w * 0.4, TAMIL)
        text(g, en, w * 0.73, h * 0.66, h * 0.5, 800, 75, w * 0.44)
      } else text(g, en, w / 2, h * 0.7, h * 0.66, 800, 88, w * 0.88)
    }),
  )
}
