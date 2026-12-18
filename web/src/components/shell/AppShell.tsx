import { useCallback, useEffect, useMemo, useState } from 'react'
import { Outlet, useLocation, useMatches, useNavigate } from 'react-router'
import { Menu } from 'lucide-react'
import { IS_MOCK } from '../../api'
import type { CrashEvent } from '../../api/types'
import { initEventStore, useEventsState } from '../../store/events'
import { isSure } from '../../lib/boardPolicy'
import { cameraName, useCameras } from '../../store/cameras'
import { useNow } from '../../lib/hooks'
import { fmtDateTime, relTime } from '../../lib/format'
import { cx } from '../../lib/cx'
import { RoadSign } from '../signs/RoadSign'
import { ProvenanceBadge } from '../ui/primitives'
import { Toaster } from '../ui/Toaster'
import { MenuDrawer, Sidebar, type Counts } from './Sidebar'

export interface RouteHandle {
  title: string
  subtitle?: string
}

function StreamStatus({ status }: { status: string }) {
  const map: Record<string, { dot: string; label: string; tip: string }> = {
    mock: { dot: 'bg-sim', label: 'Mock stream', tip: 'Events come from the built-in mock generator on a timer.' },
    open: { dot: 'bg-safe-mark', label: 'Connected', tip: 'Live WebSocket connection to the server.' },
    connecting: { dot: 'bg-warning-mark animate-blink', label: 'Connecting', tip: 'Opening the WebSocket connection.' },
    closed: { dot: 'bg-violation-mark', label: 'Disconnected', tip: 'The live connection dropped. Retrying.' },
  }
  const s = map[status] ?? map.closed
  return (
    <span title={s.tip} className="hidden items-center gap-2 text-[14px] text-fg-2 md:inline-flex">
      <span aria-hidden className={cx('size-2.5 rounded-full', s.dot)} />
      {s.label}
    </span>
  )
}

function TopBar({ handle, streamStatus, onMenu }: { handle?: RouteHandle; streamStatus: string; onMenu: () => void }) {
  const now = useNow()
  return (
    <header className="no-print sticky top-0 z-30 flex h-[60px] items-center gap-3 border-b border-line bg-white px-3 sm:px-5 lg:h-[73px] lg:px-7">
      <button type="button" onClick={onMenu} className="inline-flex size-11 shrink-0 items-center justify-center rounded-[8px] text-asphalt hover:bg-ink-3 lg:hidden">
        <Menu aria-hidden className="size-6" />
        <span className="sr-only">Open menu</span>
      </button>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[19px] leading-tight font-[800] tracking-[-0.015em] text-asphalt lg:text-[23px]" style={{ fontStretch: '112%' }}>
          {handle?.title ?? 'Control room'}
        </h1>
        {handle?.subtitle ? <p className="hidden truncate text-[14px] leading-snug text-fg-2 lg:block">{handle.subtitle}</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-5">
        <StreamStatus status={streamStatus} />
        <span className="tabular hidden text-[14px] text-fg-2 xl:inline" aria-label="Current time, India Standard Time">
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

/** The one loud thing in the control room: a crash nobody has acknowledged yet. */
function CrashBanner({ crash }: { crash: CrashEvent }) {
  const now = useNow()
  const cameras = useCameras()
  const navigate = useNavigate()
  return (
    <div role="alert" className="on-dark no-print flex flex-wrap items-center gap-x-4 gap-y-2.5 bg-violation px-4 py-3 text-white sm:px-5 lg:px-7">
      <RoadSign name="crash" className="size-10" />
      <p className="min-w-0 flex-1 text-[16px] leading-snug max-sm:basis-[60%]">
        <span className="font-[760]">Possible crash at {cameraName(crash.camera_id, cameras)}.</span> <span>Alert raised {relTime(crash.details.alerted_at, now)}. Waiting for an operator to acknowledge it.</span>
      </p>
      <button
        type="button"
        onClick={() => navigate(`/app/crash?id=${crash.id}`)}
        className="inline-flex h-11 items-center rounded-[var(--radius-control)] bg-white px-5 text-[15.5px] font-[720] text-violation transition-colors hover:bg-marigold hover:text-asphalt max-sm:w-full max-sm:justify-center"
      >
        Open alert
      </button>
    </div>
  )
}

export function AppShell() {
  const state = useEventsState()
  const matches = useMatches()
  const location = useLocation()
  const [menu, setMenu] = useState(false)
  const closeMenu = useCallback(() => setMenu(false), [])
  const handle = [...matches].reverse().find((m) => (m.handle as RouteHandle | undefined)?.title)?.handle as RouteHandle | undefined

  useEffect(() => {
    initEventStore()
  }, [])

  useEffect(() => {
    document.title = handle?.title ? `${handle.title}: TRAZEAI control room` : 'TRAZEAI control room'
  }, [handle?.title])

  const { counts, newCrash } = useMemo(() => {
    const counts: Counts = { pending: 0, activeCrashes: 0 }
    let newCrash: CrashEvent | null = null
    for (const e of state.events) {
      if (e.review.status === 'pending' && isSure(e)) counts.pending++
      if (e.type === 'crash' && e.details.alert.status === 'new') {
        counts.activeCrashes++
        if (!newCrash || e.ts > newCrash.ts) newCrash = e
      }
    }
    return { counts, newCrash }
  }, [state.events])

  const onCrashPage = location.pathname.startsWith('/app/crash')

  return (
    <div className="flex min-h-screen bg-ink-0">
      <a href="#main" className="sr-only-focusable fixed top-2 left-2 z-[100] rounded-md bg-asphalt px-4 py-2.5 font-semibold text-white">
        Skip to content
      </a>
      <Sidebar counts={counts} />
      <MenuDrawer open={menu} onClose={closeMenu} counts={counts} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar handle={handle} streamStatus={state.streamStatus} onMenu={() => setMenu(true)} />
        {newCrash && !onCrashPage ? <CrashBanner crash={newCrash} /> : null}
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 py-5 outline-none sm:px-5 lg:px-7 lg:py-6">
          <Outlet />
        </main>
      </div>
      <Toaster />
    </div>
  )
}
