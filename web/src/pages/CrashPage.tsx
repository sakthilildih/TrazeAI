import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Check, Circle, TriangleAlert } from 'lucide-react'
import { api, demo, IS_MOCK } from '../api'
import type { CrashEvent, NearestHospital } from '../api/types'
import { useEventsState } from '../store/events'
import { isInstalled } from '../lib/clips'
import { cameraName, useCameras } from '../store/cameras'
import { useAsync, useNow } from '../lib/hooks'
import { CRASH_SIGNAL_LABEL, fmtDateTime, fmtTime, relTime } from '../lib/format'
import { eventStatus } from '../lib/eventText'
import { cx } from '../lib/cx'
import { driveTimes, useDrive } from '../lib/drive'
import { AmbulanceDrive } from '../components/crash/AmbulanceDrive'
import { CrashDecision } from '../components/crash/CrashDecision'
import { CrashMap } from '../components/crash/CrashMap'
import { CrashPictures } from '../components/crash/CrashPictures'
import { WhoPays } from '../components/crash/WhoPays'
import { AuditTrail } from '../components/events/EventDetail'
import { EvidenceFrame } from '../components/events/EvidenceFrame'
import { RoadSign } from '../components/signs/RoadSign'
import { Button, StatusPill } from '../components/ui/primitives'

function secondsBetween(a: string, b: string) {
  return (new Date(b).getTime() - new Date(a).getTime()) / 1000
}

function Timeline({ crash }: { crash: CrashEvent }) {
  const d = crash.details
  const call = d.ambulance
  const drive = useDrive(call)
  const times = call ? driveTimes(call) : null
  const reached = !!drive && ['at_crash', 'to_hospital', 'arrived'].includes(drive.phase)
  const minutes = (ms: number) => `${Math.round((ms - new Date(d.detected_at).getTime()) / 60000)} min after the crash`
  const steps: { label: string; at?: string | number; note?: string; done: boolean }[] = [
    { label: 'Camera sees a crash', at: d.detected_at, done: true },
    { label: 'Alert on this screen', at: d.alerted_at, note: `${secondsBetween(d.detected_at, d.alerted_at).toFixed(1)} s later`, done: true },
    ...(crash.review.status === 'rejected'
      ? [{ label: 'Officer says no', at: crash.review.at, note: 'False alarm, nobody called', done: true }]
      : [
          { label: 'Officer says yes', at: d.alert.acknowledged_at, note: d.alert.acknowledged_by, done: !!d.alert.acknowledged_at },
          {
            label: 'Ambulance takes the call',
            at: drive && drive.phase !== 'calling' ? times!.accepted : undefined,
            note: call?.name,
            done: !!drive && drive.phase !== 'calling',
          },
          // the drive is shown faster than real time, so these two say how long it took and not a clock time
          { label: 'Ambulance at the crash', note: reached ? minutes(times!.crash) : undefined, done: reached },
          { label: 'At the trauma centre', note: drive?.phase === 'arrived' ? minutes(times!.hospital) : undefined, done: drive?.phase === 'arrived' },
        ]),
  ]
  return (
    <ol className="grid gap-y-4 md:grid-cols-6 md:gap-x-2" aria-label="What has happened so far">
      {steps.map((s, i) => (
        <li key={s.label} className="relative flex gap-3 md:block">
          <span
            className={cx(
              'relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full border-2',
              s.done ? 'border-safe bg-safe text-ink-0' : 'border-line-strong bg-ink-1 text-fg-3',
            )}
          >
            {s.done ? <Check aria-hidden className="size-3.5" strokeWidth={3} /> : <Circle aria-hidden className="size-2" />}
          </span>
          {i < steps.length - 1 ? (
            <span
              aria-hidden
              className={cx(
                'absolute top-7 -bottom-3 left-[11px] w-0.5 rounded md:top-[11px] md:right-1 md:bottom-auto md:left-8 md:h-0.5 md:w-auto',
                steps[i + 1].done ? 'bg-safe' : 'bg-line-strong',
              )}
            />
          ) : null}
          <div className="md:mt-2">
            <p className={cx('text-[14px] leading-snug font-[660]', s.done ? 'text-fg' : 'text-fg-2')}>
              {s.label}
              <span className="sr-only">{s.done ? ', done' : ', not yet'}</span>
            </p>
            {s.at ? <p className="tabular text-[13px] text-fg-2">{fmtTime(typeof s.at === 'number' ? new Date(s.at).toISOString() : s.at)}</p> : null}
            {s.note ? <p className="text-[13px] leading-snug text-fg-2">{s.note}</p> : null}
          </div>
        </li>
      ))}
    </ol>
  )
}

function HospitalList({ hospitals, selectedId, onSelect }: { hospitals: NearestHospital[]; selectedId: string | null; onSelect: (id: string) => void }) {
  const sel = selectedId ?? hospitals[0]?.id
  return (
    <ul className="grid gap-2 sm:grid-cols-3">
      {hospitals.map((h, i) => (
        <li key={h.id}>
          <button
            type="button"
            onClick={() => onSelect(h.id)}
            aria-pressed={h.id === sel}
            className={cx(
              'flex h-full w-full items-center gap-3 rounded-[8px] border px-3 py-2.5 text-left transition-colors sm:flex-col sm:items-start sm:gap-2',
              h.id === sel ? 'border-info/60 bg-info/10' : 'border-line hover:bg-ink-2',
            )}
          >
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full border-2 border-signblue bg-white font-display text-[14px] font-extrabold text-signblue sm:hidden">
              H
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14.5px] leading-snug font-[660] text-fg">{h.name}</span>
              <span className={cx('text-[13px]', i === 0 ? 'font-[660] text-safe' : 'text-fg-2')}>
                {i === 0 ? 'Nearest' : h.trauma_centre ? 'Trauma centre' : 'Hospital'}
              </span>
            </span>
            <span className="max-sm:text-right">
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
  const [hospitalId, setHospitalId] = useState<string | null>(null)
  const hosp = useAsync(`hosp-${crash.id}`, () => api.nearestHospitals(crash.details.location, 3))
  const ambulances = useAsync(`amb-${crash.id}`, () => api.nearestAmbulances(crash.details.location, 3))
  const d = crash.details
  const status = eventStatus(crash)
  const camName = cameraName(crash.camera_id, cameras)
  const routeSource = hosp.data?.[0]?.route.source
  const isNew = d.alert.status === 'new'
  const pictures = crash.evidence.moments ? (
    <CrashPictures moments={crash.evidence.moments} credit={crash.evidence.credit} />
  ) : (
    <EvidenceFrame event={crash} revealed={false} plateText={null} cameraName={camName} />
  )

  return (
    <div className="space-y-5">
      <section aria-labelledby="crash-h" className={cx('panel border-t-4', isNew ? 'border-t-violation' : 'border-t-asphalt')}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 pt-5 sm:px-6">
          <RoadSign name="crash" className="size-13 max-sm:size-11" />
          <div className="min-w-0 flex-1 max-sm:basis-[calc(100%-5rem)]">
            <h2 id="crash-h" className="font-display text-[26px] leading-tight font-[700] max-sm:text-[21px]">
              Possible crash at {camName}
            </h2>
            <p className="mt-0.5 text-[15px] text-fg-2">
              {fmtDateTime(d.detected_at)}, {relTime(d.detected_at, now)}. {d.persons_down} {d.persons_down === 1 ? 'person' : 'people'} down.
            </p>
          </div>
          <StatusPill tone={status.tone}>{status.label}</StatusPill>
        </div>
        <div className="grid gap-6 p-5 sm:px-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          {d.ambulance ? <AmbulanceDrive crash={crash} call={d.ambulance} hospitals={hosp.data ?? []} /> : pictures}
          <CrashDecision crash={crash} place={camName} ambulance={ambulances.data?.[0]} />
        </div>
        <div className="border-t border-line px-5 py-5 sm:px-6">
          <Timeline crash={crash} />
        </div>
      </section>

      {crash.review.status === 'rejected' ? null : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          {d.ambulance ? (
            <section aria-labelledby="pics-h" className="panel p-5">
              <h2 id="pics-h" className="panel-title mb-3">
                The crash
              </h2>
              {pictures}
            </section>
          ) : (
            <section aria-labelledby="hosp-h" className="panel overflow-hidden">
              <div className="px-5 pt-4 pb-3">
                <h2 id="hosp-h" className="panel-title">
                  Ambulances and trauma centres nearby
                </h2>
                <p className="mt-0.5 text-[13.5px] text-fg-2">
                  Invented for the demo.{' '}
                  {routeSource === 'osrm' ? 'Distances and times follow real roads, without traffic.' : 'Times are an estimate from the straight-line distance.'}
                </p>
              </div>
              {hosp.data ? (
                <>
                  <CrashMap
                    crash={d.location}
                    hospitals={hosp.data}
                    selectedId={hospitalId}
                    onSelect={setHospitalId}
                    cameras={cameras?.filter(isInstalled)}
                    ambulances={ambulances.data ?? undefined}
                    className="isolate h-[260px] rounded-none"
                  />
                  <div className="p-4">
                    <HospitalList hospitals={hosp.data} selectedId={hospitalId} onSelect={setHospitalId} />
                  </div>
                </>
              ) : (
                <p className="px-5 py-8 text-[14px] text-fg-2">Loading the map…</p>
              )}
            </section>
          )}
          <WhoPays vehicles={d.vehicles} examples={!!crash.evidence.moments} />
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <section aria-labelledby="sig-h" className="panel p-5">
          <h2 id="sig-h" className="panel-title">
            Why TRAZEAI raised this alert
          </h2>
          <p className="mt-0.5 text-[13.5px] text-fg-2">
            No single sign is enough. Together they give a score of <span className="tabular font-[660] text-fg">{d.score.toFixed(2)}</span>.
          </p>
          <ul className="mt-4 space-y-2.5">
            {d.signals.map((s) => (
              <li key={s.kind} className="grid grid-cols-[minmax(0,1fr)_88px_64px] items-center gap-3 text-[14px]">
                <span className={s.fired ? 'text-fg' : 'text-fg-2'}>{CRASH_SIGNAL_LABEL[s.kind]}</span>
                <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-ink-3">
                  <span className={cx('block h-full rounded-full', s.fired ? 'bg-violation-mark' : 'bg-fg-3')} style={{ width: `${s.value * 100}%` }} />
                </span>
                <span className={cx('tabular text-right text-[13px]', s.fired ? 'font-semibold text-fg' : 'text-fg-2')}>
                  {s.fired ? 'Yes' : 'No'} {s.value.toFixed(2)}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="audit-h" className="panel p-5">
          <h2 id="audit-h" className="panel-title mb-3">
            Audit trail
          </h2>
          <AuditTrail entries={crash.audit} />
        </section>
      </div>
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
        <section className="panel flex flex-col items-center gap-3 px-6 py-12 text-center">
          <RoadSign name="crash" className="size-20" />
          <h2 className="font-display text-[26px] font-[700]">{status === 'loading' ? 'Loading alerts…' : 'No open crash alerts'}</h2>
          <p className="max-w-[56ch] text-[15px] text-fg-2">
            When a camera sees a crash, the alert opens here and as a banner on every page. An officer says yes or no. A yes calls the nearest ambulance and
            sends it the location.
          </p>
          {IS_MOCK && demo ? (
            <div className="mt-2 flex flex-wrap justify-center gap-3">
              <Link
                to="/app/live?source=simulation"
                className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-line-strong bg-ink-1 px-4 text-[15px] font-[680] hover:bg-ink-2"
              >
                Watch one happen on the live page
              </Link>
              <Button
                icon={TriangleAlert}
                className="[&>svg]:text-violation"
                onClick={() => {
                  const ev = demo!.stageCrash('cam-03')
                  setParams({ id: ev.id })
                }}
              >
                Stage a crash (demo)
              </Button>
            </div>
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
        <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[14px]">
          <thead>
            <tr className="border-y border-line text-[12.5px] text-fg-2">
              <th scope="col" className="px-5 py-2 font-semibold max-sm:px-3.5">
                Detected
              </th>
              <th scope="col" className="px-3 py-2 font-semibold">
                Camera
              </th>
              <th scope="col" className="px-3 py-2 text-right font-semibold max-md:hidden">
                Score
              </th>
              <th scope="col" className="px-3 py-2 text-right font-semibold max-md:hidden">
                Alert time
              </th>
              <th scope="col" className="px-3 py-2 font-semibold">
                Status
              </th>
              <th scope="col" className="px-5 py-2 text-right font-semibold max-sm:px-3.5">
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
                  <td className="tabular px-5 py-2.5 text-fg max-sm:px-3.5">
                    {fmtTime(c.details.detected_at)} <span className="text-fg-3 max-sm:hidden">{relTime(c.details.detected_at, now)}</span>
                  </td>
                  <td className="px-3 py-2.5 text-fg-2">{cameraName(c.camera_id, cameras)}</td>
                  <td className="tabular px-3 py-2.5 text-right text-fg max-md:hidden">{c.details.score.toFixed(2)}</td>
                  <td className="tabular px-3 py-2.5 text-right text-fg max-md:hidden">{secondsBetween(c.details.detected_at, c.details.alerted_at).toFixed(1)} s</td>
                  <td className="px-3 py-2.5">
                    <StatusPill tone={s.tone} className="!py-0 text-[11.5px]">
                      {s.label}
                    </StatusPill>
                  </td>
                  <td className="px-5 py-2 text-right whitespace-nowrap max-sm:px-3.5">
                    {c.id !== selected?.id ? (
                      <Button size="sm" variant="ghost" className="max-sm:hidden" onClick={() => setParams({ id: c.id })}>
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
        </div>
      </section>
    </div>
  )
}
