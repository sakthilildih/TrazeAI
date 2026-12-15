import { useEffect, useRef } from 'react'
import { Link, NavLink } from 'react-router'
import { ArrowLeft, Cctv, ChartLine, FileCheck2, Footprints, Info, ListChecks, MonitorPlay, Siren, Target, X, type LucideIcon } from 'lucide-react'
import { cx } from '../../lib/cx'
import { Logo } from './Logo'

export interface Counts {
  pending: number
  activeCrashes: number
}

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  badge?: 'pending' | 'crash'
}

/** What needs watching now, then what the events add up to, then how the system is set up. */
const NAV: NavItem[][] = [
  [
    { to: '/app/live', label: 'Live', icon: MonitorPlay },
    { to: '/app/violations', label: 'Violations', icon: ListChecks, badge: 'pending' },
    { to: '/app/crash', label: 'Crash alerts', icon: Siren, badge: 'crash' },
  ],
  [
    { to: '/app/pedestrian', label: 'Pedestrian safety', icon: Footprints },
    { to: '/app/analytics', label: 'Analytics', icon: ChartLine },
    { to: '/app/documents', label: 'Documents', icon: FileCheck2 },
  ],
  [
    { to: '/app/cameras', label: 'Cameras', icon: Cctv },
    { to: '/app/accuracy', label: 'Accuracy', icon: Target },
    { to: '/app/about', label: 'About', icon: Info },
  ],
]

function Badge({ kind, count, active }: { kind: 'pending' | 'crash'; count: number; active: boolean }) {
  return (
    <span
      className={cx(
        'tabular inline-flex h-6 min-w-6 items-center justify-center rounded-[6px] px-1.5 text-[13px] font-[720]',
        kind === 'crash' ? 'animate-pulse-ring bg-violation-mark text-white' : active ? 'bg-asphalt text-white' : 'bg-white/14 text-white',
      )}
    >
      <span className="sr-only">{kind === 'crash' ? 'active crash alerts:' : 'pending reviews:'} </span>
      {count}
    </span>
  )
}

function NavList({ counts, onGo }: { counts: Counts; onGo?: () => void }) {
  return (
    <nav aria-label="Control room" className="flex-1 overflow-y-auto px-3 py-4">
      {NAV.map((group, i) => (
        <ul key={i} className={cx('space-y-1', i > 0 && 'mt-4 border-t border-white/12 pt-4')}>
          {group.map((item) => {
            const count = item.badge === 'pending' ? counts.pending : item.badge === 'crash' ? counts.activeCrashes : 0
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  onClick={onGo}
                  className={({ isActive }) =>
                    cx(
                      'flex h-11 items-center gap-3 rounded-[8px] px-3 text-[15.5px] transition-colors',
                      isActive ? 'bg-marigold font-[720] text-asphalt' : 'font-[560] text-white/82 hover:bg-white/9 hover:text-white',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <item.icon aria-hidden className="size-5 shrink-0" strokeWidth={isActive ? 2.3 : 2} />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {item.badge && count > 0 ? <Badge kind={item.badge} count={count} active={isActive} /> : null}
                    </>
                  )}
                </NavLink>
              </li>
            )
          })}
        </ul>
      ))}
    </nav>
  )
}

function Foot() {
  return (
    <div className="space-y-3 border-t border-white/12 px-6 py-5">
      <Link to="/" className="inline-flex items-center gap-2 text-[14.5px] font-[600] text-white/82 hover:text-white">
        <ArrowLeft aria-hidden className="size-4" />
        Project page
      </Link>
      <p className="text-[13px] leading-snug text-white/66">Designed for district police control rooms. Not affiliated with any police force.</p>
    </div>
  )
}

/** The road down the left side: asphalt, with the current page painted kerb yellow. */
export function Sidebar({ counts }: { counts: Counts }) {
  return (
    <aside className="no-print on-dark sticky top-0 hidden h-screen w-[244px] shrink-0 flex-col bg-asphalt text-white lg:flex">
      <div className="flex h-[68px] shrink-0 items-center px-6">
        <Link to="/" className="rounded-md" aria-label="TRAZEAI project page">
          <Logo tone="light" />
        </Link>
      </div>
      <div aria-hidden className="kerb h-[5px] shrink-0 [--block:27px]" />
      <NavList counts={counts} />
      <Foot />
    </aside>
  )
}

/** The same menu as a drawer, for screens too narrow for the sidebar. */
export function MenuDrawer({ open, onClose, counts }: { open: boolean; onClose: () => void; counts: Counts }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    else if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-label="Menu"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
      className="on-dark no-print m-0 h-dvh max-h-none w-[290px] max-w-[86vw] bg-asphalt p-0 text-white lg:hidden"
    >
      {open ? (
        <div className="flex h-full flex-col">
          <div className="flex h-[60px] shrink-0 items-center justify-between pr-3 pl-5">
            <Logo tone="light" />
            <button type="button" onClick={onClose} className="inline-flex size-11 items-center justify-center rounded-[8px] hover:bg-white/9">
              <X aria-hidden className="size-6" />
              <span className="sr-only">Close menu</span>
            </button>
          </div>
          <div aria-hidden className="kerb h-[5px] shrink-0 [--block:29px]" />
          <NavList counts={counts} onGo={onClose} />
          <Foot />
        </div>
      ) : null}
    </dialog>
  )
}
