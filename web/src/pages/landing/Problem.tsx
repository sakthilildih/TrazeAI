import { useEffect, useRef } from 'react'
import { Cite } from '../../components/content/ProjectContent'
import { useElementSize } from '../../lib/hooks'
import { Section, Title, Wide } from './Section'

/** Two-wheeler riders and pillions killed in 2025, and the share without a helmet (source 2). */
const DEATHS = 88_070
const NO_HELMET = 59_161 / DEATHS

/** A few close shades of each colour, so the field looks like a crowd and not a flat block. */
const RED = ['#f5535a', '#ee3f48', '#e23640', '#f86a70']
const PALE = ['#e9ecf1', '#d9dee6', '#c9d0da', '#f5f7f9']

/** Picks one of the four shades for a dot, without a visible pattern. */
function shadeOf(i: number) {
  let h = Math.imul(i + 1, 0x9e3779b1)
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  return (h ^ (h >>> 13)) & 3
}

/** One dot for each person, filled column by column, so the red part is also 67% of the width. */
function DotField() {
  const [wrap, size] = useElementSize<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const el = canvas.current
    const width = size.width
    if (!el || width < 40) return
    const draw = () => {
      const k = Math.min(3, window.devicePixelRatio || 1)
      const W = Math.round(width * k)
      // about one screen tall, with whole device pixels so the dots stay even
      const tall = width < 640 ? 900 : Math.min(920, width * 0.62)
      const pitch = Math.max(2, Math.round(Math.sqrt((tall * width) / DEATHS) * k))
      const dot = Math.max(1, Math.round(pitch * 0.8))
      const columns = Math.ceil(W / pitch)
      const rows = Math.ceil(DEATHS / columns)
      el.width = W
      el.height = rows * pitch
      el.style.height = `${(rows * pitch) / k}px`
      const g = el.getContext('2d')
      if (!g) return
      const red = Math.round(DEATHS * NO_HELMET)
      // corners cut off once a dot is large enough to look round
      const cut = dot >= 4 ? Math.round(dot * 0.24) : 0
      for (let shade = 0; shade < 4; shade++) {
        for (let i = 0; i < DEATHS; i++) {
          if (i === 0) g.fillStyle = RED[shade]
          if (i === red) g.fillStyle = PALE[shade]
          if (shadeOf(i) !== shade) continue
          const x = Math.floor(i / rows) * pitch
          const y = (i % rows) * pitch
          if (cut) {
            g.fillRect(x + cut, y, dot - cut * 2, dot)
            g.fillRect(x, y + cut, dot, dot - cut * 2)
          } else g.fillRect(x, y, dot, dot)
        }
      }
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return
        io.disconnect()
        draw()
      },
      { rootMargin: '900px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [size.width])

  return (
    <div ref={wrap} className="overflow-hidden">
      <canvas
        ref={canvas}
        role="img"
        aria-label="88,070 dots, one for each two-wheeler user killed in 2025. 59,161 of the dots are red: those people were not wearing a helmet."
        className="block h-[min(62vw,920px)] w-full max-sm:h-[900px]"
      />
    </div>
  )
}

const SHARES = [
  { pct: 46.2, label: 'Two-wheeler riders and pillions', bar: 'bg-white', cite: true },
  {
    pct: 20.6,
    label: 'Pedestrians',
    // a zebra crossing
    bar: 'bg-asphalt-2 bg-[repeating-linear-gradient(90deg,#fff_0_16px,transparent_16px_32px)]',
    cite: true,
  },
  { pct: 33.2, label: 'Everyone else', bar: 'bg-asphalt-3', cite: false },
]
const columns = SHARES.map((s) => `${s.pct}fr`).join(' ')

export function Problem() {
  return (
    <Section id="problem" tone="asphalt">
      <Wide>
        <Title id="problem-h" className="!max-w-none !text-[clamp(36px,6.3vw,104px)]">
          88,070 two-wheeler users died on India&rsquo;s roads in 2025.
        </Title>
        <p className="mt-7 text-[clamp(18px,1.7vw,24px)] leading-[1.4] text-white/90">
          Every dot below is one of them.
          <Cite n={2} />
        </p>
      </Wide>
      <div className="relative mt-12 text-[clamp(15px,1.3vw,19px)] leading-tight font-[700]">
        <Wide>
          <p className="max-w-[46vw] pb-3 text-[#ff8a8f]">59,161 of them, two in three, wore no helmet</p>
        </Wide>
        <p className="absolute bottom-3 left-[68%] text-white" aria-hidden>
          The rest
        </p>
      </div>
      <DotField />

      <Wide className="mt-[clamp(72px,8.6vw,128px)]">
        <h3 className="headline max-w-[24ch] text-[clamp(26px,2.9vw,42px)]">Riders and people on foot are more than <span className="whitespace-nowrap">two-thirds</span> of all road deaths.</h3>
        <figure className="mt-10">
          <div
            role="img"
            aria-label="Share of road deaths in India in 2024: two-wheeler riders and pillions 46.2%, pedestrians 20.6%, everyone else 33.2%."
            className="grid h-16 gap-1 sm:h-24"
            style={{ gridTemplateColumns: columns }}
          >
            {SHARES.map((s) => (
              <div key={s.label} className={s.bar} />
            ))}
          </div>
          <div className="mt-4 grid gap-y-4 max-sm:!grid-cols-1 sm:gap-x-1" style={{ gridTemplateColumns: columns }}>
            {SHARES.map((s) => (
              <p key={s.label} className="flex items-baseline gap-3 pr-3 sm:block">
                <span className="numeral shrink-0 text-[clamp(38px,4.6vw,68px)] max-sm:w-[104px]">{s.pct}%</span>
                <span className="text-[16px] leading-snug text-white/85 sm:mt-2 sm:block">
                  {s.label}
                  {s.cite ? <Cite n={1} /> : null}
                </span>
              </p>
            ))}
          </div>
          <figcaption className="mt-6 text-[14.5px] text-white/70">Share of road deaths in India, 2024. &ldquo;Everyone else&rdquo; is what remains after the two cited shares.</figcaption>
        </figure>
      </Wide>
    </Section>
  )
}
