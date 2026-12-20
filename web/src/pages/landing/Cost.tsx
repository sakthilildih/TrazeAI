import { Link } from 'react-router'
import { Cite } from '../../components/content/ProjectContent'
import { Section, Title, Wide } from './Section'

/** The same sums as in the idea document and the pitch deck. */
const ROWS = [
  ['One road, 9 m wide', '3 cameras', '₹6.6 lakh', '1 set', '₹43,836'],
  ['One junction, 4 roads', '12 cameras', '₹26.4 lakh', '4 sets', '₹1.75 lakh'],
  ['A city with 50 junctions', '600 cameras', '₹13.2 crore', '200 sets', '₹88 lakh'],
] as const

export function Cost() {
  return (
    <Section id="cost" tone="pavement">
      <Wide>
        <Title id="cost-h">One normal camera for the whole road.</Title>
        <div className="mt-12 grid gap-x-16 gap-y-14 md:grid-cols-2">
          <div>
            <p className="numeral pb-[0.2em] text-[clamp(72px,9.6vw,140px)] !leading-[0.8] whitespace-nowrap">₹2.2 lakh</p>
            <p className="mt-[0.35em] text-[clamp(20px,1.8vw,26px)] leading-tight font-[740]">
              for one number plate (ANPR) camera
              <Cite n={5} />
            </p>
            <p className="mt-3 max-w-[44ch] text-[17px] leading-[1.5]">It sees about 3 m of road, so a 9 m road needs three. Chennai&rsquo;s tender was ₹3.74 crore for 170 cameras.</p>
          </div>
          <div>
            <p className="numeral pb-[0.2em] text-[clamp(72px,9.6vw,140px)] !leading-[0.8] whitespace-nowrap">₹43,836</p>
            <p className="mt-[0.35em] text-[clamp(20px,1.8vw,26px)] leading-tight font-[740]">for all TRAZEAI parts of one road</p>
            <p className="mt-3 max-w-[44ch] text-[17px] leading-[1.5]">
              One network camera, a small AI computer, a night light and an LED board. With a camera that is already there: ₹26,587.{' '}
              <Link to="/app/hardware" className="font-[620] underline">
                See the parts
              </Link>
            </p>
          </div>
        </div>
        <div className="mt-14 overflow-x-auto">
          <table className="w-full text-left text-[clamp(16px,1.35vw,20px)]">
            <thead>
              <tr className="border-b-[3px] border-asphalt">
                <th className="py-3 pr-4 font-[700]">Place</th>
                <th className="py-3 pr-4 font-[700]">Today: ANPR cameras</th>
                <th className="py-3 font-[700]">TRAZEAI: my proposal</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([place, n, price, sets, mine]) => (
                <tr key={place} className="border-b border-line-strong">
                  <th scope="row" className="py-3.5 pr-4 font-[560]">{place}</th>
                  <td className="py-3.5 pr-4">
                    <span className="max-sm:block">{n} =</span> <b className="font-[740] whitespace-nowrap">{price}</b>
                  </td>
                  <td className="py-3.5">
                    <span className="max-sm:block">{sets} =</span> <b className="font-[740] whitespace-nowrap">{mine}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-5 max-w-[86ch] text-[15.5px] leading-[1.5] text-fg-2">
          ₹2.2 lakh is a whole project price. Mine is parts only: pole, power, network and fitting are extra. With the camera price alone, about ₹40,000
          <Cite n={9} />, an ANPR junction still needs ₹4.8 lakh. The city is an example.
        </p>
      </Wide>
    </Section>
  )
}
