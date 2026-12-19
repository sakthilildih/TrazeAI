import { DataCredits, PriorWorkDisclosure, PriorWorkRecognition } from '../../components/content/ProjectContent'
import { Lead, Section, Title, Wide } from './Section'

export function Credits() {
  return (
    <>
      <Section id="credits">
        <Wide>
          <Title id="credits-h">Where the data comes from.</Title>
          <Lead className="mb-10 text-fg-2">
            Public datasets, credited here with their licences, and close road camera pictures from Tamil Nadu, used with permission. On this site their faces are blurred and their number plates are invented. How often each check was right, good and bad, is on the Accuracy page in the control room.
          </Lead>
          <DataCredits />
        </Wide>
      </Section>
      <Section id="prior-work" tone="pavement">
        <Wide>
          <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div>
              <Title id="prior-work-h" className="max-w-[12ch]">
                Prior work, disclosed.
              </Title>
              <Lead className="max-w-[36ch] text-fg-2">In the builder&rsquo;s own words, from the project&rsquo;s requirements document.</Lead>
              <PriorWorkRecognition className="mt-8 max-w-[380px]" />
            </div>
            <PriorWorkDisclosure className="!text-[clamp(18px,1.55vw,22px)] !leading-[1.55] lg:pt-2" />
          </div>
        </Wide>
      </Section>
    </>
  )
}
