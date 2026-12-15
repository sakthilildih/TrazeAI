import { Link } from 'react-router'
import { SourceList } from '../../components/content/ProjectContent'
import { Logo } from '../../components/shell/Logo'
import { NOT_AFFILIATED } from '../../content/project'
import { Title, Wide } from './Section'

export function Closing() {
  return (
    <>
      <div aria-hidden className="kerb h-5" />
      <section aria-labelledby="open-h" className="on-dark bg-asphalt text-white">
        <Wide className="pt-[clamp(72px,8.6vw,128px)] pb-[clamp(64px,7vw,104px)]">
          <Title id="open-h">See it running on a simulated camera.</Title>
          <p className="mt-5 max-w-[58ch] text-[clamp(17px,1.4vw,20px)] leading-[1.5] text-white/85">
            The control room has the live view, the review queue, crash alerts, analytics and the calibration tool. It runs on demo data and says so on every page: nothing in it is a
            measured result.
          </p>
          <Link
            to="/app/live"
            className="mt-8 inline-flex h-13 items-center rounded-[var(--radius-control)] bg-marigold px-7 text-[17px] font-[720] text-asphalt transition-colors hover:bg-marigold-2"
          >
            Open control room
          </Link>
        </Wide>
      </section>
      <footer className="on-dark bg-asphalt text-white">
        <Wide className="grid gap-12 border-t border-white/15 py-14 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div>
            <h2 className="text-[18px] font-[720]">Sources</h2>
            <SourceList className="mt-4" />
          </div>
          <div className="space-y-4 text-[15px] leading-[1.55] text-white/80">
            <Logo tone="light" />
            <p>TRAZEAI is a solo entry by Sakthivel R to the CoERS IIT Madras Road Safety Hackathon 2027.</p>
            <p>{NOT_AFFILIATED}</p>
            <p>The street, the traffic and the people on this page are drawn by code. Map data in the control room comes from OpenStreetMap contributors.</p>
          </div>
        </Wide>
      </footer>
    </>
  )
}
