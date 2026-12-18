/**
 * Demo reference data. Everything here is invented for the demo and named so nothing implies a
 * real deployment: "Demo Camera NN", "Demo Trauma Centre X". Coordinates are in Chennai so the
 * map looks right, but no camera or hospital listed here is real.
 */
import type { Calibration, Camera, DocumentKind, Hospital, VehicleClass, Zone } from '../types'
import { homographyFrom4, rectangleGround, type Pt } from '../../lib/homography'
import { EXAMPLE_CALIBRATION, ROAD, SIM_CAMERA, projectGround } from '../../lib/scene'

export const DEMO_REVIEWER = { name: 'Demo reviewer', role: 'reviewer' as const }
export const DEMO_OPERATOR = { name: 'Demo operator', role: 'operator' as const }
export const ENGINE_ACTOR = 'TRAZEAI engine (demo)'

const g = (x: number, y: number): Pt => projectGround(SIM_CAMERA, { x, y }) ?? { x: 0, y: 0 }
const round1 = (p: Pt): Pt => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 })

/** Demo Camera 01 looks at the simulated junction, so its calibration comes from known geometry. */
export function cam01Calibration(): Calibration {
  const image = EXAMPLE_CALIBRATION.ground.map((p) => round1(g(p.x, p.y))) as Calibration['image_points']
  const ground = rectangleGround(EXAMPLE_CALIBRATION.widthM, EXAMPLE_CALIBRATION.lengthM)
  const H = homographyFrom4(image, ground)!
  return {
    method: 'rectangle',
    image_points: image,
    ground_points: ground,
    homography: H.map((v) => Number(v.toPrecision(8))),
    created_at: '2026-12-10T10:24:00+05:30',
  }
}

export function cam01Zones(): Zone[] {
  const poly = (pts: [number, number][]) => pts.map(([x, y]) => round1(g(x, y)))
  return [
    {
      id: 'zone-crossing-1',
      kind: 'crossing',
      label: 'Zebra crossing',
      points: poly([
        [ROAD.leftOuter, ROAD.zebraY0],
        [ROAD.rightOuter, ROAD.zebraY0],
        [ROAD.rightOuter, ROAD.zebraY1],
        [ROAD.leftOuter, ROAD.zebraY1],
      ]),
    },
    {
      id: 'zone-wait-left',
      kind: 'waiting',
      label: 'Kerb waiting area, near side',
      points: poly([
        [-10.4, ROAD.zebraY0 - 0.4],
        [-7.8, ROAD.zebraY0 - 0.4],
        [-7.8, ROAD.zebraY1 + 0.4],
        [-10.4, ROAD.zebraY1 + 0.4],
      ]),
    },
    {
      id: 'zone-wait-right',
      kind: 'waiting',
      label: 'Kerb waiting area, far side',
      points: poly([
        [7.8, ROAD.zebraY0 - 0.4],
        [10.4, ROAD.zebraY0 - 0.4],
        [10.4, ROAD.zebraY1 + 0.4],
        [7.8, ROAD.zebraY1 + 0.4],
      ]),
    },
    {
      id: 'zone-dir-left',
      kind: 'direction',
      label: 'Left carriageway: away from camera',
      points: poly([
        [-4.1, 26],
        [-4.1, 44],
      ]),
    },
    {
      id: 'zone-dir-right',
      kind: 'direction',
      label: 'Right carriageway: towards camera',
      points: poly([
        [4.1, 44],
        [4.1, 26],
      ]),
    },
  ]
}

export function demoCameras(): Camera[] {
  const base = {
    frame: { width: 1920, height: 1080, fps: 25 },
    speed_limit_kmh: 40,
    zones: [] as Zone[],
    calibration: null as Calibration | null,
  }
  return [
    {
      ...base,
      id: 'cam-01',
      name: 'Demo Camera 01',
      lat: 13.0405,
      lon: 80.2337,
      status: 'online',
      scene: '4-lane divided road, zebra crossing',
      stream: { kind: 'file', label: 'Simulated scene' },
      calibration: cam01Calibration(),
      zones: cam01Zones(),
      led_board_id: 'led-01',
    },
    {
      ...base,
      id: 'cam-02',
      name: 'Demo Camera 02',
      lat: 13.052,
      lon: 80.212,
      status: 'online',
      scene: '6-lane road near a bus stop',
      stream: { kind: 'rtsp', label: 'RTSP (placeholder)' },
      led_board_id: 'led-02',
    },
    {
      ...base,
      id: 'cam-03',
      name: 'Demo Camera 03',
      lat: 13.06,
      lon: 80.242,
      status: 'online',
      scene: 'Signalised T-junction',
      stream: { kind: 'rtsp', label: 'RTSP (placeholder)' },
      speed_limit_kmh: 30,
      led_board_id: null,
    },
    {
      ...base,
      id: 'cam-04',
      name: 'Demo Camera 04',
      lat: 13.004,
      lon: 80.2565,
      status: 'online',
      scene: 'School-zone crossing',
      stream: { kind: 'rtsp', label: 'RTSP (placeholder)' },
      speed_limit_kmh: 25,
      led_board_id: 'led-04',
    },
    {
      ...base,
      id: 'cam-05',
      name: 'Demo Camera 05',
      lat: 13.086,
      lon: 80.21,
      status: 'online',
      scene: 'Roundabout approach',
      stream: { kind: 'file', label: 'MP4 (placeholder)' },
      led_board_id: null,
    },
    {
      ...base,
      id: 'cam-06',
      name: 'Demo Camera 06',
      lat: 13.078,
      lon: 80.261,
      status: 'maintenance',
      scene: 'Arterial with service road',
      stream: { kind: 'rtsp', label: 'RTSP (placeholder)' },
      led_board_id: null,
    },
  ]
}

export const DEMO_HOSPITALS: Hospital[] = [
  { id: 'hosp-a', name: 'Demo Trauma Centre A', lat: 13.056, lon: 80.235, trauma_centre: true },
  { id: 'hosp-b', name: 'Demo Trauma Centre B', lat: 13.03, lon: 80.245, trauma_centre: true },
  { id: 'hosp-c', name: 'Demo Trauma Centre C', lat: 13.07, lon: 80.22, trauma_centre: true },
  { id: 'hosp-d', name: 'Demo Trauma Centre D', lat: 13.001, lon: 80.25, trauma_centre: true },
  { id: 'hosp-e', name: 'Demo Trauma Centre E', lat: 13.082, lon: 80.248, trauma_centre: true },
  { id: 'hosp-f', name: 'Demo Hospital F (no trauma unit)', lat: 13.045, lon: 80.22, trauma_centre: false },
]

/** Examples for the Insurance and FC page. There is no TN 00, so none of these can be a real vehicle. */
export const DEMO_VEHICLES: Record<string, { cls: VehicleClass; expired?: DocumentKind; days: number }> = {
  'TN 00 AB 1234': { cls: 'two_wheeler', expired: 'insurance', days: -88 },
  'TN 00 CK 4410': { cls: 'three_wheeler', expired: 'registration_fitness', days: -46 },
  'TN 00 BX 7781': { cls: 'car', days: 0 },
}

/** Ambulances waiting at invented posts. */
export const DEMO_AMBULANCES = [
  { id: 'amb-1', name: 'Demo Ambulance 1', lat: 13.0498, lon: 80.2462 },
  { id: 'amb-2', name: 'Demo Ambulance 2', lat: 13.0335, lon: 80.2205 },
  { id: 'amb-3', name: 'Demo Ambulance 3', lat: 13.0655, lon: 80.2285 },
  { id: 'amb-4', name: 'Demo Ambulance 4', lat: 13.015, lon: 80.248 },
  { id: 'amb-5', name: 'Demo Ambulance 5', lat: 13.08, lon: 80.222 },
  { id: 'amb-6', name: 'Demo Ambulance 6', lat: 13.0735, lon: 80.252 },
]

/** Riders counted at Demo Camera 01 before the page opened today (demo baseline, ~87%). */
export const CAM01_TODAY_BASELINE = { riders: 1180, helmeted: 1027 }
