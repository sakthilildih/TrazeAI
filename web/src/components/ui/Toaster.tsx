import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react'
import { dismissToast, useToasts, type Toast } from '../../store/toasts'
import { cx } from '../../lib/cx'

const ICON = { safe: CircleCheck, violation: CircleAlert, warning: TriangleAlert, info: Info, sim: Info }
const COLOUR: Record<Toast['tone'], string> = {
  safe: 'text-[#4ade9b]',
  violation: 'text-[#ff8f8a]',
  warning: 'text-marigold',
  info: 'text-[#8fbcff]',
  sim: 'text-[#cdb6ff]',
}

export function Toaster() {
  const toasts = useToasts()
  return (
    <div aria-live="polite" aria-atomic="false" className="on-dark pointer-events-none fixed right-4 bottom-4 left-4 z-[1000] flex flex-col gap-2 sm:left-auto sm:w-[380px]">
      {toasts.map((t) => {
        const Icon = ICON[t.tone]
        return (
          <div key={t.id} role="status" className="animate-rise pointer-events-auto flex items-start gap-3 rounded-[10px] bg-asphalt px-4 py-3.5 text-white shadow-[0_12px_32px_rgb(20_23_29/0.35)]">
            <Icon aria-hidden className={cx('mt-px size-5 shrink-0', COLOUR[t.tone])} strokeWidth={2.3} />
            <div className="min-w-0 flex-1">
              <p className="text-[15.5px] leading-snug font-[680]">{t.title}</p>
              {t.body ? <p className="mt-0.5 text-[14.5px] leading-snug text-white/82">{t.body}</p> : null}
            </div>
            <button type="button" aria-label="Dismiss" onClick={() => dismissToast(t.id)} className="-my-1 -mr-2 rounded-[6px] p-1.5 text-white/75 hover:bg-white/12 hover:text-white">
              <X className="size-[18px]" aria-hidden />
            </button>
          </div>
        )
      })}
    </div>
  )
}
