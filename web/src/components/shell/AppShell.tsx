import { useEffect, useMemo } from 'react'
import { Link, NavLink, Outlet, useLocation, useMatches, useNavigate } from 'react-router'
import {
  ArrowLeft,
  ChartLine,
  Cctv,
  FileCheck2,
  Footprints,
  Info,
  ListChecks,
  MonitorPlay,
  Siren,
  Target,
  type LucideIcon,
} from 'lucide-react'
import { IS_MOCK } from '../../api'
import type { CrashEvent } from '../../api/types'
import { initEventStore, useEventsState } from '../../store/events'
import { cameraName, useCameras } from '../../store/cameras'
import { useNow } from '../../lib/hooks'
import { fmtDateTime, relTime } from '../../lib/format'
import { cx } from '../../lib/cx'
import { Button, ProvenanceBadge } from '../ui/primitives'
import { Toaster } from '../ui/Toaster'
import { Logo } from './Logo'

export interface RouteHandle {
  title: string
  subtitle?: string
}

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  badge?: 'pending' | 'crash'
}

const NAV: NavItem[] = [
  { to: '/app/live', label: 'Live', icon: MonitorPlay },
  { to: '/app/violations', label: 'Violations', icon: ListChecks, badge: 'pending' },
  { to: '/app/crash', label: 'Crash alerts', icon: Siren, badge: 'crash' },
  { to: '/app/pedestrian', label: 'Pedestrian safety', icon: Footprints },
  { to: '/app/analytics', label: 'Analytics', icon: ChartLine },
  { to: '/app/documents', label: 'Documents', icon: FileCheck2 },
  { to: '/app/cameras', label: 'Cameras', icon: Cctv },
  { to: '/app/accuracy', label: 'Accuracy', icon: Target },
  { to: '/app/about', label: 'About', icon: Info },
]

function Sidebar({ pending, activeCrashes }: { pending: number; activeCrashes: number }) {
  return (
    <aside className="no-print sticky top-0 flex h-screen w-[236px] shrink-0 flex-col border-r border-line bg-ink-1">
      <div className="flex h-14 items-center border-b border-line px-5">
        <Link to="/" className="rounded-md" aria-label="TRAZEAI project page">
          <Logo />
        </Link>
      </div>
      <nav aria-label="Control room" className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-0.5">
          {NAV.map((item) => {
            const count = item.badge === 'pending' ? pending : item.badge === 'crash' ? activeCrashes : 0
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    cx(
                      'group relative flex h-10 items-center gap-3 rounded-[7px] px-3 text-[14.5px] font-medium transition-colors',
                      isActive ? 'bg-ink-3 text-fg' : 'text-fg-2 hover:bg-ink-2 hover:text-fg',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive ? <span aria-hidden className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r bg-fg" /> : null}
                      <item.icon aria-hidden className="size-[18px] shrink-0" strokeWidth={2} />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {count > 0 ? (
                        <span
                          className={cx(
                            'tabular inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[12px] font-bold',
                            item.badge === 'crash' ? 'animate-pulse-ring bg-violation text-ink-0' : 'bg-ink-0 text-fg ring-1 ring-line-strong',
                          )}
                        >
                          <span className="sr-only">{item.badge === 'crash' ? 'active crash alerts:' : 'pending reviews:'} </span>
                          {count}
                        </span>
                      ) : null}
                    </>
                  )}
                </NavLink>
              </li>
            )
          })}
        </ul>
      </nav>
      <div className="space-y-3 border-t border-line px-5 py-4">
        <p className="text-[12.5px] leading-snug text-fg-3">Designed for district police control rooms. Not affiliated with any police force.</p>
        <Link to="/" className="inline-flex items-center gap-2 text-[13.5px] font-medium text-fg-2 hover:text-fg">
          <ArrowLeft aria-hidden className="size-4" />
          Project page
        </Link>
      </div>
    </aside>
  )
}

function StreamStatus({ status }: { status: string }) {
  const map: Record<string, { dot: string; label: string; tip: string }> = {
    mock: { dot: 'bg-sim', label: 'Mock stream', tip: 'Events come from the built-in mock generator on a timer.' },
    open: { dot: 'bg-safe', label: 'Connected', tip: 'Live WebSocket connection to the server.' },
    connecting: { dot: 'bg-warning animate-blink', label: 'Connecting', tip: 'Opening the WebSocket connection.' },
    closed: { dot: 'bg-violation', label: 'Disconnected', tip: 'The live connection dropped. Retrying.' },
  }
  const s = map[status] ?? map.closed
  return (
    <span title={s.tip} className="inline-flex items-center gap-2 text-[13px] text-fg-2">
      <span aria-hidden className={cx('size-2 rounded-full', s.dot)} />
      {s.label}
    </span>
  )
}

function TopBar({ handle, streamStatus }: { handle?: RouteHandle; streamStatus: string }) {
  const now = useNow()
  return (
    <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-4 border-b border-line bg-ink-0/92 px-6 backdrop-blur-md">
      <div className="flex min-w-0 flex-1 items-baseline gap-3">
        <h1 className="truncate font-display text-[20px] font-[650]">{handle?.title ?? 'Control room'}</h1>
        {handle?.subtitle ? <p className="hidden truncate text-[13.5px] text-fg-2 xl:block">{handle.subtitle}</p> : null}
      </div>
      <div className="flex items-center gap-5">
        <StreamStatus status={streamStatus} />
        <span className="tabular hidden text-[13px] text-fg-2 lg:inline" aria-label="Current time, India Standard Time">
          {fmtDateTime(now)} IST
        </span>
        {IS_MOCK ? (
          <ProvenanceBadge
            kind="demo"
            title="VITE_API_URL is empty, so the dashboard runs on the built-in mock generator. Every number is demo data, not a result."
          />
        ) : null}
      </div>
    </header>
  )
}

function CrashBanner({ crash }: { crash: CrashEvent }) {
  const now = useNow()
  const cameras = useCameras()
  const navigate = useNavigate()
  return (
    <div
      role="alert"
      className="no-print flex items-center gap-4 border-b border-violation/50 bg-[color-mix(in_srgb,var(--color-violation)_13%,var(--color-ink-0))] px-6 py-2.5"
    >
      <span className="animate-pulse-ring flex size-8 items-center justify-center rounded-full bg-violation text-ink-0">
        <Siren aria-hidden className="size-[18px]" strokeWidth={2.4} />
      </span>
      <p className="min-w-0 flex-1 text-[15px]">
        <span className="font-semibold text-fg">Possible crash at {cameraName(crash.camera_id, cameras)}.</span>{' '}
        <span className="text-fg-2">
          Alert raised {relTime(crash.details.alerted_at, now)}. Waiting for an operator to acknowledge.
        </span>
      </p>
      <Button variant="danger" size="sm" onClick={() => navigate(`/app/crash?id=${crash.id}`)}>
        Open alert
      </Button>
    </div>
  )
}

export function AppShell() {
  const state = useEventsState()
  const matches = useMatches()
  const location = useLocation()
  const handle = [...matches].reverse().find((m) => (m.handle as RouteHandle | undefined)?.title)?.handle as RouteHandle | undefined

  useEffect(() => {
    initEventStore()
  }, [])

  useEffect(() => {
    document.title = handle?.title ? `${handle.title}: TRAZEAI control room` : 'TRAZEAI control room'
  }, [handle?.title])

  const { pending, newCrash, activeCrashes } = useMemo(() => {
    let pending = 0
    let newCrash: CrashEvent | null = null
    let activeCrashes = 0
    for (const e of state.events) {
      if (e.review.status === 'pending') pending++
      if (e.type === 'crash' && e.details.alert.status !== 'closed') {
        if (e.details.alert.status === 'new') {
          activeCrashes++
          if (!newCrash || e.ts > newCrash.ts) newCrash = e
        }
      }
    }
    return { pending, newCrash, activeCrashes }
  }, [state.events])

  const onCrashPage = location.pathname.startsWith('/app/crash')

  return (
    <div className="flex min-h-screen bg-ink-0">
      <a href="#main" className="sr-only-focusable fixed top-2 left-2 z-[100] rounded-md bg-fg px-3 py-2 font-semibold text-ink-0">
        Skip to content
      </a>
      <Sidebar pending={pending} activeCrashes={activeCrashes} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar handle={handle} streamStatus={state.streamStatus} />
        {newCrash && !onCrashPage ? <CrashBanner crash={newCrash} /> : null}
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-6 py-5 outline-none">
          <Outlet />
        </main>
      </div>
      <Toaster />
    </div>
  )
}
