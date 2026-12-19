/** What the models saw, drawn on the photo, and the plate cut out of it. */
import { useEffect, useRef } from 'react'
import type { Box, PhotoResult, Progress, SeenPlate } from '../../vision/types'
import { SURE, violationsOf } from '../../vision/rules'

export function Boxes({ result }: { result: PhotoResult }) {
  const { width, height } = result
  const line = Math.max(width, height) / 260
  const rect = ([x1, y1, x2, y2]: Box, colour: string, key: string, label?: string) => (
    <g key={key}>
      <rect x={x1} y={y1} width={x2 - x1} height={y2 - y1} rx={line} fill="none" stroke={colour} strokeWidth={line} />
      {label ? (
        <>
          <rect x={x1} y={Math.max(0, y1 - line * 8)} width={label.length * line * 4.1 + line * 4} height={line * 8} rx={line} fill={colour} />
          <text x={x1 + line * 2} y={Math.max(0, y1 - line * 8) + line * 6} fontSize={line * 6.4} fontWeight={700} fill="#fff">
            {label}
          </text>
        </>
      ) : null}
    </g>
  )
  return (
    <svg viewBox={`0 0 ${width} ${height}`} aria-hidden className="absolute inset-0 size-full">
      {result.bikes.flatMap((b, i) => [
        rect(b.box, violationsOf(b).length ? '#d9303a' : '#12a065', `b${i}`),
        ...b.heads.map((h, j) => (h.helmet || h.bare >= SURE.bare ? rect(h.box, h.helmet ? '#12a065' : '#d9303a', `h${i}-${j}`, h.helmet ? 'Helmet' : 'No helmet') : null)),
        b.phone ? rect(b.phone.box, '#d9303a', `p${i}`, 'Phone') : null,
        b.plate ? rect(b.plate.box, '#0b57c4', `n${i}`) : null,
      ])}
      {result.plates.map((p, i) => rect(p.box, '#0b57c4', `o${i}`))}
    </svg>
  )
}

/** The plate cut out of the photo, as the models got it. */
export function PlateCut({ url, plate, width, className = 'h-[46px]' }: { url: string; plate: SeenPlate; width: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const img = new Image()
    img.onload = () => {
      const c = ref.current
      if (!c) return
      const [x1, y1, x2, y2] = plate.box.map((v) => (v * img.naturalWidth) / width)
      c.height = 92
      c.width = Math.round((92 * (x2 - x1)) / (y2 - y1))
      c.getContext('2d')?.drawImage(img, x1, y1, x2 - x1, y2 - y1, 0, 0, c.width, c.height)
    }
    img.src = url
  }, [url, plate, width])
  return <canvas ref={ref} role="img" aria-label="The plate cut out of the photo" className={`${className} rounded-[6px] border border-line`} />
}

// eslint-disable-next-line react-refresh/only-export-components
export const says = (p: Progress | null) =>
  !p ? 'Opening the photo…' : p.step === 'models' ? `Loading our models, once only: ${Math.round((100 * p.loaded) / p.total)}%` : p.step === 'riders' ? 'Looking at the riders…' : 'Reading the number plate…'
