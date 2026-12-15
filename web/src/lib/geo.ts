import type { LatLon, RouteResult } from '../api/types'

export function haversineKm(a: LatLon, b: LatLon): number {
  const R = 6371
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLon = ((b.lon - a.lon) * Math.PI) / 180
  const lat1 = (a.lat * Math.PI) / 180
  const lat2 = (b.lat * Math.PI) / 180
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

/**
 * Straight-line route preview used by the mock when no OSRM server is configured.
 * Distance uses a 1.35 road-detour factor and a 28 km/h urban ambulance speed: an estimate only.
 */
export function straightLineRoute(from: LatLon, to: LatLon): RouteResult {
  const km = haversineKm(from, to) * 1.35
  return {
    distance_km: Math.round(km * 10) / 10,
    duration_min: Math.max(2, Math.round((km / 28) * 60)),
    geometry: [
      [from.lat, from.lon],
      [to.lat, to.lon],
    ],
    source: 'straight_line',
  }
}

/** Road route from an OSRM server (only when VITE_OSRM_URL is set). */
export async function osrmRoute(base: string, from: LatLon, to: LatLon): Promise<RouteResult> {
  const url = `${base}/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}?overview=full&geometries=geojson`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`OSRM ${res.status}`)
  const j = (await res.json()) as {
    routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[]
  }
  const r = j.routes?.[0]
  if (!r) throw new Error('OSRM: no route')
  return {
    distance_km: Math.round(r.distance / 100) / 10,
    duration_min: Math.max(1, Math.round(r.duration / 60)),
    geometry: r.geometry.coordinates.map(([lon, lat]) => [lat, lon] as [number, number]),
    source: 'osrm',
  }
}
