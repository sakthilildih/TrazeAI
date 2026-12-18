import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Ambulance, Check, CircleCheck, Circle, FileText, Hospital, Send, Siren, TriangleAlert } from 'lucide-react'
import { api, demo, IS_MOCK } from '../api'
import type { CrashEvent, DispatchTarget, NearestHospital } from '../api/types'
import { acknowledgeCrash, dispatchCrash, useEventsState } from '../store/events'
import { isInstalled } from '../lib/clips'
import { cameraName, useCameras } from '../store/cameras'
import { useAsync, useNow } from '../lib/hooks'
import { CRASH_SIGNAL_LABEL, DISPATCH_LABEL, VEHICLE_LABEL, fmtDateTime, fmtTime, relTime } from '../lib/format'
import { eventStatus } from '../lib/eventText'
import { cx } from '../lib/cx'
import { CrashMap } from '../components/crash/CrashMap'
import { DocumentStatusList } from '../components/events/DocumentStatusList'
import { AuditTrail } from '../components/events/EventDetail'
import { Button, PlateText, ProvenanceBadge, StatusPill } from '../components/ui/primitives'

const TARGETS: DispatchTarget[] = ['108', '112', 'police']

function secondsBetween(a: string, b: string) {
  return (new Date(b).getTime() - new Date(a).getTime()) / 1000
}

function Timeline({ crash }: { crash: CrashEvent }) {
  const d = crash.details
  const firstDispatch = d.dispatch[0]
  const steps: { label: string; at?: string; note?: string; done: boolean }[] = [
    { label: 'Crash detected', at: d.detected_at, done: true },
    {
      label: 'Alert in the control room',
      at: d.alerted_at,
      note: `${secondsBetween(d.detected_at, d.alerted_at).toFixed(1)} s after detection`,
      done: true,
    },
    { label: 'Acknowledged', at: d.alert.acknowledged_at, note: d.alert.acknowledged_by, done: !!d.alert.acknowledged_at },
    {
      label: 'Dispatch (simulated)',
      at: firstDispatch?.at,
      note: firstDispatch ? d.dispatch.map((x) => DISPATCH_LABEL[x.target]).join(', ') : undefined,
      done: !!firstDispatch,
    },
    { label: 'Report generated', at: d.alert.report_generated_at, done: !!d.alert.report_generated_at },
  ]
  return (
    <ol className="grid grid-cols-5 gap-2" aria-label="Alert timeline">
      {steps.map((s, i) => (
        <li key={s.label} className="relative">
          <div className="flex items-center">
            <span
              className={cx(
                'flex size-6 shrink-0 items-center justify-center rounded-full border-2',
                s.done ? 'border-safe bg-safe text-ink-0' : 'border-line-strong text-fg-3',
              )}
            >
              {s.done ? <Check aria-hidden className="size-3.5" strokeWidth={3} /> : <Circle aria-hidden className="size-2" />}
            </span>
            {i < steps.length - 1 ? <span aria-hidden className={cx('mx-1.5 h-0.5 flex-1 rounded', steps[i + 1].done ? 'bg-safe' : 'bg-line-strong')} /> : null}
          </div>
          <p className={cx('mt-2 text-[13.5px] font-semibold', s.done ? 'text-fg' : 'text-fg-3')}>
            {s.label}
            <span className="sr-only">{s.done ? ', done' : ', not yet'}</span>
          </p>
          {s.at ? <p className="tabular text-[12.5px] text-fg-2">{fmtTime(s.at)}</p> : null}
          {s.note ? <p className="text-[12px] leading-snug text-fg-3">{s.note}</p> : null}
        </li>
      ))}
    </ol>
  )
}

function HospitalList({
  hospitals,
  selectedId,
  onSelect,
}: {
  hospitals: NearestHospital[]
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  const sel = selectedId ?? hospitals[0]?.id
  return (
    <ul className="space-y-1.5">
      {hospitals.map((h, i) => (
        <li key={h.id}>
          <button
            type="button"
            onClick={() => onSelect(h.id)}
            aria-pressed={h.id === sel}
            className={cx(
              'flex w-full items-center gap-3 rounded-md border px-3 py-2.5 text-left transition-colors',
              h.id === sel ? 'border-info/60 bg-info/10' : 'border-line hover:bg-ink-2',
            )}
          >
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full border-2 border-[#0b5fd6] bg-white font-display text-[14px] font-extrabold text-[#0b5fd6]">
              H
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14.5px] font-semibold text-fg">
                {h.name}
                {i === 0 ? <span className="ml-2 text-[12px] font-semibold text-safe">Nearest</span> : null}
              </span>
              <span className="text-[12.5px] text-fg-2">{h.trauma_centre ? 'Trauma centre' : 'Hospital'}</span>
            </span>
            <span className="text-right">
              <span className="numeral block text-[22px] leading-none text-fg">
                {h.route.duration_min}
                <span className="ml-0.5 font-sans text-[12.5px] font-semibold text-fg-2">min</span>
              </span>
              <span className="tabular text-[12.5px] text-fg-2">{h.route.distance_km.toFixed(1)} km</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function ActiveCrash({ crash }: { crash: CrashEvent }) {
  const cameras = useCameras()
  const now = useNow()
  const [targets, setTargets] = useState<DispatchTarget[]>(['108', '112'])
  const [hospitalId, setHospitalId] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const hosp = useAsync(`hosp-${crash.id}`, () => api.nearestHospitals(crash.details.location, 3))
  const d = crash.details
  const status = eventStatus(crash)
  const camName = cameraName(crash.camera_id, cameras)
  const acknowledged = d.alert.status !== 'new'
  const dispatched = d.dispatch.length > 0
  const latency = secondsBetween(d.detected_at, d.alerted_at)
  const routeSource = hosp.data?.[0]?.route.source

  return (
    <div className="space-y-5">
      <section
        aria-labelledby="crash-h"
        className={cx('panel overflow-hidden border-t-[3px]', d.alert.status === 'new' ? 'border-t-violation' : 'border-t-warning')}
      >
        <div className="grid gap-0 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-5 p-6">
            <div className="flex items-start gap-4">
              <span
                className={cx(
                  'flex size-12 shrink-0 items-center justify-center rounded-full',
                  d.alert.status === 'new' ? 'animate-pulse-ring bg-violation text-ink-0' : 'bg-warning/15 text-warning',
                )}
              >
                <Siren aria-hidden className="size-6" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="crash-h" className="font-display text-[30px] leading-tight font-[680] text-fg">
                  Possible crash at {camName}
                </h2>
                <p className="mt-1 text-[14.5px] text-fg-2">
                  Detected {relTime(d.detected_at, now)}, {fmtDateTime(d.detected_at)}. {d.persons_down} person
                  {d.persons_down === 1 ? '' : 's'} down.
                </p>
              </div>
              <StatusPill tone={status.tone}>{status.label}</StatusPill>
            </div>

            <dl className="grid grid-cols-3 gap-4">
              <div>
                <dt className="text-[13px] text-fg-2">Alert time</dt>
                <dd className="mt-1 flex items-baseline gap-1">
                  <span className={cx('numeral text-[38px] leading-none', latency <= 5 ? 'text-safe' : 'text-warning')}>{latency.toFixed(1)}</span>
                  <span className="text-[14px] font-semibold text-fg-2">s</span>
                </dd>
                <dd className="mt-1 text-[12.5px] text-fg-3">Detection to control room. Target 5 s.</dd>
              </div>
              <div>
                <dt className="text-[13px] text-fg-2">Crash score</dt>
                <dd className="mt-1 numeral text-[38px] leading-none text-fg">{d.score.toFixed(2)}</dd>
                <dd className="mt-1 text-[12.5px] text-fg-3">Signals and the video classifier, fused.</dd>
              </div>
              <div>
                <dt className="text-[13px] text-fg-2">Nearest trauma centre</dt>
                <dd className="mt-1 flex items-baseline gap-1">
                  <span className="numeral text-[38px] leading-none text-fg">{hosp.data?.[0]?.route.duration_min ?? '…'}</span>
                  <span className="text-[14px] font-semibold text-fg-2">min</span>
                </dd>
                <dd className="mt-1 text-[12.5px] text-fg-3">
                  {routeSource === 'osrm' ? 'Road route (OSRM).' : 'Estimate from straight-line distance.'}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
              {!acknowledged ? (
                <Button variant="danger" size="lg" icon={Check} onClick={() => void acknowledgeCrash(crash.id)}>
                  Acknowledge alert
                </Button>
              ) : (
                <span className="inline-flex items-center gap-2 text-[14px] text-fg-2">
                  <CircleCheck aria-hidden className="size-5 text-safe" />
                  Acknowledged by {d.alert.acknowledged_by} at {d.alert.acknowledged_at ? fmtTime(d.alert.acknowledged_at) : ''}
                </span>
              )}
              <Link
                to={`/app/crash/${crash.id}/report`}
                className="inline-flex h-12 items-center gap-2.5 rounded-[var(--radius-control)] border border-line-strong bg-ink-2 px-5 text-base font-semibold text-fg hover:bg-ink-3"
              >
                <FileText aria-hidden className="size-[18px]" />
                Generate report
              </Link>
            </div>

            <fieldset
              disabled={!acknowledged}
              className={cx('hatch-sim rounded-[10px] border border-sim/45 p-4', !acknowledged && 'opacity-55')}
            >
              <legend className="sr-only">Simulated dispatch</legend>
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-[14.5px] font-semibold text-fg">
                  <Ambulance aria-hidden className="size-[18px]" />
                  Dispatch
                </p>
                <ProvenanceBadge kind="simulated" size="sm" title="No real 108, 112 or police integration exists. Nothing is sent." />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md bg-ink-1/92 p-3">
                {TARGETS.map((t) => {
                  const sent = d.dispatch.some((x) => x.target === t)
                  return (
                    <label
                      key={t}
                      className={cx(
                        'inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-[14px]',
                        targets.includes(t) ? 'border-info/55 bg-info/10 text-fg' : 'border-line text-fg-2',
                      )}
                    >
                      <input
                        type="checkbox"
                        className="accent-[#5da9ff]"
                        checked={targets.includes(t)}
                        onChange={(e) => setTargets((cur) => (e.target.checked ? [...cur, t] : cur.filter((x) => x !== t)))}
                      />
                      {DISPATCH_LABEL[t]}
                      {sent ? <span className="text-[12px] font-semibold text-safe">sent</span> : null}
                    </label>
                  )
                })}
                <Button
                  className="ml-auto"
                  variant="primary"
                  icon={Send}
                  disabled={!acknowledged || targets.length === 0 || sending}
                  onClick={() => {
                    setSending(true)
                    void dispatchCrash(crash.id, targets).finally(() => setSending(false))
                  }}
                >
                  {sending ? 'Sending…' : dispatched ? 'Send again (simulated)' : 'Send simulated dispatch'}
                </Button>
              </div>
              <p className="mt-2 text-[12.5px] text-fg-2">
                {acknowledged
                  ? 'Demo only: the message is logged, nothing reaches 108, 112 or the police.'
                  : 'Acknowledge the alert first.'}
              </p>
            </fieldset>
          </div>

          <div className="relative min-h-[420px] border-t border-line xl:border-t-0 xl:border-l">
            {hosp.data ? (
              <CrashMap
                crash={d.location}
                hospitals={hosp.data}
                selectedId={hospitalId}
                onSelect={setHospitalId}
                cameras={cameras?.filter(isInstalled)}
                className="absolute inset-0 rounded-none ring-0"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-[14px] text-fg-2">Loading the map…</div>
            )}
          </div>
        </div>
        <div className="border-t border-line px-6 py-5">
          <Timeline crash={crash} />
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-3">
        <section aria-labelledby="hosp-h" className="panel p-5">
          <h2 id="hosp-h" className="panel-title flex items-center gap-2">
            <Hospital aria-hidden className="size-4 text-fg-2" />
            Nearest trauma centres
          </h2>
          <p className="mt-0.5 text-[13px] text-fg-2">
            {routeSource === 'osrm'
              ? 'Road distance and drive time from OSRM.'
              : 'Straight-line distance times 1.35, at 28 km/h. An estimate, not a road route.'}{' '}
            Demo hospitals, not real ones.
          </p>
          <div className="mt-4">
            {hosp.data ? <HospitalList hospitals={hosp.data} selectedId={hospitalId} onSelect={setHospitalId} /> : <p className="text-[14px] text-fg-2">Loading…</p>}
          </div>
        </section>

        <section aria-labelledby="sig-h" className="panel p-5">
          <h2 id="sig-h" className="panel-title">
            Signals
          </h2>
          <p className="mt-0.5 text-[13px] text-fg-2">No single signal raises an alert. They are fused into the crash score.</p>
          <ul className="mt-4 space-y-2.5">
            {d.signals.map((s) => (
              <li key={s.kind} className="grid grid-cols-[minmax(0,1fr)_88px_64px] items-center gap-3 text-[13.5px]">
                <span className={s.fired ? 'text-fg' : 'text-fg-3'}>{CRASH_SIGNAL_LABEL[s.kind]}</span>
                <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-ink-3">
                  <span className={cx('block h-full rounded-full', s.fired ? 'bg-violation-mark' : 'bg-fg-3')} style={{ width: `${s.value * 100}%` }} />
                </span>
                <span className={cx('tabular text-right text-[12.5px]', s.fired ? 'font-semibold text-fg' : 'text-fg-3')}>
                  {s.fired ? 'Fired' : 'No'} {s.value.toFixed(2)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="veh-h" className="panel p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="veh-h" className="panel-title">
                Vehicles involved
              </h2>
              <p className="mt-0.5 text-[13px] text-fg-2">Plates masked. Insurance from the simulated Vahan service.</p>
            </div>
            <ProvenanceBadge kind="simulated" size="sm" />
          </div>
          <ul className="mt-4 space-y-3">
            {d.vehicles.map((v) => (
              <li key={v.track_id} className="rounded-md border border-line p-3">
                <p className="flex items-center justify-between gap-2 text-[14px] text-fg">
                  <span className="font-semibold">
                    {VEHICLE_LABEL[v.cls]} <span className="font-normal text-fg-3">track {v.track_id}</span>
                  </span>
                  {v.plate ? <PlateText className="text-[12px]">{v.plate.masked}</PlateText> : <span className="text-[12.5px] text-fg-3">No plate read</span>}
                </p>
                {v.documents ? (
                  <div className="mt-2.5">
                    <DocumentStatusList check={v.documents} dense />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section aria-labelledby="audit-h" className="panel p-5">
        <h2 id="audit-h" className="panel-title mb-3">
          Audit trail
        </h2>
        <AuditTrail entries={crash.audit} />
      </section>
    </div>
  )
}

export default function CrashPage() {
  const { events, status } = useEventsState()
  const cameras = useCameras()
  const now = useNow()
  const [params, setParams] = useSearchParams()
  const crashes = useMemo(() => events.filter((e): e is CrashEvent => e.type === 'crash'), [events])
  const open = crashes.filter((c) => c.details.alert.status !== 'closed')
  const wanted = params.get('id')
  const selected = (wanted ? crashes.find((c) => c.id === wanted) : undefined) ?? open[0] ?? null

  return (
    <div className="space-y-6">
      {open.length > 1 ? (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Open alerts">
          <span className="text-[13.5px] text-fg-2">{open.length} open alerts:</span>
          {open.map((c) => (
            <Button key={c.id} size="sm" variant={c.id === selected?.id ? 'primary' : 'secondary'} onClick={() => setParams({ id: c.id })}>
              {cameraName(c.camera_id, cameras)}, {fmtTime(c.ts)}
            </Button>
          ))}
        </div>
      ) : null}

      {selected ? (
        <ActiveCrash key={selected.id} crash={selected} />
      ) : (
        <section className="panel flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-safe/12 text-safe">
            <CircleCheck aria-hidden className="size-6" />
          </span>
          <h2 className="font-display text-[24px] font-semibold">{status === 'loading' ? 'Loading alerts…' : 'No open crash alerts'}</h2>
          <p className="max-w-[56ch] text-[14.5px] text-fg-2">
            When a crash is detected, the alert appears here and as a banner on every page, with the nearest trauma centres
            and a route.
          </p>
          {IS_MOCK && demo ? (
            <Button
              variant="secondary"
              icon={TriangleAlert}
              className="mt-2 [&>svg]:text-violation"
              onClick={() => {
                const ev = demo!.stageCrash('cam-03')
                setParams({ id: ev.id })
              }}
            >
              Stage a crash (demo)
            </Button>
          ) : null}
        </section>
      )}

      <section aria-labelledby="hist-h" className="panel">
        <div className="px-5 pt-4 pb-3">
          <h2 id="hist-h" className="panel-title">
            Crash history
          </h2>
          <p className="mt-0.5 text-[13px] text-fg-2">Last 24 hours, newest first.</p>
        </div>
        <table className="w-full border-collapse text-left text-[14px]">
          <thead>
            <tr className="border-y border-line text-[12.5px] text-fg-2">
              <th scope="col" className="px-5 py-2 font-semibold">Detected</th>
              <th scope="col" className="px-3 py-2 font-semibold">Camera</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">Score</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">Alert time</th>
              <th scope="col" className="px-3 py-2 font-semibold">Status</th>
              <th scope="col" className="px-5 py-2 text-right font-semibold">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {crashes.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-5 text-fg-2">
                  No crashes recorded.
                </td>
              </tr>
            ) : null}
            {crashes.map((c) => {
              const s = eventStatus(c)
              return (
                <tr key={c.id} className={cx('border-b border-line last:border-0', c.id === selected?.id && 'bg-ink-2')}>
                  <td className="tabular px-5 py-2.5 text-fg">
                    {fmtTime(c.details.detected_at)} <span className="text-fg-3">{relTime(c.details.detected_at, now)}</span>
                  </td>
                  <td className="px-3 py-2.5 text-fg-2">{cameraName(c.camera_id, cameras)}</td>
                  <td className="tabular px-3 py-2.5 text-right text-fg">{c.details.score.toFixed(2)}</td>
                  <td className="tabular px-3 py-2.5 text-right text-fg">{secondsBetween(c.details.detected_at, c.details.alerted_at).toFixed(1)} s</td>
                  <td className="px-3 py-2.5">
                    <StatusPill tone={s.tone} className="!py-0 text-[11.5px]">
                      {s.label}
                    </StatusPill>
                  </td>
                  <td className="px-5 py-2 text-right whitespace-nowrap">
                    {c.id !== selected?.id ? (
                      <Button size="sm" variant="ghost" onClick={() => setParams({ id: c.id })}>
                        Open
                      </Button>
                    ) : null}
                    <Link to={`/app/crash/${c.id}/report`} className="link ml-2 text-[13.5px]">
                      Report
                    </Link>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>
    </div>
  )
}
