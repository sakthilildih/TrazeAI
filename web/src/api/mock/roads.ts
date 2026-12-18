/**
 * Road routes between the demo cameras, ambulances and trauma centres, worked out once with OSRM on
 * OpenStreetMap roads (© OpenStreetMap contributors, ODbL) so that the demo needs no server. The
 * places are invented; the roads are real.
 */
import type { LatLon, NearestAmbulance, NearestHospital, RouteResult } from '../types'
import { haversineKm, straightLineRoute } from '../../lib/geo'
import { DEMO_AMBULANCES, DEMO_HOSPITALS } from './data'
import data from './roads.json'

interface Stored {
  distance_km: number
  duration_s: number
  geometry: [number, number][]
}
const ROADS = data as unknown as {
  places: Record<string, [number, number]>
  cameras: Record<string, { at: [number, number]; ambulances: Record<string, Stored>; hospitals: Record<string, Stored> }>
}

/** The point on the road in front of a demo camera. */
export function roadPoint(cameraId: string): LatLon | null {
  const at = ROADS.cameras[cameraId]?.at
  return at ? { lat: at[0], lon: at[1] } : null
}

const route = (r: Stored): RouteResult => ({
  distance_km: r.distance_km,
  duration_min: Math.max(1, Math.round(r.duration_s / 60)),
  duration_s: r.duration_s,
  geometry: r.geometry,
  source: 'osrm',
})

function near<T extends { id: string; lat: number; lon: number }>(
  at: LatLon,
  all: T[],
  kind: 'ambulances' | 'hospitals',
  limit: number,
  estimate: (place: T) => RouteResult,
): (T & { route: RouteResult })[] {
  const camera = Object.values(ROADS.cameras).find((c) => haversineKm(at, { lat: c.at[0], lon: c.at[1] }) < 0.08)
  if (camera)
    return Object.entries(camera[kind])
      .slice(0, limit)
      .map(([id, r]) => ({ ...all.find((p) => p.id === id)!, lat: ROADS.places[id][0], lon: ROADS.places[id][1], route: route(r) }))
  return [...all]
    .sort((a, b) => haversineKm(at, a) - haversineKm(at, b))
    .slice(0, limit)
    .map((p) => ({ ...p, route: estimate(p) }))
}

export const hospitalsNear = (at: LatLon, limit: number): NearestHospital[] =>
  near(at, DEMO_HOSPITALS.filter((h) => h.trauma_centre), 'hospitals', limit, (h) => straightLineRoute(at, h))

export const ambulancesNear = (at: LatLon, limit: number): NearestAmbulance[] =>
  near(at, DEMO_AMBULANCES, 'ambulances', limit, (a) => straightLineRoute(a, at))
