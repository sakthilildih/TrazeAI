import { useId, type CSSProperties, type ReactNode } from 'react'
import { cx } from '../../lib/cx'

/** White plate with a painted black border, like the small plates fixed under road signs. */
export function Plate({ children, className, style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <div className={cx('rounded-[13px] bg-white p-[5px] shadow-[0_8px_28px_rgb(20_23_29/0.2)]', className)} style={style}>
      <div className="rounded-[9px] border-[2.5px] border-asphalt px-4 py-3 max-sm:px-3 max-sm:py-2.5">{children}</div>
    </div>
  )
}

/** One row of choices. The chosen one is painted kerb yellow. */
export function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { value: T; label: string; spoken?: string }[]
  onChange: (v: T) => void
}) {
  const id = useId()
  return (
    <div role="radiogroup" aria-labelledby={id} className="contents sm:flex sm:items-center sm:gap-2.5">
      <span id={id} className="text-[15px] font-[620] whitespace-nowrap text-asphalt">
        {label}
      </span>
      <div className="flex gap-1 rounded-[9px] bg-ink-3 p-1">
        {options.map((o) => (
          <label
            key={String(o.value)}
            className={cx(
              'relative flex h-9 min-w-11 flex-auto cursor-pointer items-center justify-center rounded-[6px] px-2.5 text-[15px] font-[680] whitespace-nowrap transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-info',
              o.value === value ? 'bg-marigold text-asphalt' : 'text-fg-2 hover:bg-white/70 hover:text-asphalt',
            )}
          >
            <input type="radio" name={id} className="sr-only" checked={o.value === value} onChange={() => onChange(o.value)} aria-label={o.spoken ?? o.label} />
            <span aria-hidden>{o.label}</span>
          </label>
        ))}
      </div>
    </div>
  )
}
