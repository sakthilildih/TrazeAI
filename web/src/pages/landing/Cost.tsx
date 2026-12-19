import { Cite } from '../../components/content/ProjectContent'
import { Section, Title, Wide } from './Section'

export function Cost() {
  return (
    <Section id="cost" tone="pavement">
      <Wide>
        <Title id="cost-h">The cameras are already up.</Title>
        <div className="mt-12 grid gap-x-16 gap-y-14 md:grid-cols-2">
          <div>
            <p className="numeral pb-[0.2em] text-[clamp(96px,13vw,188px)] !leading-[0.8]">0</p>
            <p className="mt-[0.35em] text-[clamp(20px,1.8vw,26px)] leading-tight font-[740]">new cameras for TRAZEAI</p>
            <p className="mt-3 max-w-[44ch] text-[17px] leading-[1.5]">
              It adds software to CCTV that is already installed, and runs on a laptop, an Apple Silicon Mac or a small computer at the junction.
            </p>
          </div>
          <div>
            <p className="numeral pb-[0.2em] text-[clamp(96px,13vw,188px)] !leading-[0.8] whitespace-nowrap">₹40,000</p>
            <p className="mt-[0.35em] text-[clamp(20px,1.8vw,26px)] leading-tight font-[740]">
              for one number-plate camera
              <Cite n={5} />
            </p>
            <p className="mt-3 max-w-[44ch] text-[17px] leading-[1.5]">That is before installation and power. Every junction needs its own, and the camera is built to read plates.</p>
          </div>
        </div>
      </Wide>
    </Section>
  )
}
