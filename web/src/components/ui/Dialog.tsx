import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

/**
 * Native <dialog> (modal): focus is trapped by the browser, Esc closes, focus returns to the
 * opener. `open` is controlled by the parent.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  tone = 'default',
  width = 520,
  hideTitle,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  tone?: 'default' | 'warning' | 'violation'
  width?: number
  /** Title stays for screen readers only (content carries its own heading). */
  hideTitle?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descId = useId()

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    else if (!open && d.open) d.close()
  }, [open])

  useEffect(() => {
    const d = ref.current
    if (!d) return
    const handle = () => onClose()
    d.addEventListener('close', handle)
    return () => d.removeEventListener('close', handle)
  }, [onClose])

  const accent = tone === 'warning' ? 'border-t-warning' : tone === 'violation' ? 'border-t-violation' : 'border-t-info'

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      style={{ width }}
      className={`m-auto max-h-[calc(100vh-48px)] max-w-[calc(100vw-48px)] overflow-y-auto overscroll-contain rounded-[12px] border border-line-strong border-t-[3px] ${accent} bg-ink-1 p-0 text-fg shadow-[0_24px_64px_rgb(0_0_0/0.55)] backdrop:backdrop-blur-[2px]`}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      {open ? (
        <div className="flex flex-col">
          <div className={hideTitle ? 'absolute top-3 right-4 z-10' : 'flex items-start justify-between gap-4 px-6 pt-5'}>
            <div className={hideTitle ? 'sr-only' : undefined}>
              <h2 id={titleId} className="font-display text-xl font-semibold">
                {title}
              </h2>
              {description ? (
                <p id={descId} className="mt-1 text-[14.5px] leading-relaxed text-fg-2">
                  {description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mr-2 rounded-md p-1.5 text-fg-2 hover:bg-ink-2 hover:text-fg"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          {children ? <div className={hideTitle ? 'px-6 pt-6' : 'px-6 pt-4'}>{children}</div> : null}
          {footer ? <div className="mt-5 flex justify-end gap-2 border-t border-line px-6 py-4">{footer}</div> : <div className="h-5" />}
        </div>
      ) : null}
    </dialog>
  )
}
