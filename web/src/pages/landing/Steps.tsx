import type { ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import stepBoard from '../../assets/stills/step-board.webp'
import stepCamera from '../../assets/stills/step-camera.webp'
import stepCheck from '../../assets/stills/step-check.webp'
import stepReview from '../../assets/stills/step-review.webp'
import stepTrack from '../../assets/stills/step-track.webp'
import { Lead, Section, Title, Wide } from './Section'

const STEPS: { title: string; body: string; src: string; alt: string; over?: ReactNode }[] = [
  {
    title: 'A camera that is already there',
    body: 'An existing CCTV stream or a video file. No new hardware on the pole.',
    src: stepCamera,
    alt: 'CCTV view of a street with a scooter, an auto, a car and a bus.',
  },
  {
    title: 'Everyone is found and followed',
    body: 'Each vehicle and person gets a box and a number. Calibrating the road turns pixels into metres, which gives speed and distance.',
    src: stepTrack,
    alt: 'The same view with a box, a number and a speed on each vehicle.',
  },
  {
    title: 'The checks look at each one',
    body: 'Here the rider has a helmet and the pillion does not. A decision needs agreement across many frames.',
    src: stepCheck,
    alt: 'Closer on the scooter: a green box on the rider’s helmet, a red box on the pillion’s head and the label “No helmet: pillion”.',
  },
  {
    title: 'A person decides',
    body: 'A reviewer sees blurred evidence, reveals it only with a reason, and approves or rejects. Nothing becomes a fine without this step.',
    src: stepReview,
    alt: 'The evidence picture with both heads blurred.',
    over: (
      <div aria-hidden className="absolute inset-x-[7%] bottom-[6%] flex gap-[5%] text-[clamp(13px,1vw,15px)] font-[700] max-sm:flex-col max-sm:gap-1.5 [&>span]:flex [&>span]:h-10 [&>span]:items-center [&>span]:justify-center [&>span]:gap-1.5 [&>span]:rounded-[8px] max-sm:[&>span]:h-8 sm:[&>span]:flex-1">
        <span className="bg-safe text-white">
          <Check className="size-[18px]" strokeWidth={2.8} />
          Approve
        </span>
        <span className="bg-white text-asphalt">
          <X className="size-[18px]" strokeWidth={2.8} />
          Reject
        </span>
      </div>
    ),
  },
  {
    title: 'The street hears about it',
    body: 'The LED board gives feedback within seconds, under the police policy for that board. A crash alert goes to the control room instead.',
    src: stepBoard,
    alt: 'Street view of the scooter under the LED board, which reads “Violation, no helmet” with a partly hidden plate.',
  },
]

const UNDER = [
  ['Detection', 'YOLO11 with UVH-26 weights, trained on Indian traffic'],
  ['Tracking', 'Each road user keeps one number from picture to picture'],
  ['Calibration', 'Four points on the road turn pixels into metres'],
  ['Number plate', 'Found by a model trained on Indian plates. In these videos it is too small to read'],
] as const

export function Steps() {
  return (
    <Section id="steps">
      <Wide>
        <Title id="steps-h">From a camera to a decision a person signs off.</Title>
        <Lead className="text-fg-2">One second on one street, as the system works through it.</Lead>
        <ol className="mt-14 grid gap-x-5 gap-y-12 sm:grid-cols-2 lg:grid-cols-5">
          {STEPS.map((s, i) => (
            <li key={s.title} className="max-sm:grid max-sm:grid-cols-[42%_1fr] max-sm:gap-x-4">
              <div className="relative overflow-hidden rounded-[10px] bg-asphalt">
                <img src={s.src} alt={s.alt} width={720} height={900} loading="lazy" decoding="async" className="block aspect-[4/5] w-full object-cover" />
                {s.over}
              </div>
              <div className="sm:mt-5">
                <h3 className="text-[clamp(17px,1.45vw,20px)] leading-[1.2] font-[740] text-balance text-asphalt" style={{ fontStretch: '104%' }}>
                  <span className="numeral mr-2 text-[1.5em] text-asphalt">{i + 1}</span>
                  {s.title}
                </h3>
                <p className="mt-2 text-[15.5px] leading-[1.5] text-fg-2">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-16 border-t-[3px] border-asphalt pt-6">
          <h3 className="text-[18px] font-[740] text-asphalt" style={{ fontStretch: '104%' }}>
            What runs underneath
          </h3>
          <dl className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
            {UNDER.map(([term, text]) => (
              <div key={term}>
                <dt className="text-[16px] font-[680] text-asphalt">{term}</dt>
                <dd className="mt-0.5 text-[15.5px] leading-[1.45] text-fg-2">{text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Wide>
    </Section>
  )
}
