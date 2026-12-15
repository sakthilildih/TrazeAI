import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { Logo } from '../components/shell/Logo'

export function RouteLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-ink-0" role="status" aria-label="Loading">
      <Logo size="lg" className="animate-blink" />
    </div>
  )
}

function Frame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-6">
      <div className="max-w-[520px]">
        <Logo />
        <h1 className="mt-6 font-display text-[34px] leading-tight font-[650]">{title}</h1>
        <div className="mt-3 text-[16px] leading-relaxed text-fg-2">{children}</div>
      </div>
    </div>
  )
}

export function NotFoundPage() {
  return (
    <Frame title="This page does not exist">
      <p>Check the address, or go to one of these:</p>
      <p className="mt-4 flex gap-5">
        <Link to="/" className="link">
          Project page
        </Link>
        <Link to="/app/live" className="link">
          Control room
        </Link>
      </p>
    </Frame>
  )
}

export function RouteError() {
  const error = useRouteError()
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />
  const message = error instanceof Error ? error.message : isRouteErrorResponse(error) ? error.statusText : String(error)
  return (
    <Frame title="Something on this page failed to load">
      <p>Reload the page to try again. If it keeps failing, the details below help find the cause.</p>
      <pre className="mt-4 overflow-x-auto rounded-md border border-line bg-ink-1 p-3 font-mono text-[13px] text-fg-2">{message}</pre>
      <p className="mt-4">
        <Link to="/" className="link">
          Back to the project page
        </Link>
      </p>
    </Frame>
  )
}
