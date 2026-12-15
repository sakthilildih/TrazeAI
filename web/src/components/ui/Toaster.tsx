import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react'
import { dismissToast, useToasts, type Toast } from '../../store/toasts'
import { cx } from '../../lib/cx'

const ICON = { safe: CircleCheck, violation: CircleAlert, warning: TriangleAlert, info: Info, sim: Info }
const COLOUR: Record<Toast['tone'], string> = {
  safe: 'text-safe',
  violation: 'text-violation',
  warning: 'text-warning',
  info: 'text-info',
  sim: 'text-sim',
}

export function Toaster() {
  const toasts = useToasts()
  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed right-5 bottom-5 z-[1000] flex w-[360px] flex-col gap-2"
    >
      {toasts.map((t) => {
        const Icon = ICON[t.tone]
        return (
          <div
            key={t.id}
            role="status"
            className={cx(
              'animate-rise pointer-events-auto flex items-start gap-3 rounded-[10px] border border-line-strong bg-ink-2 px-4 py-3 shadow-[0_12px_32px_rgb(0_0_0/0.45)]',
              t.tone === 'sim' && 'hatch-sim',
            )}
          >
            <Icon aria-hidden className={cx('mt-0.5 size-[18px] shrink-0', COLOUR[t.tone])} />
            <div className="min-w-0 flex-1">
              <p className="text-[14.5px] font-semibold">{t.title}</p>
              {t.body ? <p className="mt-0.5 text-[13.5px] leading-snug text-fg-2">{t.body}</p> : null}
            </div>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => dismissToast(t.id)}
              className="-mr-1 rounded p-1 text-fg-3 hover:text-fg"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        )
      })}
    </div>
  )
}
