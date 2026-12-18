import { useEffect, useMemo, type ReactNode } from 'react'
import L from 'leaflet'
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet'
import type { Camera, LatLon, NearestAmbulance, NearestHospital } from '../../api/types'
import { cx } from '../../lib/cx'

const crashIcon = L.divIcon({
  className: '',
  html: '<span class="map-pin map-pin-crash" aria-hidden="true"><span></span></span>',
  iconSize: [34, 34],
  iconAnchor: [17, 17],
})
const hospitalIcon = (selected: boolean) =>
  L.divIcon({
    className: '',
    html: `<span class="map-pin map-pin-hospital${selected ? ' is-selected' : ''}" aria-hidden="true">H</span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  })
const ambulanceIcon = L.divIcon({
  className: '',
  html: '<span class="map-pin map-pin-ambulance" aria-hidden="true">+</span>',
  iconSize: [26, 26],
  iconAnchor: [13, 13],
})
const cameraIcon = L.divIcon({
  className: '',
  html: '<span class="map-pin map-pin-camera" aria-hidden="true"></span>',
  iconSize: [12, 12],
  iconAnchor: [6, 6],
})

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap()
  const key = points.map((p) => p.join(',')).join(';')
  useEffect(() => {
    if (points.length === 0) return
    if (points.length === 1) map.setView(points[0], 15)
    else map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 15 })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refit only when the set of points changes
  }, [map, key])
  return null
}

/**
 * Crash location, nearest trauma centres and the route to the selected one, on OpenStreetMap.
 * The tiles are made a little quieter so that the route stands out; attribution stays visible.
 */
export function CrashMap({
  crash,
  hospitals,
  selectedId,
  onSelect,
  cameras,
  ambulances,
  showRoute = true,
  extra,
  className,
  light,
  children,
}: {
  crash: LatLon
  hospitals: NearestHospital[]
  selectedId?: string | null
  onSelect?: (id: string) => void
  cameras?: Camera[]
  ambulances?: NearestAmbulance[]
  /** The route to the chosen hospital. */
  showRoute?: boolean
  /** More points that must fit on the map. */
  extra?: [number, number][]
  className?: string
  /** Normal tiles, for print. */
  light?: boolean
  children?: ReactNode
}) {
  const selected = hospitals.find((h) => h.id === selectedId) ?? hospitals[0]
  const points = useMemo<[number, number][]>(
    () => [[crash.lat, crash.lon], ...[...hospitals, ...(ambulances ?? [])].map((h) => [h.lat, h.lon] as [number, number]), ...(extra ?? [])],
    [crash.lat, crash.lon, hospitals, ambulances, extra],
  )
  return (
    <div className={cx('overflow-hidden rounded-[10px] ring-1 ring-line', !light && 'map-calm', className)}>
      <MapContainer
        center={[crash.lat, crash.lon]}
        zoom={14}
        scrollWheelZoom={false}
        className="size-full"
        attributionControl
        aria-label="Map of the crash location and nearby trauma centres"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        <FitBounds points={points} />
        {cameras?.map((c) => (
          <Marker key={c.id} position={[c.lat, c.lon]} icon={cameraIcon} keyboard={false}>
            <Tooltip direction="top" offset={[0, -6]}>
              {c.name}
            </Tooltip>
          </Marker>
        ))}
        {selected && showRoute ? (
          <>
            <Polyline positions={selected.route.geometry} pathOptions={{ color: '#ffffff', weight: 9, opacity: 0.95 }} />
            <Polyline
              positions={selected.route.geometry}
              pathOptions={{ color: '#0b57c4', weight: 5, dashArray: selected.route.source === 'straight_line' ? '10 8' : undefined }}
            />
          </>
        ) : null}
        {hospitals.map((h) => (
          <Marker
            key={h.id}
            position={[h.lat, h.lon]}
            icon={hospitalIcon(h.id === selected?.id)}
            title={h.name}
            eventHandlers={onSelect ? { click: () => onSelect(h.id) } : undefined}
          >
            <Tooltip direction="top" offset={[0, -12]} permanent={h.id === selected?.id}>
              {h.name}
            </Tooltip>
          </Marker>
        ))}
        {ambulances?.map((a) => (
          <Marker key={a.id} position={[a.lat, a.lon]} icon={ambulanceIcon} keyboard={false}>
            <Tooltip direction="top" offset={[0, -12]}>
              {a.name}
            </Tooltip>
          </Marker>
        ))}
        {children}
        <Marker position={[crash.lat, crash.lon]} icon={crashIcon} title="Crash location" zIndexOffset={1000}>
          <Tooltip direction="bottom" offset={[0, 14]}>
            Crash location
          </Tooltip>
        </Marker>
      </MapContainer>
    </div>
  )
}
