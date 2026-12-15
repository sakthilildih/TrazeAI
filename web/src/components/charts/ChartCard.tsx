import { useId, useState, type ReactNode } from 'react'
import { Table2, ChartColumn } from 'lucide-react'
import { cx } from '../../lib/cx'
import { Button } from '../ui/primitives'

/**
 * A chart panel: title, short description, optional provenance badge and a chart/table toggle.
 * Every chart ships with a table view so no number depends on reading a colour or a bar length.
 */
export function ChartCard({
  title,
  description,
  badge,
  chart,
  table,
  legend,
  className,
  actions,
}: {
  title: string
  description?: ReactNode
  badge?: ReactNode
  chart: ReactNode
  table: ReactNode
  legend?: ReactNode
  className?: string
  actions?: ReactNode
}) {
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const id = useId()
  return (
    <section aria-labelledby={id} className={cx('panel flex flex-col p-5', className)}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id={id} className="panel-title">
            {title}
          </h2>
          {description ? <p className="mt-0.5 text-[13.5px] leading-snug text-fg-2">{description}</p> : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {actions}
          {badge}
          <Button
            size="sm"
            variant="ghost"
            icon={view === 'chart' ? Table2 : ChartColumn}
            onClick={() => setView((v) => (v === 'chart' ? 'table' : 'chart'))}
            aria-pressed={view === 'table'}
          >
            {view === 'chart' ? 'Table' : 'Chart'}
          </Button>
        </div>
      </div>
      {legend && view === 'chart' ? <div className="mt-3">{legend}</div> : null}
      <div className="mt-4 min-h-0 flex-1">{view === 'chart' ? chart : <div className="max-h-[340px] overflow-y-auto">{table}</div>}</div>
    </section>
  )
}

/** Plain data table used as the accessible view of a chart. */
export function DataTable({
  caption,
  columns,
  rows,
}: {
  caption: string
  columns: { label: string; align?: 'left' | 'right' }[]
  rows: (string | number)[][]
}) {
  return (
    <table className="w-full border-collapse text-[13.5px]">
      <caption className="sr-only">{caption}</caption>
      <thead className="sticky top-0 bg-ink-1">
        <tr className="border-b border-line text-fg-2">
          {columns.map((c) => (
            <th key={c.label} scope="col" className={cx('px-2 py-2 font-semibold', c.align === 'right' ? 'text-right' : 'text-left')}>
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-b border-line last:border-0">
            {r.map((v, j) => (
              <td key={j} className={cx('px-2 py-1.5', columns[j]?.align === 'right' ? 'tabular text-right text-fg' : 'text-fg-2')}>
                {v}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Legend entry: a swatch plus a label in text colour (identity never by colour alone). */
export function LegendItem({ colour, label, kind = 'box' }: { colour: string; label: string; kind?: 'box' | 'line' | 'dash' }) {
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-fg-2">
      {kind === 'box' ? (
        <span aria-hidden className="size-3 rounded-[3px]" style={{ background: colour }} />
      ) : (
        <svg aria-hidden width="18" height="8" viewBox="0 0 18 8">
          <path d="M1 4h16" stroke={colour} strokeWidth="2" strokeDasharray={kind === 'dash' ? '4 3' : undefined} />
        </svg>
      )}
      {label}
    </span>
  )
}
