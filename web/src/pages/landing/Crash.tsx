import { Link } from 'react-router'
import { Check, Minus } from 'lucide-react'
import crash from '../../assets/stills/crash.webp'
import { Section, Title } from './Section'

const CHAIN = [
  {
    title: 'A likely crash is spotted',
    body: 'Experimental. Our first crash model still misses most crashes, so in this demo the alert is staged. The road pictures in it are real.',
  },
  {
    title: 'An officer decides',
    body: 'The alert opens on every page with the pictures, the place and the time. One click says yes, or calls it a false alarm.',
  },
  {
    title: 'The nearest ambulance is called',
    body: 'It gets the location, the pictures and what happened. The map shows it drive to the crash and on to the nearest trauma centre.',
  },
  {
    title: 'The report writes itself',
    body: 'Time, place, vehicles, who pays the hospital and every step that was taken, ready to print.',
  },
]

const COVERED: [string, boolean, string][] = [
  ['Emergency alert', true, 'Calls to 108 and the police are simulated'],
  ['Ambulance route', true, 'Nearest ambulance and hospital, on real roads'],
  ['Crash report', true, 'Pictures, location and who pays'],
  ['Crash detection', false, 'Not ready. It needs more crash video to learn from'],
  ['Hospital readiness', false, 'A camera cannot measure it'],
]

export function Crash() {
  return (
    <Section id="crash" tone="asphalt" className="!pt-0">
      <div className="grid lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]">
        <div className="relative self-start lg:sticky lg:top-16">
          <div className="relative aspect-[1400/1296] w-full lg:aspect-auto lg:h-[calc(100svh-64px)] lg:max-h-[900px] lg:min-h-[560px]">
            <img
              src={crash}
              alt="Evening view from the camera pole. A scooter lies on the road, four people have stopped to help the rider, and the LED board reads “Accident ahead, slow down”."
              width={1400}
              height={1296}
              loading="lazy"
              decoding="async"
              className="absolute inset-0 size-full object-cover object-[22%_50%]"
            />
          </div>
          <p className="absolute bottom-3 left-5 rounded-[6px] bg-asphalt/85 px-3 py-1.5 text-[13px] text-white sm:left-8 lg:left-12">Drawn scene, not real footage</p>
        </div>
        <div className="px-5 pt-14 sm:px-8 lg:max-w-[660px] lg:pt-[clamp(72px,7vw,112px)] lg:pr-12 lg:pl-14">
          <Title id="crash-h" className="!text-[clamp(30px,3.3vw,48px)]">
            When someone falls, help is one click away.
          </Title>
          <ol className="mt-10 space-y-8">
            {CHAIN.map((c, i) => (
              <li key={c.title} className="grid grid-cols-[2.4rem_1fr]">
                <span className="numeral text-[34px] text-marigold">{i + 1}</span>
                <div>
                  <h3 className="text-[20px] leading-tight font-[720]" style={{ fontStretch: '104%' }}>
                    {c.title}
                  </h3>
                  <p className="mt-1.5 text-[16px] leading-[1.5] text-white/82">{c.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-12">
            <h3 className="text-[18px] font-[720]" style={{ fontStretch: '104%' }}>
              What works today, and what does not yet
            </h3>
            <ul className="mt-3 divide-y divide-white/15 border-y border-white/15">
              {COVERED.map(([item, yes, note]) => (
                <li key={item} className="grid grid-cols-[1.4rem_1fr] items-baseline gap-x-2.5 gap-y-0.5 py-3 text-[15.5px] sm:grid-cols-[1.4rem_13rem_1fr]">
                  {yes ? <Check aria-hidden className="size-[18px] translate-y-[3px] text-[#4fd695]" strokeWidth={3} /> : <Minus aria-hidden className="size-[18px] translate-y-[3px] text-white/60" strokeWidth={3} />}
                  <span className="font-[620]">
                    {item}
                    <span className="sr-only">{yes ? ': works.' : ': not yet.'}</span>
                  </span>
                  <span className="text-white/75 max-sm:col-start-2">{note}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-8 text-[16px] leading-[1.5] text-white/85">
            Real links to 108, 112 and the police need government access, so they are simulated and labelled.{' '}
            <Link to="/app/live" className="font-[680] text-marigold underline decoration-2 underline-offset-4 hover:no-underline">
              Stage a crash in the control room
            </Link>
          </p>
        </div>
      </div>
    </Section>
  )
}
