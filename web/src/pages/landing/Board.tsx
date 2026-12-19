import { useState } from 'react'
import { Cite } from '../../components/content/ProjectContent'
import { LedPanel } from '../../components/led/LedMatrix'
import type { LedContent } from '../../components/led/matrix'
import { RoadSign } from '../../components/signs/RoadSign'
import { Choice, Plate } from '../../components/ui/Plate'
import { useImage } from '../../lib/image'
import { Lead, Section, Title, Wide } from './Section'

const boardPhoto = `${import.meta.env.BASE_URL}footage/mandalay/132-no_helmet-board.jpg`

type PlateMode = 'partial' | 'full' | 'hidden'
type PhotoMode = 'blurred' | 'off'

/** Made-up plate that no vehicle can have. */
const PLATE: Record<PlateMode, string | null> = { partial: 'TN 74 •• 0000', full: 'TN 74 XX 0000', hidden: null }

export function Board() {
  const [plate, setPlate] = useState<PlateMode>('partial')
  const [photo, setPhoto] = useState<PhotoMode>('blurred')
  const picture = useImage(boardPhoto)
  const line = PLATE[plate]
  const content: LedContent = {
    lines: ['VIOLATION', 'NO HELMET', ...(line ? [line] : [])],
    tone: 'red',
    kind: 'violation',
    photo: photo === 'blurred' ? picture : null,
  }

  return (
    <Section id="board" tone="blue">
      <Wide>
        <div className="grid items-end gap-x-16 gap-y-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div>
            <Title id="board-h">The rider finds out at the junction.</Title>
          </div>
          <Lead className="!mt-0 text-white/90">
            The last job is the public one. The board beside the camera shows the unsafe act for a few seconds as it happens, and thanks riders who comply. It is instant public
            feedback. Fines are optional, and each one still needs a person to approve it.
          </Lead>
        </div>

        <div className="relative mt-14 lg:pl-32">
          {/* the pole that carries the board, standing on the end of this section */}
          <div
            aria-hidden
            className="absolute top-[-32px] bottom-[calc(-1*clamp(72px,8.6vw,128px))] left-[46px] w-[18px] rounded-t-[4px] bg-[linear-gradient(90deg,#66707c,#b4bcc6_40%,#545c68)] max-lg:hidden"
          >
            <span className="absolute -inset-x-[11px] bottom-0 h-[14px] rounded-t-[4px] bg-[linear-gradient(90deg,#59626e,#a1aab5_40%,#4a525d)]" />
          </div>
          <div className="relative">
            <span aria-hidden className="absolute top-[20%] -left-[66px] h-[13px] w-[66px] bg-[linear-gradient(#b4bcc6,#6b7480)] max-lg:hidden" />
            <span aria-hidden className="absolute top-[72%] -left-[66px] h-[13px] w-[66px] bg-[linear-gradient(#b4bcc6,#6b7480)] max-lg:hidden" />
            <LedPanel content={content} className="relative" />
          </div>

          <div className="relative mt-9 grid gap-x-14 gap-y-10 lg:grid-cols-[auto_minmax(0,1fr)]">
            <RoadSign name="crossing" className="absolute top-0 -left-32 size-[110px] max-lg:hidden" />
            <Plate className="self-start text-fg">
              <p className="text-[17px] font-[760] text-asphalt" style={{ fontStretch: '108%' }}>
                Police decide what it may show.
              </p>
              <div className="mt-3 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2.5 sm:grid-cols-1">
                <Choice<PlateMode>
                  label="Plate"
                  value={plate}
                  options={[
                    { value: 'partial', label: 'Part hidden' },
                    { value: 'full', label: 'Full' },
                    { value: 'hidden', label: 'None' },
                  ]}
                  onChange={setPlate}
                />
                <Choice<PhotoMode>
                  label="Photo"
                  value={photo}
                  options={[
                    { value: 'blurred', label: 'Faces blurred' },
                    { value: 'off', label: 'No photo' },
                  ]}
                  onChange={setPhoto}
                />
              </div>
              <p className="mt-3 text-[14px] text-fg-2">Example message with a made-up plate.</p>
            </Plate>
            <div className="max-w-[62ch] space-y-4 text-[17px] leading-[1.55] text-white/90">
              <p>
                Screens like this already run in Bengaluru
                <Cite n={6} />, Jaipur
                <Cite n={7} /> and Gurugram
                <Cite n={8} />. They show pending challans and expired documents, read by dedicated number-plate cameras.
              </p>
              <p>TRAZEAI shows the unsafe act itself, on ordinary CCTV. The default hides part of the plate and blurs every face, and each display is logged so a false alarm can be taken back.</p>
            </div>
          </div>
        </div>
      </Wide>
    </Section>
  )
}
