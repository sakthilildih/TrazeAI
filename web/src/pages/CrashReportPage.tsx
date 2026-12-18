import { useEffect, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft, Printer } from 'lucide-react'
import { api } from '../api'
import type { CrashReport, DocStatus } from '../api/types'
import { useAsync } from '../lib/hooks'
import {
  CRASH_SIGNAL_LABEL,
  DISPATCH_LABEL,
  DOC_LABEL,
  DOC_STATUS_LABEL,
  VEHICLE_LABEL,
  fmtDate,
  fmtDateTime,
  fmtTime,
} from '../lib/format'
import { CASHLESS, payerFor } from '../lib/treatment'
import { NOT_AFFILIATED } from '../content/project'
import { CrashMap } from '../components/crash/CrashMap'
import { Logo } from '../components/shell/Logo'
import { Button } from '../components/ui/primitives'

const DOC_COLOUR: Record<DocStatus, string> = {
  valid: 'text-[#0b7a5a]',
  expiring: 'text-[#9a5b00]',
  expired: 'text-[#b3261e]',
  unknown: 'text-[#555]',
}

function H2({ children }: { children: ReactNode }) {
  return <h2 className="mb-2.5 border-b border-[#cfd5d9] pb-1.5 font-display text-[17px] font-bold text-[#111]">{children}</h2>
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-[12px] text-[#555]">{label}</dt>
      <dd className="mt-0.5 text-[14.5px] font-semibold text-[#111]">{children}</dd>
    </div>
  )
}

function Report({ r }: { r: CrashReport }) {
  const e = r.event
  const d = e.details
  const latency = (new Date(d.alerted_at).getTime() - new Date(d.detected_at).getTime()) / 1000
  return (
    <article className="report-paper mx-auto w-full max-w-[860px] overflow-hidden rounded-[10px] bg-white text-[#111] shadow-[0_2px_14px_rgb(20_23_29/0.12)] print:rounded-none print:shadow-none">
      <div aria-hidden className="kerb h-1.5" />
      <div className="px-5 py-8 sm:px-12 sm:py-10">
      <header className="flex items-start justify-between gap-6 border-b-2 border-[#111] pb-4 max-sm:flex-col-reverse max-sm:gap-3">
        <div>
          <p className="text-[12.5px] text-[#555]">TRAZEAI crash report</p>
          <h1 className="mt-1 font-display text-[28px] leading-tight font-[750]">Possible crash at {r.camera.name}</h1>
          <p className="mt-1 text-[13.5px] text-[#333]">
            Report {r.id}. Generated {fmtDateTime(r.generated_at)} by {r.generated_by}.
          </p>
        </div>
        <div className="shrink-0 sm:text-right">
          <div className="inline-block rounded-[8px] bg-[#111] px-3 py-2">
            <Logo tone="light" />
          </div>
        </div>
      </header>

      {r.demo ? (
        <p className="report-stamp mt-4 rounded border-2 border-[#5b3fd1] px-3 py-2 text-[13.5px] font-semibold text-[#3d2a9c]">
          DEMO REPORT. Every record here is simulated: the event, vehicles, documents (simulated Vahan), hospitals and dispatch.
          Not for official use.
        </p>
      ) : null}

      <section className="mt-6">
        <H2>Summary</H2>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4 print:grid-cols-4">
          <Fact label="Camera">{r.camera.name}</Fact>
          <Fact label="Scene">{r.camera.scene}</Fact>
          <Fact label="Location">
            <span className="tabular">
              {d.location.lat.toFixed(5)}, {d.location.lon.toFixed(5)}
            </span>
          </Fact>
          <Fact label="Speed limit">{r.camera.speed_limit_kmh} km/h</Fact>
          <Fact label="Detected">{fmtDateTime(d.detected_at)}</Fact>
          <Fact label="Alert in control room">
            {fmtTime(d.alerted_at)} ({latency.toFixed(1)} s)
          </Fact>
          <Fact label="Crash score">{d.score.toFixed(2)}</Fact>
          <Fact label="Persons down">{d.persons_down}</Fact>
          <Fact label="Acknowledged">
            {d.alert.acknowledged_at ? `${fmtTime(d.alert.acknowledged_at)} by ${d.alert.acknowledged_by}` : 'Not yet'}
          </Fact>
          <Fact label="Event id">
            <span className="font-mono text-[13px]">{e.id}</span>
          </Fact>
        </dl>
      </section>

      {e.evidence.moments ? (
        <section className="mt-7 break-inside-avoid">
          <H2>Pictures</H2>
          <div className="grid grid-cols-3 gap-2">
            {e.evidence.moments.map((m) => (
              <figure key={m.url}>
                <img src={m.url} alt={`${m.label}, people and plates blurred`} className="aspect-video w-full rounded object-cover" />
                <figcaption className="mt-1 text-[12.5px] font-semibold">{m.label}</figcaption>
              </figure>
            ))}
          </div>
          <p className="mt-2 text-[12px] text-[#555]">
            Real CCTV pictures from a public dataset, people and plates blurred. The alert and the place are staged for this demo. {e.evidence.credit}.
          </p>
        </section>
      ) : null}

      {d.ambulance ? (
        <section className="mt-7 break-inside-avoid">
          <H2>Ambulance (simulated)</H2>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4 print:grid-cols-4">
            <Fact label="Called">
              {d.ambulance.name}, {fmtTime(d.ambulance.called_at)}
            </Fact>
            <Fact label="Location sent">
              <span className="tabular">
                {d.location.lat.toFixed(5)}, {d.location.lon.toFixed(5)}
              </span>
            </Fact>
            <Fact label="Road to the crash">
              {d.ambulance.to_crash.distance_km.toFixed(1)} km, {d.ambulance.to_crash.duration_min} min
            </Fact>
            <Fact label={`On to ${d.ambulance.hospital.name}`}>
              {d.ambulance.to_hospital.distance_km.toFixed(1)} km, {d.ambulance.to_hospital.duration_min} min
            </Fact>
          </dl>
        </section>
      ) : null}

      <section className="mt-7 break-inside-avoid">
        <H2>Nearest trauma centres</H2>
        <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_300px] print:grid-cols-[minmax(0,1fr)_300px]">
          <table className="w-full self-start border-collapse text-[13.5px]">
            <thead>
              <tr className="border-b border-[#cfd5d9] text-left text-[12px] text-[#555]">
                <th className="py-1.5 font-semibold">Hospital</th>
                <th className="py-1.5 text-right font-semibold">Distance</th>
                <th className="py-1.5 text-right font-semibold">Drive time</th>
              </tr>
            </thead>
            <tbody>
              {r.hospitals.map((h) => (
                <tr key={h.id} className="border-b border-[#e3e7ea]">
                  <td className="py-1.5">{h.name}</td>
                  <td className="tabular py-1.5 text-right">{h.route.distance_km.toFixed(1)} km</td>
                  <td className="tabular py-1.5 text-right">{h.route.duration_min} min</td>
                </tr>
              ))}
            </tbody>
          </table>
          <CrashMap crash={d.location} hospitals={r.hospitals} light className="h-[220px] ring-[#cfd5d9]" />
        </div>
        <p className="mt-2 text-[12px] text-[#555]">
          {r.hospitals[0]?.route.source === 'osrm'
            ? 'Distances and times follow real roads (OSRM), without traffic.'
            : 'Distances are straight-line times 1.35 and drive times assume 28 km/h: estimates, not road routes.'}{' '}
          Map data &copy; OpenStreetMap contributors.
        </p>
      </section>

      <section className="mt-7 break-inside-avoid">
        <H2>Vehicles involved and documents</H2>
        <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-[13.5px]">
          <thead>
            <tr className="border-b border-[#cfd5d9] text-left text-[12px] text-[#555]">
              <th className="py-1.5 font-semibold">Vehicle</th>
              <th className="py-1.5 font-semibold">Plate (masked)</th>
              {(['insurance', 'registration_fitness', 'puc'] as const).map((k) => (
                <th key={k} className="py-1.5 font-semibold">
                  {DOC_LABEL[k]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {d.vehicles.map((v) => (
              <tr key={v.track_id} className="border-b border-[#e3e7ea] align-top">
                <td className="py-1.5">
                  {VEHICLE_LABEL[v.cls]} <span className="text-[#666]">(track {v.track_id})</span>
                </td>
                <td className="py-1.5 font-mono text-[13px] font-semibold tracking-[0.06em]">{v.plate?.masked ?? 'Not read'}</td>
                {(['insurance', 'registration_fitness', 'puc'] as const).map((k) => {
                  const doc = v.documents?.documents.find((x) => x.kind === k)
                  return (
                    <td key={k} className="py-1.5">
                      {doc ? (
                        <>
                          <span className={`font-semibold ${DOC_COLOUR[doc.status]}`}>{DOC_STATUS_LABEL[doc.status]}</span>
                          {doc.valid_until ? <span className="block text-[12px] text-[#555]">until {fmtDate(doc.valid_until)}</span> : null}
                        </>
                      ) : (
                        <span className="text-[#666]">Not checked</span>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <p className="mt-2 text-[12px] text-[#555]">Document status from a simulated Vahan service with fake records.</p>
      </section>

      <section className="mt-7 break-inside-avoid">
        <H2>Who pays the hospital</H2>
        <p className="text-[13.5px] text-[#333]">
          Each victim gets up to {CASHLESS.limit} of treatment without paying, for {CASHLESS.days} days ({CASHLESS.name}).
        </p>
        <ul className="mt-2 space-y-1 text-[13.5px]">
          {d.vehicles.map((v) => {
            const p = payerFor(v.documents)
            return (
              <li key={v.track_id}>
                <strong>{VEHICLE_LABEL[v.cls]}:</strong> {p.status}. {p.pays}
              </li>
            )
          })}
        </ul>
      </section>

      <section className="mt-7 grid gap-8 break-inside-avoid sm:grid-cols-2 print:grid-cols-2">
        <div>
          <H2>Signals</H2>
          <table className="w-full border-collapse text-[13px]">
            <tbody>
              {d.signals.map((s) => (
                <tr key={s.kind} className="border-b border-[#e3e7ea]">
                  <td className="py-1">{CRASH_SIGNAL_LABEL[s.kind]}</td>
                  <td className="py-1 text-right font-semibold">{s.fired ? 'Fired' : 'Not fired'}</td>
                  <td className="tabular w-12 py-1 text-right text-[#555]">{s.value.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <H2>Messages (simulated)</H2>
          {d.dispatch.length === 0 ? (
            <p className="text-[13.5px] text-[#333]">No message was sent.</p>
          ) : (
            <ul className="space-y-1 text-[13.5px]">
              {d.dispatch.map((x, i) => (
                <li key={i}>
                  {fmtTime(x.at)}: {DISPATCH_LABEL[x.target]}, {x.status}, simulated
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[12px] text-[#555]">No real 108, 112 or police integration exists in this build.</p>
        </div>
      </section>

      <section className="mt-7 break-inside-avoid">
        <H2>Audit trail</H2>
        <table className="w-full border-collapse text-[13px]">
          <tbody>
            {e.audit.map((a) => (
              <tr key={a.id} className="border-b border-[#e3e7ea] align-top">
                <td className="tabular w-24 py-1 text-[#555]">{fmtTime(a.at)}</td>
                <td className="w-48 py-1">{a.actor}</td>
                <td className="py-1">
                  {a.action.replace(/_/g, ' ')}
                  {a.note ? <span className="text-[#555]">: {a.note}</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <footer className="mt-8 border-t border-[#cfd5d9] pt-3 text-[11.5px] leading-relaxed text-[#555]">
        <p>Simulated in this build: {r.simulated_services.join(', ')}.</p>
        <p>{NOT_AFFILIATED}</p>
      </footer>
      </div>
    </article>
  )
}

export default function CrashReportPage() {
  const { id = '' } = useParams()
  const report = useAsync(`report-${id}`, () => api.getCrashReport(id))

  useEffect(() => {
    document.title = 'Crash report: TRAZEAI'
  }, [])

  return (
    <div className="min-h-screen bg-ink-0 px-3 py-6 sm:px-6 print:bg-white print:p-0">
      <div className="no-print mx-auto mb-5 flex max-w-[860px] items-center justify-between gap-4">
        <Link to={id ? `/app/crash?id=${id}` : '/app/crash'} className="link inline-flex items-center gap-1.5 text-[14.5px]">
          <ArrowLeft aria-hidden className="size-4" />
          Back to Crash alerts
        </Link>
        <Button variant="primary" icon={Printer} disabled={!report.data} onClick={() => window.print()}>
          Print or save as PDF
        </Button>
      </div>
      {report.data ? (
        <Report r={report.data} />
      ) : report.error ? (
        <div className="panel mx-auto max-w-[640px] p-6">
          <h1 className="font-display text-[22px] font-semibold">This report could not be made</h1>
          <p className="mt-2 text-[14.5px] text-fg-2">
            {report.error.message}. In the demo, events live in this browser tab only and reset when the page reloads. Go back
            to Crash alerts and generate the report again.
          </p>
        </div>
      ) : (
        <p className="text-center text-[14.5px] text-fg-2">Preparing the report…</p>
      )}
    </div>
  )
}
