import { useEffect, useMemo } from 'react'
import L from 'leaflet'
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet'
import type { Camera, LatLon, NearestHospital } from '../../api/types'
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
 * The tiles are darkened with a CSS filter to match the control room; attribution stays visible.
 */
export function CrashMap({
  crash,
  hospitals,
  selectedId,
  onSelect,
  cameras,
  className,
  light,
}: {
  crash: LatLon
  hospitals: NearestHospital[]
  selectedId?: string | null
  onSelect?: (id: string) => void
  cameras?: Camera[]
  className?: string
  /** Normal (light) tiles, e.g. for print. */
  light?: boolean
}) {
  const selected = hospitals.find((h) => h.id === selectedId) ?? hospitals[0]
  const points = useMemo<[number, number][]>(
    () => [[crash.lat, crash.lon], ...hospitals.map((h) => [h.lat, h.lon] as [number, number])],
    [crash.lat, crash.lon, hospitals],
  )
  return (
    <div className={cx('overflow-hidden rounded-[10px] ring-1 ring-line', !light && 'map-dark', className)}>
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
        {selected ? (
          <Polyline
            positions={selected.route.geometry}
            pathOptions={{
              color: '#5da9ff',
              weight: 4,
              opacity: 0.95,
              dashArray: selected.route.source === 'straight_line' ? '8 8' : undefined,
            }}
          />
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
        <Marker position={[crash.lat, crash.lon]} icon={crashIcon} title="Crash location" zIndexOffset={1000}>
          <Tooltip direction="bottom" offset={[0, 14]}>
            Crash location
          </Tooltip>
        </Marker>
      </MapContainer>
    </div>
  )
}
