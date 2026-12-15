import { useState, type ReactNode } from 'react'
import { RotateCcw, Save, TriangleAlert } from 'lucide-react'
import type { BoardPolicy, PhotoDisplay, PlateDisplay, ResponseMode } from '../../api/types'
import { IS_MOCK } from '../../api'
import { saveBoardPolicy } from '../../store/board'
import { defaultBoardPolicy, plateForBoard, PHOTO_LABEL, PLATE_LABEL, RESPONSE_LABEL, RESPONSE_ORDER } from '../../lib/boardPolicy'
import { fmtDateTime } from '../../lib/format'
import { cx } from '../../lib/cx'
import { Button, PlateText, ProvenanceBadge, Segmented } from '../ui/primitives'

const EXAMPLE_PLATE = 'TN 74 DM 3597'

function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <div>
        <p className="text-[14px] font-semibold text-fg">{label}</p>
        {hint ? <p className="text-[13px] leading-snug text-fg-2">{hint}</p> : null}
      </div>
      {children}
    </div>
  )
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-3 text-[14px] text-fg">
      <span className="relative inline-flex">
        <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span className="h-6 w-11 rounded-full bg-ink-3 ring-1 ring-line-strong transition-colors peer-checked:bg-safe peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-info" />
        <span className="absolute top-1 left-1 size-4 rounded-full bg-fg transition-transform peer-checked:translate-x-5 peer-checked:bg-ink-0" />
      </span>
      {label}
    </label>
  )
}

function NumberInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
  label,
}: {
  value: number
  onChange: (v: number) => void
  min: number
  max: number
  step?: number
  suffix?: string
  label: string
}) {
  return (
    <label className="inline-flex items-center gap-2 text-[14px] text-fg-2">
      <span className="sr-only">{label}</span>
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const v = Number(e.target.value)
          if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v)))
        }}
        className="tabular h-9 w-20 rounded-[var(--radius-control)] border border-line-strong bg-ink-0 px-2.5 text-[14.5px] text-fg"
      />
      {suffix}
    </label>
  )
}

/**
 * What LED board 01 may show, and what happens after a reviewer approves a violation.
 * Public sample footage always overrides plate and photo settings (masked, faces blurred).
 */
export function BoardPolicyPanel({ policy, footageOverride }: { policy: BoardPolicy; footageOverride: boolean }) {
  // The parent keys this panel by policy.updated_at, so a newly saved policy resets the draft.
  const [draft, setDraft] = useState<BoardPolicy>(policy)
  const set = <K extends keyof BoardPolicy>(k: K, v: BoardPolicy[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const dirty = JSON.stringify({ ...draft, updated_at: '', updated_by: '' }) !== JSON.stringify({ ...policy, updated_at: '', updated_by: '' })
  const platePreview = plateForBoard(EXAMPLE_PLATE, 'TN 74 •• ••••', draft.plate)

  return (
    <section aria-labelledby="policy-h" className="panel p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="policy-h" className="panel-title">
            Board policy
          </h2>
          <p className="mt-0.5 text-[13px] text-fg-2">
            LED board 01. Saved by {policy.updated_by}
            {policy.updated_at.startsWith('1970') ? '' : `, ${fmtDateTime(policy.updated_at)}`}.
          </p>
        </div>
        {IS_MOCK ? <ProvenanceBadge kind="simulated" size="sm" title="Settings work on the demo board. Responses (SMS, e-challan) are simulated: nothing is sent." /> : null}
      </div>

      {footageOverride ? (
        <p className="mt-4 flex items-start gap-2 rounded-md border border-sim/45 bg-sim/8 px-3 py-2 text-[13.5px] text-fg">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-sim" />
          Faces and plates masked: public sample footage. Plate and photo settings are overridden while footage plays.
        </p>
      ) : null}

      <div className="mt-5 space-y-6">
        <Field label="Plate on the board" hint="Shown under the violation, for the few seconds the message is up.">
          <div className="flex flex-wrap items-center gap-3">
            <Segmented<PlateDisplay>
              label="Plate on the board"
              value={draft.plate}
              onChange={(v) => set('plate', v)}
              options={(['full', 'partial', 'hidden'] as PlateDisplay[]).map((v) => ({ value: v, label: PLATE_LABEL[v] }))}
            />
            <span className="text-[13px] text-fg-2">
              Shows {platePreview ? <PlateText className="text-[12px]">{platePreview}</PlateText> : 'no plate'}
            </span>
          </div>
        </Field>

        <Field label="Photo panel" hint="A snapshot of the violation beside the text, as on a full-colour LED screen.">
          <div className="space-y-1.5" role="radiogroup" aria-label="Photo panel">
            {(['off', 'faces_blurred', 'faces_visible'] as PhotoDisplay[]).map((v) => (
              <label
                key={v}
                className={cx(
                  'flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-[14px]',
                  draft.photo === v ? (v === 'faces_visible' ? 'border-warning/60 bg-warning/8' : 'border-info/55 bg-info/8') : 'border-line',
                )}
              >
                <input type="radio" name="photo-mode" checked={draft.photo === v} onChange={() => set('photo', v)} className="accent-[#5da9ff]" />
                <span className="flex-1 text-fg">
                  {PHOTO_LABEL[v]}
                  {v === 'faces_blurred' ? <span className="text-fg-2"> (default)</span> : null}
                </span>
                {v === 'faces_visible' ? (
                  <span className="rounded-full border border-warning/55 px-2 py-px text-[11.5px] font-semibold text-warning">Police policy only</span>
                ) : null}
              </label>
            ))}
          </div>
          {draft.photo === 'faces_visible' ? (
            <p className="flex items-start gap-2 text-[13px] leading-snug text-warning">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              Shows identifiable people in public. Use only where police policy allows it. Never applies to public sample footage.
            </p>
          ) : null}
        </Field>

        <Field label="Show only after confirmation" hint="The board waits for track-level voting and a confidence threshold. Held messages are logged.">
          <Toggle checked={draft.require_confirmation} onChange={(v) => set('require_confirmation', v)} label="Require confirmation" />
          <div className={cx('flex flex-wrap items-center gap-x-6 gap-y-3', !draft.require_confirmation && 'opacity-45')}>
            <span className="inline-flex items-center gap-2 text-[14px] text-fg-2">
              Vote over at least
              <NumberInput label="Frames" value={draft.min_vote_frames} min={3} max={40} onChange={(v) => set('min_vote_frames', v)} suffix="frames" />
            </span>
            <label className="inline-flex items-center gap-3 text-[14px] text-fg-2">
              Confidence at least
              <input
                type="range"
                min={0.5}
                max={0.99}
                step={0.01}
                value={draft.min_confidence}
                onChange={(e) => set('min_confidence', Number(e.target.value))}
                className="w-32 accent-[#5da9ff]"
                aria-valuetext={draft.min_confidence.toFixed(2)}
              />
              <span className="tabular w-10 text-fg">{draft.min_confidence.toFixed(2)}</span>
            </label>
          </div>
        </Field>

        <Field label="Display time" hint="How long each violation stays up, and how many may wait in line.">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <NumberInput label="Seconds per violation" value={draft.display_seconds} min={3} max={30} onChange={(v) => set('display_seconds', v)} suffix="seconds each" />
            <NumberInput label="Queue limit" value={draft.queue_limit} min={0} max={10} onChange={(v) => set('queue_limit', v)} suffix="in the queue at most" />
          </div>
        </Field>

        <Field
          label="Response after approval"
          hint="Graduated. The board warning is instant; anything more waits for a reviewer to approve. Fines are optional."
        >
          <ol className="space-y-1.5" role="radiogroup" aria-label="Response after approval">
            {RESPONSE_ORDER.map((v: ResponseMode, i) => (
              <li key={v}>
                <label
                  className={cx(
                    'flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-[14px]',
                    draft.response_mode === v ? 'border-info/55 bg-info/8' : 'border-line',
                  )}
                >
                  <input type="radio" name="response-mode" checked={draft.response_mode === v} onChange={() => set('response_mode', v)} className="accent-[#5da9ff]" />
                  <span className="numeral w-4 text-[15px] text-fg-3">{i + 1}</span>
                  <span className="flex-1 text-fg">{RESPONSE_LABEL[v]}</span>
                  {IS_MOCK && i > 0 ? <ProvenanceBadge kind="simulated" size="sm" /> : null}
                </label>
              </li>
            ))}
          </ol>
          <Toggle
            checked={draft.escalate_repeat_offenders}
            onChange={(v) => set('escalate_repeat_offenders', v)}
            label="Repeat offenders move up one level"
          />
        </Field>
      </div>

      <div className="mt-6 flex items-center justify-between gap-3 border-t border-line pt-4">
        <Button variant="ghost" size="sm" icon={RotateCcw} onClick={() => setDraft({ ...defaultBoardPolicy(policy.board_id), updated_at: policy.updated_at, updated_by: policy.updated_by })}>
          Defaults
        </Button>
        <div className="flex items-center gap-3">
          {dirty ? <span className="text-[13px] text-warning">Unsaved changes</span> : null}
          <Button variant="primary" size="md" icon={Save} disabled={!dirty} onClick={() => void saveBoardPolicy(draft)}>
            Save policy
          </Button>
        </div>
      </div>
    </section>
  )
}
