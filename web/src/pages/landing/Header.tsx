import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Menu, X } from 'lucide-react'
import { Logo } from '../../components/shell/Logo'
import { cx } from '../../lib/cx'

const NAV = [
  ['road-test', 'Road test'],
  ['problem', 'Problem'],
  ['checks', 'What it does'],
  ['board', 'The board'],
  ['steps', 'How it works'],
  ['crash', 'Crash response'],
  ['privacy', 'Privacy'],
  ['cost', 'Cost'],
] as const

export function Header() {
  const [solid, setSolid] = useState(false)
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <header className={cx('fixed inset-x-0 top-0 z-40 transition-[background-color,box-shadow] duration-200', solid || open ? 'bg-white shadow-[0_1px_0_var(--color-line)]' : '')}>
      <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-6 px-5 sm:px-8 lg:px-12">
        <a href="#main" className="rounded-md" aria-label="TRAZEAI, top of page">
          <Logo />
        </a>
        <nav aria-label="Sections" className="hidden flex-1 justify-center xl:flex">
          <ul className="flex items-center">
            {NAV.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="rounded-md px-3 py-2 text-[15px] font-[580] text-asphalt decoration-2 underline-offset-[6px] hover:underline">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <Link
          to="/app/live"
          className="ml-auto inline-flex h-10 items-center rounded-[var(--radius-control)] bg-asphalt px-4 text-[15px] font-[680] text-white transition-colors hover:bg-asphalt-3 max-[420px]:hidden xl:ml-0"
        >
          Open control room
        </Link>
        <button
          ref={button}
          type="button"
          aria-expanded={open}
          aria-controls="site-menu"
          onClick={() => setOpen((o) => !o)}
          className="inline-flex size-10 items-center justify-center rounded-[var(--radius-control)] text-asphalt hover:bg-asphalt/10 max-[420px]:ml-auto xl:hidden"
        >
          {open ? <X aria-hidden className="size-6" /> : <Menu aria-hidden className="size-6" />}
          <span className="sr-only">{open ? 'Close menu' : 'Open menu'}</span>
        </button>
      </div>
      {open ? (
        <nav id="site-menu" aria-label="Sections" className="border-t border-line bg-white px-5 py-3 sm:px-8 xl:hidden">
          <ul>
            {NAV.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} onClick={() => setOpen(false)} className="flex min-h-11 items-center text-[17px] font-[600] text-asphalt">
                  {label}
                </a>
              </li>
            ))}
            <li className="pt-2 pb-1 min-[421px]:hidden">
              <Link to="/app/live" className="flex h-12 items-center justify-center rounded-[var(--radius-control)] bg-asphalt text-[16px] font-[680] text-white">
                Open control room
              </Link>
            </li>
          </ul>
        </nav>
      ) : null}
    </header>
  )
}
