import type { LedMessage } from '../../api/types'
import { useEventsState } from '../../store/events'
import { EvidenceFrame } from '../events/EvidenceFrame'

/** Content of the LED board's full-colour photo panel for a violation message. */
export function BoardPhoto({ photo }: { photo: NonNullable<LedMessage['photo']> }) {
  const { events } = useEventsState()
  if (photo.url) return <img src={photo.url} alt="" className="size-full object-cover" />
  const ev = photo.event_id ? events.find((e) => e.id === photo.event_id) : undefined
  if (!ev) return null
  return (
    <EvidenceFrame
      variant="board"
      event={ev}
      revealed={false}
      plateText={null}
      cameraName=""
      blurFaces={photo.faces === 'blurred'}
      blurPlate
    />
  )
}
