import { Link } from 'react-router'
import road from '../../content/street.json'
import { Lead, Section, Title, Wide } from './Section'

const BASE = import.meta.env.BASE_URL
const ME = [
  ['me-road', 'Me, filming beside the road'],
  ['me-close', 'The phone that filmed the clips'],
  ['me-wide', 'The same road, seen from further away'],
]
const FIGURES = [
  [road.vehicles, 'vehicles followed'],
  [road.speeds, 'speeds measured'],
  [road.looks, 'close-ups checked by every model'],
  [road.plates, 'number plates read'],
  [road.alerts, 'violations found'],
] as const
const STEPS = [
  ['Follow', 'Every vehicle is found 10 times a second and keeps one number. Its speed comes from the size of known cars on the road.'],
  ['Cut out', 'A bike that comes near is cut out of the phone camera video, up to 12 times.'],
  ['Make clearer', 'Less noise, more light in dark parts, sharper edges. Nothing is invented.'],
  ['Run every model', 'Helmet, people on the bike, phone and number plate. The helmet model must agree on the original and on the clearer picture.'],
  ['Decide', 'At least half of the pictures must say the same. Speed and direction come from the video.'],
]

/** The proof: me on the road, the numbers, the steps, and some of the bikes it found. */
export function RoadTest() {
  return (
    <Section id="road-test">
      <Wide>
        <Title id="road-test-h">One step further: my own road test.</Title>
        <Lead className="text-fg-2">
          Photos from datasets are one thing. So on 20 December 2026 I stood beside roads in Chennai with my phone and filmed {Math.round(road.seconds)} seconds of real traffic. Then I ran the whole
          system on it.
        </Lead>
        <ul className="mt-10 grid gap-4 sm:grid-cols-3">
          {ME.map(([name, text]) => (
            <li key={name}>
              <img src={`${BASE}street/${name}.webp`} alt={text} loading="lazy" className="aspect-[4/5] w-full rounded-[12px] object-cover" />
              <p className="mt-2 text-[15px] font-[620]">{text}</p>
            </li>
          ))}
        </ul>

        <dl className="mt-12 grid grid-cols-2 gap-x-6 gap-y-8 border-y-[3px] border-asphalt py-8 sm:grid-cols-3 lg:grid-cols-5">
          {FIGURES.map(([n, text]) => (
            <div key={text} className="flex flex-col-reverse justify-end">
              <dt className="mt-1 text-[16px] leading-snug">{text}</dt>
              <dd className="headline text-[clamp(38px,4vw,60px)]">{n.toLocaleString('en-IN')}</dd>
            </div>
          ))}
        </dl>

        <h3 className="mt-14 text-[clamp(22px,2vw,28px)] font-[740]">What happens to each bike</h3>
        <ol className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-5">
          {STEPS.map(([name, text], i) => (
            <li key={name} className="border-t-[3px] border-asphalt pt-3">
              <b className="text-[18px] font-[740]">
                {i + 1}. {name}
              </b>
              <p className="mt-1.5 text-[15.5px] leading-[1.45] text-fg-2">{text}</p>
            </li>
          ))}
        </ol>

        <h3 className="mt-14 text-[clamp(22px,2vw,28px)] font-[740]">Some of the bikes it found</h3>
        <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {road.cases.map((c) => (
            <li key={c.picture}>
              <Link to={`/app/live?source=${c.clip}&t=${Math.max(0, c.t - 2).toFixed(1)}`} className="group block overflow-hidden rounded-[12px] border-2 border-line hover:border-asphalt">
                <img src={`${BASE}footage/${c.clip}/${c.picture}`} alt="" loading="lazy" className="aspect-square w-full object-cover" />
                <span className="block p-3">
                  <b className="block text-[17px] font-[740] text-[#c22730]">{c.says}</b>
                  <span className="mt-0.5 block text-[14.5px] leading-snug text-fg-2">{c.detail}</span>
                  <span className="mt-1.5 block text-[14.5px] font-[680] underline-offset-4 group-hover:underline">Play this moment</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>

        <div className="mt-12 rounded-[14px] border-[3px] border-asphalt p-6 sm:p-8">
          <h3 className="text-[clamp(20px,1.7vw,25px)] font-[740]">How good was it?</h3>
          <p className="mt-2 max-w-[78ch] text-[17px] leading-[1.5]">
            I looked at the alerts myself. <b>{road.right} of {road.judged} were right.</b> One grey helmet was taken for a bare head. The speed alert cannot be judged by eye. It missed {road.missed}{' '}
            bare heads and one group of three. {road.too_short} more bikes passed too quickly for three clear pictures, so it stayed silent. It raised no alert for wrong side or for a phone.
          </p>
          <p className="mt-3 max-w-[78ch] text-[17px] leading-[1.5]">
            Speed is an estimate and was not compared with a speed gun. I set some limits while looking at these clips, so this is a first road test, not an independent one.
          </p>
        </div>
      </Wide>
    </Section>
  )
}
