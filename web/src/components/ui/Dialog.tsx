import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { cx } from '../../lib/cx'

/**
 * Native <dialog> (modal): focus is trapped by the browser, Esc closes, focus returns to the
 * opener. `open` is controlled by the parent. Looks like a painted sign plate; a warning gets the
 * yellow heading of a roadworks sign.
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
  tone?: 'default' | 'warning'
  width?: number
  /** Title stays for screen readers only (content carries its own heading). */
  hideTitle?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descId = useId()
  const warning = tone === 'warning'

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

  const close = (
    <button type="button" onClick={onClose} aria-label="Close" className="-mt-1 -mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-[8px] text-asphalt hover:bg-asphalt/9">
      <X className="size-[22px]" aria-hidden />
    </button>
  )

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      style={{ width }}
      className="m-auto max-h-[calc(100dvh-32px)] max-w-[calc(100vw-24px)] overflow-hidden rounded-[16px] bg-white p-[5px] text-fg shadow-[0_24px_70px_rgb(20_23_29/0.35)]"
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      {open ? (
        <div className="flex max-h-[calc(100dvh-42px)] flex-col overflow-hidden rounded-[12px] border-[2.5px] border-asphalt">
          {hideTitle ? (
            <div className="absolute top-5 right-6 z-20 rounded-[8px] bg-white">
              <h2 id={titleId} className="sr-only">
                {title}
              </h2>
              {close}
            </div>
          ) : (
            <div className={cx('flex items-start justify-between gap-4 px-5 pt-4 pb-4 sm:px-6', warning && 'on-yellow border-b-[2.5px] border-asphalt bg-marigold')}>
              <div>
                <h2 id={titleId} className="text-[21px] leading-tight font-[800] tracking-[-0.015em] text-asphalt" style={{ fontStretch: '110%' }}>
                  {title}
                </h2>
                {description ? (
                  <p id={descId} className={cx('mt-2 text-[15.5px] leading-[1.5]', warning ? 'text-asphalt' : 'text-fg-2')}>
                    {description}
                  </p>
                ) : null}
              </div>
              {close}
            </div>
          )}
          {children ? <div className={cx('min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6', hideTitle ? 'py-5' : warning ? 'py-5' : 'pb-5')}>{children}</div> : null}
          {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-4 sm:px-6">{footer}</div> : null}
        </div>
      ) : null}
    </dialog>
  )
}
