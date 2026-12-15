import type { ReactNode } from 'react'

/** Dark tooltip body for Recharts (`<Tooltip content={...} />`). Text in text colours only. */
export function TooltipBox({ title, rows }: { title: ReactNode; rows: { label: string; value: ReactNode; swatch?: string }[] }) {
  return (
    <div className="min-w-[150px] rounded-md border border-line-strong bg-ink-1/96 px-3 py-2 text-[13px] shadow-[0_10px_28px_rgb(0_0_0/0.45)]">
      <p className="mb-1 font-semibold text-fg">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center justify-between gap-4 text-fg-2">
          <span className="flex items-center gap-1.5">
            {r.swatch ? <span aria-hidden className="size-2.5 rounded-[2px]" style={{ background: r.swatch }} /> : null}
            {r.label}
          </span>
          <span className="tabular font-semibold text-fg">{r.value}</span>
        </p>
      ))}
    </div>
  )
}
