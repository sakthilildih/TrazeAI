import { Link } from 'react-router'
import { useReducedMotion } from '../../lib/hooks'
import road from '../../content/street.json'

const BASE = import.meta.env.BASE_URL

/** My own test on real roads: me filming, and what the engine found in those clips. */
export function Hero() {
  const still = useReducedMotion()
  return (
    <section aria-label="TRAZEAI" className="bg-white px-5 pt-[clamp(92px,12svh,136px)] pb-[clamp(40px,7svh,80px)] sm:px-8 lg:px-12">
      <div className="mx-auto grid max-w-[1480px] items-center gap-x-12 gap-y-9 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <HeroCopy />
        <div className="rounded-[14px] border-[3px] border-asphalt bg-white p-3">
          <video
            className="aspect-video w-full rounded-[8px] bg-ink-3"
            src={`${BASE}street/reel.mp4`}
            poster={`${BASE}street/reel.webp`}
            autoPlay={!still}
            muted
            loop
            playsInline
            controls
            aria-label="My road test: every vehicle followed with its speed, then bikes cut out, made clearer and checked by every model"
          />
          <p className="mt-2 px-1 text-[14.5px] leading-snug text-asphalt">
            <b className="font-[740]">My own clips, and the real result on them.</b> I filmed on Chennai&rsquo;s roads on 20 December 2026. The engine checked the clips afterwards.
          </p>
        </div>
      </div>
    </section>
  )
}

function HeroCopy() {
  return (
    <div>
      <h1 className="headline text-[clamp(34px,min(4.4vw,8.6svh),72px)] text-asphalt">
        <span className="block">I stood on</span> <span className="block">real roads</span> <span className="block">to test it.</span>
      </h1>
      <p className="mt-[clamp(14px,2.4svh,24px)] max-w-[33em] text-[clamp(16px,1.25vw,18.5px)] leading-[1.5] text-asphalt">
        TRAZEAI turns an ordinary traffic camera into a helper for riders. It spots missing helmets, three on a bike, speeding and wrong-side riding, and tells the rider on a board at
        the junction. I filmed {road.clips} clips in Chennai. It followed {road.vehicles} vehicles and raised {road.alerts} alerts. I checked {road.judged} of them by eye: {road.right} were right.
      </p>
      <div className="mt-[clamp(18px,3svh,30px)] flex flex-wrap items-center gap-3">
        <Link to="/app/live" className="inline-flex h-12 items-center rounded-[var(--radius-control)] bg-asphalt px-6 text-[16.5px] font-[700] text-white transition-colors hover:bg-asphalt-3">
          Watch my road clips
        </Link>
        <a
          href="#road-test"
          className="inline-flex h-12 items-center rounded-[var(--radius-control)] border-[2.5px] border-asphalt px-5 text-[16.5px] font-[680] text-asphalt transition-colors hover:bg-asphalt hover:text-white"
        >
          See what it found
        </a>
      </div>
      <p className="mt-4 text-[14.5px] leading-snug text-asphalt max-[1100px]:landscape:hidden">Entry for the CoERS IIT Madras Road Safety Hackathon 2027, Theme 02</p>
    </div>
  )
}
