import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Ambulance, Check, FileText, MapPin, Volume2, X } from 'lucide-react'
import type { CrashEvent, NearestAmbulance } from '../../api/types'
import { VEHICLE_LABEL, fmtTime } from '../../lib/format'
import { closeFalseAlarm, confirmCrash, dispatchCrash } from '../../store/events'
import { Button, ProvenanceBadge } from '../ui/primitives'

const vehicleList = (crash: CrashEvent) => crash.details.vehicles.map((v) => VEHICLE_LABEL[v.cls].toLowerCase()).join(' and ')

/** Speaks the call, the way the ambulance would hear it. Uses the voice of the computer. */
function HearTheCall({ text }: { text: string }) {
  const [speaking, setSpeaking] = useState(false)
  useEffect(() => () => window.speechSynthesis?.cancel(), [])
  if (!('speechSynthesis' in window)) return null
  return (
    <Button
      icon={Volume2}
      aria-pressed={speaking}
      onClick={() => {
        const synth = window.speechSynthesis
        synth.cancel()
        if (speaking) return setSpeaking(false)
        const say = new SpeechSynthesisUtterance(text)
        const voices = synth.getVoices()
        say.voice = voices.find((v) => v.lang.replace('_', '-') === 'en-IN') ?? voices.find((v) => v.lang.startsWith('en')) ?? null
        say.lang = say.voice?.lang ?? 'en-IN'
        say.onend = say.onerror = () => setSpeaking(false)
        setSpeaking(true)
        synth.speak(say)
      }}
    >
      {speaking ? 'Stop' : 'Hear the call'}
    </Button>
  )
}

/** One question to one officer. A yes calls the nearest ambulance and sends it the place. */
export function CrashDecision({ crash, place, ambulance }: { crash: CrashEvent; place: string; ambulance?: NearestAmbulance }) {
  const [busy, setBusy] = useState(false)
  const d = crash.details
  const call = d.ambulance
  const run = (work: Promise<unknown>) => {
    setBusy(true)
    void work.finally(() => setBusy(false))
  }

  if (crash.review.status === 'rejected')
    return (
      <div className="space-y-3">
        <p className="text-[20px] leading-snug font-[680]">Marked as a false alarm</p>
        <p className="text-[15px] text-fg-2">
          By {crash.review.by} at {crash.review.at ? fmtTime(crash.review.at) : ''}. Nobody was called.
        </p>
      </div>
    )

  if (!call)
    return (
      <div className="space-y-4">
        <p className="text-[24px] leading-snug font-[700]">Is this a crash?</p>
        <div className="flex flex-wrap gap-3">
          <Button variant="danger" size="lg" icon={Ambulance} disabled={busy} onClick={() => run(confirmCrash(crash.id))}>
            {busy ? 'Calling…' : 'Yes, call the ambulance'}
          </Button>
          <Button size="lg" icon={X} disabled={busy} onClick={() => run(closeFalseAlarm(crash.id))}>
            No, false alarm
          </Button>
        </div>
        {ambulance ? (
          <p className="flex items-start gap-2.5 rounded-[8px] bg-ink-2 px-3.5 py-3 text-[15px] leading-snug">
            <Ambulance aria-hidden className="mt-0.5 size-5 shrink-0 text-violation" />
            <span>
              Nearest: <strong className="font-[680]">{ambulance.name}</strong>, {ambulance.route.distance_km.toFixed(1)} km away, about{' '}
              {ambulance.route.duration_min} min by road. One click calls it and sends the location.
            </span>
          </p>
        ) : null}
        <p className="text-[14px] leading-snug text-fg-2">An officer always decides. TRAZEAI never calls anyone by itself.</p>
      </div>
    )

  const { lat, lon } = d.location
  const rows: [string, string][] = [
    ['Place', place],
    ['Time', fmtTime(d.detected_at)],
    ['People down', String(d.persons_down)],
    ['Vehicles', vehicleList(crash) || 'not known'],
    ['Take to', `${call.hospital.name}, ${call.to_hospital.duration_min} min`],
  ]
  const spoken = `This is an automatic call from TRAZEAI. A road crash is confirmed at ${place}. ${
    d.persons_down === 1 ? 'One person is' : `${d.persons_down} people are`
  } down. Vehicles: ${vehicleList(crash)}. The location is on your phone. The nearest trauma centre is ${call.hospital.name}.`

  return (
    <div className="space-y-4">
      <div className="hatch-sim rounded-[10px] border border-sim/45 p-3">
        <div className="flex items-center justify-between gap-3 px-1 pb-2.5">
          <p className="text-[15px] font-[680]">What {call.name} gets</p>
          <ProvenanceBadge kind="simulated" size="sm" title="No real 108, 112 or police connection exists. Nothing is sent." />
        </div>
        <div className="rounded-[8px] bg-ink-1 p-3.5">
          <p className="text-[16px] font-[680]">Road crash, confirmed by an officer</p>
          <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-[14.5px]">
            {rows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-fg-2">{k}</dt>
                <dd className="tabular font-[600]">{v}</dd>
              </div>
            ))}
          </dl>
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`}
            target="_blank"
            rel="noreferrer"
            className="mt-3 flex items-center gap-2.5 rounded-[8px] bg-info px-3.5 py-2.5 text-white hover:brightness-110"
          >
            <MapPin aria-hidden className="size-5 shrink-0" />
            <span className="min-w-0 leading-tight">
              <span className="block text-[15px] font-[680]">Open the location</span>
              <span className="tabular block text-[13px]">
                {lat.toFixed(5)}, {lon.toFixed(5)}
              </span>
            </span>
          </a>
        </div>
        <p className="px-1 pt-2.5 text-[13px] text-fg-2">Demo only: no real ambulance is called.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <HearTheCall text={spoken} />
        {d.dispatch.some((x) => x.target === 'police') ? (
          <span className="inline-flex items-center gap-1.5 text-[14px] font-[620] text-safe">
            <Check aria-hidden className="size-4" strokeWidth={2.6} /> Police told
          </span>
        ) : (
          <Button disabled={busy} onClick={() => run(dispatchCrash(crash.id, ['police']))}>
            Tell the police
          </Button>
        )}
        <Link
          to={`/app/crash/${crash.id}/report`}
          className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-line-strong bg-ink-1 px-4 text-[15px] font-[680] hover:bg-ink-2"
        >
          <FileText aria-hidden className="size-[18px]" />
          Report
        </Link>
      </div>
    </div>
  )
}
