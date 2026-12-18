import type { AccuracyRow } from '../api/types'
import { api } from '../api'
import { RoadSign, type SignName } from '../components/signs/RoadSign'
import { StatusPill } from '../components/ui/primitives'
import { DATA_GAPS } from '../content/project'
import { cx } from '../lib/cx'
import { useAsync } from '../lib/hooks'
import type { Tone } from '../lib/tones'

const SIGN: Record<string, SignName> = {
  helmet_close: 'helmet',
  plate_close: 'documents',
  no_helmet: 'helmet',
  triple_riding: 'triple',
  overspeed: 'speed',
  wrong_side: 'wrong-side',
  phone_use: 'phone',
  crash: 'crash',
}

const STATUS: Record<AccuracyRow['status'], { tone: Tone; label: string }> = {
  tested: { tone: 'safe', label: 'Tested' },
  by_eye: { tone: 'warning', label: 'Checked by eye' },
  not_ready: { tone: 'violation', label: 'Not ready' },
}

/** One measured share: a big number, a bar, and the counts behind it. */
function Share({ label, of: [n, all], strong }: { label: string; of: [number, number]; strong?: boolean }) {
  const pct = Math.round((n / Math.max(1, all)) * 100)
  return (
    <div>
      <p className="flex items-baseline gap-2">
        <span className={cx('numeral text-[40px] leading-none', strong ? 'text-safe' : 'text-fg')}>{pct}%</span>
        {/* out of 100 means that only the share was kept */}
        {all !== 100 ? (
          <span className="tabular text-[13.5px] text-fg-2">
            {n} of {all}
          </span>
        ) : null}
      </p>
      <span aria-hidden className="mt-2 block h-2 overflow-hidden rounded-full bg-ink-3">
        <span className={cx('block h-full rounded-full', strong ? 'bg-safe-mark' : 'bg-asphalt-3')} style={{ width: `${pct}%` }} />
      </span>
      <p className="mt-2 text-[14.5px] leading-snug text-fg">{label}</p>
    </div>
  )
}

function Row({ r }: { r: AccuracyRow }) {
  const s = STATUS[r.status]
  return (
    <li className="grid gap-x-7 gap-y-5 border-b border-line p-5 last:border-0 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
      <div className="flex gap-4">
        <RoadSign name={SIGN[r.id]} className="size-16 shrink-0" />
        <div className="min-w-0">
          <h3 className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[20px] leading-tight font-[720]">
            {r.name}
            <StatusPill tone={s.tone} className="text-[12.5px]">
              {s.label}
            </StatusPill>
          </h3>
          <p className="mt-1.5 text-[14px] leading-snug text-fg-2">{r.tested_on}</p>
        </div>
      </div>
      <div>
        {r.right && r.caught ? (
          <div className={cx('mb-4 grid gap-6', r.board_right ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
            {r.board_right ? <Share label="of the surest alerts are right. Only these may go on the LED board." of={r.board_right} strong /> : null}
            <Share
              label={r.id.endsWith('_close') ? 'of what it marks is right.' : 'of all alerts are right. An officer throws out the rest.'}
              of={r.right}
              strong={r.id.endsWith('_close')}
            />
            <Share label={r.id.endsWith('_close') ? 'of them are found.' : 'of the real cases are caught.'} of={r.caught} strong={r.id.endsWith('_close')} />
          </div>
        ) : null}
        <p className="text-[15.5px] leading-snug text-fg">{r.says}</p>
      </div>
    </li>
  )
}

export default function AccuracyPage() {
  const rows = useAsync('accuracy', () => api.getAccuracy())
  return (
    <div className="space-y-5">
      <section aria-labelledby="acc-h" className="panel overflow-hidden">
        <div className="border-b border-line px-5 py-5 sm:px-6">
          <h2 id="acc-h" className="font-display text-[26px] leading-tight font-[700]">
            How often is it right?
          </h2>
          <p className="mt-1.5 max-w-[68ch] text-[16px] leading-snug text-fg-2">
            These are our own tests, good and bad. The closer the camera, the better it works. A wrong alert costs an officer one click. It never becomes a fine.
          </p>
        </div>
        {rows.data ? (
          <ul>
            {rows.data.map((r) => (
              <Row key={r.id} r={r} />
            ))}
          </ul>
        ) : (
          <p className="px-6 py-8 text-[15px] text-fg-2">Loading…</p>
        )}
      </section>
      <section aria-labelledby="gaps-h" className="panel p-5 sm:p-6">
        <h2 id="gaps-h" className="panel-title">
          What is missing
        </h2>
        <p className="mt-2 max-w-[86ch] text-[15px] leading-relaxed text-fg-2">{DATA_GAPS}</p>
      </section>
    </div>
  )
}
