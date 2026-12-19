import { useState } from 'react'
import { Link } from 'react-router'
import { ClipView } from '../../components/video/ClipView'
import { CLIPS, useClip } from '../../lib/clips'
import { useReducedMotion } from '../../lib/hooks'

const CLIP = CLIPS.find((c) => c.key === 'mandalay')!
const nothing = () => {}

/** A real road with the real result on it, next to the first words. */
export function Hero() {
  const clip = useClip(CLIP)
  const [paused, setPaused] = useState(useReducedMotion())
  return (
    <section aria-label="TRAZEAI" className="bg-marigold px-5 pt-[clamp(96px,14svh,150px)] pb-[clamp(40px,7svh,80px)] sm:px-8 lg:px-12">
      <div className="mx-auto grid max-w-[1480px] items-center gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <div>
          <HeroCopy />
        </div>
        <div className="rounded-[14px] border-[3px] border-asphalt bg-white p-3">
          {clip.status === 'ready' ? (
            <ClipView clip={CLIP} file={clip.file} paused={paused} onPaused={setPaused} onEvent={nothing} />
          ) : (
            <div className="aspect-video rounded-[10px] bg-ink-3" />
          )}
          <p className="mt-2 px-1 text-[14.5px] leading-snug text-asphalt">
            <b className="font-[740]">A real road, and what our system finds in it.</b> The red marks are violations. Click one to see it.
          </p>
        </div>
      </div>
    </section>
  )
}

function HeroCopy() {
  return (
    <>
      <h1 className="headline text-[clamp(34px,min(4.4vw,8.6svh),72px)] text-asphalt">
        <span className="block">Ordinary CCTV</span> <span className="block">that looks out</span> <span className="block">for riders.</span>
      </h1>
      <p className="mt-[clamp(14px,2.4svh,24px)] max-w-[33em] text-[clamp(16px,1.25vw,18.5px)] leading-[1.5] text-asphalt">
        TRAZEAI runs on the traffic cameras a city already has. It spots missing helmets, triple riding, speeding and wrong-side riding, and tells the rider straight away on a board
        at the junction.
      </p>
      <div className="mt-[clamp(18px,3svh,30px)] flex flex-wrap items-center gap-3">
        <Link to="/app/live" className="inline-flex h-12 items-center rounded-[var(--radius-control)] bg-asphalt px-6 text-[16.5px] font-[700] text-white transition-colors hover:bg-asphalt-3">
          Open control room
        </Link>
        <Link
          to="/app/test"
          className="inline-flex h-12 items-center rounded-[var(--radius-control)] border-[2.5px] border-asphalt px-5 text-[16.5px] font-[680] text-asphalt transition-colors hover:bg-asphalt hover:text-white"
        >
          Test a picture
        </Link>
      </div>
      <p className="mt-4 text-[14.5px] leading-snug text-asphalt max-[1100px]:landscape:hidden">Entry for the CoERS IIT Madras Road Safety Hackathon 2027, Theme 02</p>
    </>
  )
}
