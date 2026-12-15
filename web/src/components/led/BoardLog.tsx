import { useMemo, useState } from 'react'
import { Image as ImageIcon, ImageOff, Undo2 } from 'lucide-react'
import type { BoardDisplay } from '../../api/types'
import { retractDisplay } from '../../store/board'
import { getStoredEvent } from '../../store/events'
import { cameraName, useCameras } from '../../store/cameras'
import { EVENT_LABEL, fmtTime } from '../../lib/format'
import { cx } from '../../lib/cx'
import { Button, StatusPill } from '../ui/primitives'
import { Dialog } from '../ui/Dialog'

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <p className={cx('numeral text-[30px]', tone ?? 'text-fg')}>{value}</p>
      <p className="mt-1 text-[12.5px] text-fg-2">{label}</p>
    </div>
  )
}

/** Every board display, exactly as shown, with retraction (false alarm) and a running count. */
export function BoardLog({ displays, onRetracted }: { displays: BoardDisplay[]; onRetracted: (id: string) => void }) {
  const cameras = useCameras()
  const [confirm, setConfirm] = useState<BoardDisplay | null>(null)
  const counts = useMemo(() => {
    let shown = 0
    let held = 0
    let retracted = 0
    for (const d of displays) {
      if (d.status === 'held') held++
      else {
        shown++
        if (d.status === 'retracted') retracted++
      }
    }
    return { shown, held, retracted }
  }, [displays])
  const rate = counts.shown ? Math.round((100 * counts.retracted) / counts.shown) : 0

  return (
    <section aria-labelledby="boardlog-h" className="panel flex max-h-[820px] min-h-0 flex-col">
      <div className="border-b border-line px-5 pt-4 pb-4">
        <h2 id="boardlog-h" className="panel-title">
          Board display log
        </h2>
        <p className="mt-0.5 text-[13px] text-fg-2">Every message shown for an event, exactly as shown. Positive messages between violations are not listed.</p>
        <div className="mt-4 grid grid-cols-3 gap-4">
          <Stat label="Shown this session" value={String(counts.shown)} />
          <Stat label="Held back by the policy" value={String(counts.held)} />
          <Stat
            label={`False displays (retracted), ${rate}% of shown`}
            value={`${counts.retracted}`}
            tone={counts.retracted ? 'text-warning' : 'text-fg'}
          />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {displays.length === 0 ? (
          <p className="px-5 py-6 text-[14px] text-fg-2">Nothing has been shown yet. Board messages appear here as events are decided.</p>
        ) : (
          <table className="w-full table-fixed border-collapse text-left text-[13.5px]">
            <caption className="sr-only">Board displays, newest first</caption>
            <colgroup>
              <col className="w-[150px]" />
              <col />
              <col className="w-[132px]" />
            </colgroup>
            <thead className="sticky top-0 z-[1] bg-ink-1">
              <tr className="border-b border-line text-[12.5px] text-fg-2">
                <th scope="col" className="py-2 pr-2 pl-5 font-semibold">Time and event</th>
                <th scope="col" className="px-2 py-2 font-semibold">Shown on the board</th>
                <th scope="col" className="py-2 pr-5 pl-2 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {displays.map((d) => {
                const ev = d.event_id ? getStoredEvent(d.event_id) : undefined
                return (
                  <tr key={d.id} className="border-b border-line align-top last:border-0">
                    <td className="py-2.5 pr-2 pl-5">
                      <span className="tabular block text-fg">{fmtTime(d.at)}</span>
                      <span className="block text-fg-2">{ev ? EVENT_LABEL[ev.type] : d.kind === 'speed' ? 'Overspeed' : 'Footage flag'}</span>
                      <span className="block truncate text-[12px] text-fg-3">
                        {cameraName(d.camera_id, cameras)}
                        {d.event_id ? `, ${d.event_id.slice(-6)}` : ''}
                      </span>
                    </td>
                    <td className="px-2 py-2.5">
                      <span
                        className={cx(
                          'inline-block rounded-[5px] bg-asphalt px-2 py-0.5 font-mono text-[12.5px] tracking-[0.03em]',
                          d.tone === 'red' ? 'text-[#ff8a80]' : d.tone === 'amber' ? 'text-[#ffc56b]' : 'text-[#7ff5bd]',
                          d.status === 'retracted' && 'line-through decoration-white',
                        )}
                      >
                        {d.lines.join(' / ')}
                      </span>
                      <span className="mt-1 flex items-center gap-1.5 text-[12px] text-fg-3">
                        {d.photo === 'off' ? <ImageOff aria-hidden className="size-3.5 shrink-0" /> : <ImageIcon aria-hidden className="size-3.5 shrink-0" />}
                        {d.photo === 'off' ? 'No photo' : d.photo === 'faces_visible' ? 'Photo, faces visible' : 'Photo, faces blurred'}
                        {d.override === 'public_sample_footage' ? '. Masked: public sample footage' : ''}
                      </span>
                      {d.held_reason ? <span className="mt-0.5 block text-[12px] text-fg-2">{d.held_reason}</span> : null}
                      {d.retracted ? (
                        <span className="mt-0.5 block text-[12px] text-warning">
                          Retracted {fmtTime(d.retracted.at)} by {d.retracted.by}
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2.5 pr-5 pl-2 text-right">
                      {d.status === 'shown' ? (
                        <StatusPill tone="info" className="!py-0 text-[11.5px]">Shown</StatusPill>
                      ) : d.status === 'held' ? (
                        <StatusPill tone="neutral" className="!py-0 text-[11.5px]">Held</StatusPill>
                      ) : (
                        <StatusPill tone="warning" className="!py-0 text-[11.5px]">False alarm</StatusPill>
                      )}
                      {d.status === 'shown' ? (
                        <div className="mt-1.5">
                          <Button size="sm" variant="ghost" icon={Undo2} onClick={() => setConfirm(d)} aria-label={`Retract display at ${fmtTime(d.at)}`}>
                            Retract
                          </Button>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
      <Dialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        tone="warning"
        title="Retract this display?"
        description="It is marked as a false alarm, taken off the board if it is still showing, and logged on the event with your name and the time."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button
              variant="warning"
              icon={Undo2}
              onClick={() => {
                const d = confirm
                setConfirm(null)
                if (d)
                  void retractDisplay(d.id).then((r) => {
                    if (r) onRetracted(r.id)
                  })
              }}
            >
              Retract and mark false alarm
            </Button>
          </>
        }
      >
        {confirm ? (
          <p className="rounded-md bg-asphalt px-3 py-2 font-mono text-[13px] tracking-[0.04em] text-[#ff8a80]">{confirm.lines.join(' / ')}</p>
        ) : null}
      </Dialog>
    </section>
  )
}
