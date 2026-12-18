import { Link } from 'react-router'
import street from '../../assets/stills/street.webp'
import { HeroStage } from '../../components/street/HeroStage'

const LEGEND = [
  ['#0b9d5f', 'Helmet on'],
  ['#e02430', 'Rule broken'],
  ['#ffb700', 'Too fast'],
  ['#1765dc', 'On foot'],
] as const

export function Hero() {
  return (
    <section aria-label="TRAZEAI">
      <HeroStage
        fallback={
          <img
            src={street}
            alt="A drawn street in a Tamil Nadu town. A rider with a helmet waits at a zebra crossing under an LED board."
            className="absolute inset-0 size-full object-cover object-[60%_70%]"
          />
        }
        cameraNote={
          <>
            <p className="text-[17px] leading-tight font-[760] text-asphalt" style={{ fontStretch: '108%' }}>
              This is what the camera sees.
            </p>
            <p className="mt-1.5 text-[15px] leading-snug text-fg-2 max-sm:hidden">
              Every road user gets a box and is followed from frame to frame. A decision needs many frames to agree, not one.
            </p>
            <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[14px] font-[580] text-asphalt">
              {LEGEND.map(([colour, label]) => (
                <li key={label} className="flex items-center gap-1.5">
                  <span aria-hidden className="size-3 rounded-[3px] border-[3px]" style={{ borderColor: colour }} />
                  {label}
                </li>
              ))}
            </ul>
          </>
        }
      >
        <HeroCopy />
      </HeroStage>
    </section>
  )
}

function HeroCopy() {
  return (
    <>
      <h1 className="headline text-[clamp(34px,min(4.9vw,8.6svh),80px)] whitespace-nowrap text-asphalt portrait:text-[clamp(34px,10vw,76px)]">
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
        <a
          href="#steps"
          className="inline-flex h-12 items-center rounded-[var(--radius-control)] border-[2.5px] border-asphalt px-5 text-[16.5px] font-[680] text-asphalt transition-colors hover:bg-asphalt hover:text-white"
        >
          See how it works
        </a>
      </div>
      <p className="mt-4 text-[14.5px] leading-snug text-asphalt max-[1100px]:landscape:hidden">Entry for the CoERS IIT Madras Road Safety Hackathon 2027, Theme 02</p>
    </>
  )
}
