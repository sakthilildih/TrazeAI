import { useEffect, useRef } from 'react'
import L from 'leaflet'
import { Marker, Polyline } from 'react-leaflet'
import { Ambulance, Check, PhoneCall } from 'lucide-react'
import type { AmbulanceCall, CrashEvent, NearestHospital } from '../../api/types'
import { cx } from '../../lib/cx'
import { DEMO_SPEED, driveAt, minSec, pointAt, useDrive, type Drive } from '../../lib/drive'
import { CrashMap } from './CrashMap'

const van =
  '<svg viewBox="0 0 48 34" width="48" height="34" aria-hidden="true"><path d="M3 6h27v20H3z" fill="#fff" stroke="#20242b" stroke-width="2" stroke-linejoin="round"/><path d="M30 12h8l7 7v7H30z" fill="#fff" stroke="#20242b" stroke-width="2" stroke-linejoin="round"/><path d="M33 14.500h4.300l4 4.500H33z" fill="#9cc7f2"/><path d="M14 10h4v4h4v4h-4v4h-4v-4h-4v-4h4z" fill="#d9303a"/><path d="M22 2.500h7V6h-7z" fill="#0b57c4"/><circle cx="12" cy="27" r="4.500" fill="#20242b"/><circle cx="36" cy="27" r="4.500" fill="#20242b"/><circle cx="12" cy="27" r="1.700" fill="#cfd5d9"/><circle cx="36" cy="27" r="1.700" fill="#cfd5d9"/></svg>'
const ambulanceIcon = L.divIcon({ className: '', html: `<span class="map-ambulance">${van}</span>`, iconSize: [48, 34], iconAnchor: [24, 20] })

/** The ambulance itself. It moves on every frame, without drawing the page again. */
function Moving({ call }: { call: AmbulanceCall }) {
  const marker = useRef<L.Marker>(null)
  useEffect(() => {
    let frame = 0
    const step = () => {
      const d = driveAt(call, Date.now())
      const second = d.phase === 'to_hospital' || d.phase === 'arrived'
      const { at, dir } = pointAt(second ? call.to_hospital.geometry : call.to_crash.geometry, d.part)
      marker.current?.setLatLng(at)
      const el = marker.current?.getElement()?.firstElementChild as HTMLElement | null | undefined
      if (el) el.style.transform = `scaleX(${dir})`
      if (d.phase !== 'arrived') frame = requestAnimationFrame(step)
    }
    step()
    return () => cancelAnimationFrame(frame)
  }, [call])
  return <Marker ref={marker} position={call.to_crash.geometry[0]} icon={ambulanceIcon} title={call.name} zIndexOffset={2000} />
}

function Way({ line, done }: { line: [number, number][]; done?: boolean }) {
  return (
    <>
      <Polyline positions={line} pathOptions={{ color: '#ffffff', weight: 9, opacity: 0.95 }} />
      <Polyline positions={line} pathOptions={{ color: done ? '#7a828d' : '#0b57c4', weight: 5 }} />
    </>
  )
}

const SAY = (c: AmbulanceCall): Record<Drive['phase'], string> => ({
  calling: `Calling ${c.name}`,
  to_crash: `${c.name} is on the way`,
  at_crash: `${c.name} has reached the crash`,
  to_hospital: `Taking the patient to ${c.hospital.name}`,
  arrived: `The patient is at ${c.hospital.name}`,
})

/** The call, then the drive to the crash and on to the trauma centre, on the map. */
export function AmbulanceDrive({ crash, call, hospitals }: { crash: CrashEvent; call: AmbulanceCall; hospitals: NearestHospital[] }) {
  const drive = useDrive(call)!
  const second = drive.phase === 'to_hospital' || drive.phase === 'arrived'
  const moving = drive.phase === 'to_crash' || drive.phase === 'to_hospital'
  const Icon = drive.phase === 'calling' ? PhoneCall : drive.phase === 'arrived' ? Check : Ambulance
  return (
    <div className="overflow-hidden rounded-[8px] ring-1 ring-line">
      <div className={cx('flex min-h-[68px] items-center gap-3.5 px-4 py-3 text-white', drive.phase === 'arrived' ? 'bg-safe' : 'bg-info')}>
        <Icon aria-hidden className={cx('size-7 shrink-0', drive.phase === 'calling' && 'animate-pulse')} strokeWidth={2.1} />
        <p role="status" className="min-w-0 flex-1 text-[17px] leading-snug font-[680]">
          {SAY(call)[drive.phase]}
          {drive.phase === 'calling' ? '…' : ''}
        </p>
        {moving ? (
          <p className="numeral shrink-0 text-[34px] leading-none">
            {minSec(drive.left)}
            <span className="ml-1 font-sans text-[14px] font-semibold">min</span>
          </p>
        ) : null}
      </div>
      <CrashMap
        crash={crash.details.location}
        hospitals={hospitals.filter((h) => h.id === call.hospital.id)}
        showRoute={false}
        extra={[...call.to_crash.geometry, ...call.to_hospital.geometry]}
        className="isolate h-[330px] rounded-none ring-0 max-sm:h-[260px]"
      >
        <Way line={call.to_hospital.geometry} done={!second} />
        <Way line={call.to_crash.geometry} done={second} />
        <Moving call={call} />
      </CrashMap>
      <p className="bg-ink-1 px-4 py-2 text-[13px] text-fg-2">
        Simulated ambulance on real roads. The drive is shown {DEMO_SPEED} times faster. Traffic is not counted.
      </p>
    </div>
  )
}
