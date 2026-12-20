import { Link } from 'react-router'
import { Cite } from '../../components/content/ProjectContent'
import { Section, Title, Wide } from './Section'

/** The same sums as in the idea document and the pitch deck. */
const ROWS = [
  ['One road, 9 m wide', '3 cameras', '₹6.6 lakh', '1 set', '₹43,836'],
  ['One junction, 4 roads', '12 cameras', '₹26.4 lakh', '4 sets', '₹1.75 lakh'],
  ['A city with 50 junctions', '600 cameras', '₹13.2 crore', '200 sets', '₹88 lakh'],
] as const

/** Tamil Nadu budgets against the same camera prices. The junction counts are examples. */
const FUND = [
  { n: '₹130 crore', text: 'Road Safety Fund for the whole state, 2026-27', cite: 10 },
  { n: '₹13.2 crore', text: 'ANPR cameras for one city with 50 junctions' },
  { n: '9 of 25', text: 'city corporations is all the fund could cover at that size', cite: 13 },
]
const CITIES = [
  { place: 'Tier 2: Tiruchy', budget: '₹129 crore short, 2025-26', cite: 11, junctions: '50 junctions', price: '₹13.2 crore', mine: '₹88 lakh' },
  { place: 'Tier 3: Dharmapuri', budget: '₹72 crore to spend, 2026-27', cite: 12, junctions: '10 junctions', price: '₹2.64 crore', mine: '₹17.5 lakh' },
]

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
              One 4K camera, a small AI computer, a night light and an LED board. With a camera that is already there: ₹26,587.{' '}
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

        <h3 className="headline mt-[clamp(64px,7vw,104px)] max-w-[26ch] text-[clamp(26px,2.9vw,42px)]">Number plate cameras at every junction are hard for smaller cities to afford.</h3>
        <p className="mt-5 max-w-[58ch] text-[clamp(17px,1.4vw,20px)] leading-[1.5]">I checked the Tamil Nadu budgets.</p>
        <div className="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-3">
          {FUND.map((f) => (
            <div key={f.n} className="border-t-[3px] border-asphalt pt-5">
              <p className="numeral text-[clamp(44px,4.8vw,70px)] whitespace-nowrap">{f.n}</p>
              <p className="mt-3 max-w-[30ch] text-[17px] leading-[1.45]">
                {f.text}
                {f.cite ? <Cite n={f.cite} /> : null}
              </p>
            </div>
          ))}
        </div>
        <div className="mt-12 overflow-x-auto">
          <table className="w-full text-left text-[clamp(15px,1.35vw,20px)]">
            <thead>
              <tr className="border-b-[3px] border-asphalt">
                <th className="py-3 pr-4 font-[700]">City budget</th>
                <th className="py-3 pr-4 font-[700]">ANPR cameras</th>
                <th className="py-3 font-[700]">TRAZEAI, parts</th>
              </tr>
            </thead>
            <tbody>
              {CITIES.map((c) => (
                <tr key={c.place} className="border-b border-line-strong align-top">
                  <th scope="row" className="py-3.5 pr-4 font-[560]">
                    <b className="block font-[740]">{c.place}</b>
                    {c.budget}
                    <Cite n={c.cite} />
                  </th>
                  <td className="py-3.5 pr-4">
                    <span className="max-sm:block">{c.junctions} =</span> <b className="font-[740] whitespace-nowrap">{c.price}</b>
                  </td>
                  <td className="py-3.5">
                    <b className="font-[740] whitespace-nowrap">{c.mine}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-8 max-w-[58ch] text-[clamp(17px,1.4vw,20px)] leading-[1.5]">
          <b className="font-[740]">It fits the state&rsquo;s plan.</b> The new Safe Roads Mission will use AI for speed and traffic enforcement.
          <Cite n={10} />
        </p>
        <p className="mt-5 max-w-[86ch] text-[15.5px] leading-[1.5] text-fg-2">
          The junction counts are examples. These budgets also pay for other work, and police cameras can have other sources of money.
        </p>
      </Wide>
    </Section>
  )
}
