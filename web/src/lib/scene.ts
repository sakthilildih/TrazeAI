/**
 * Simulated CCTV scene geometry.
 * World frame (metres): X across the road (right +), Y along the road away from the camera (+),
 * Z up. India keeps left, so the left carriageway carries traffic away from the camera (+Y)
 * and the right carriageway carries traffic towards it (-Y).
 * A pinhole camera on a roadside pole projects world points to a 1920x1080 frame.
 */
import { homographyFrom4, invert3, type Mat3, type Pt } from './homography.ts'

export const FRAME = { width: 1920, height: 1080 } as const

export interface CameraModel {
  x: number
  y: number
  z: number
  yawDeg: number
  pitchDeg: number
  focal: number
  cx: number
  cy: number
}

/** Camera on a pole at the left footpath, 9.5 m up, turned towards the road. */
export const SIM_CAMERA: CameraModel = {
  x: -9.0,
  y: 0,
  z: 9.5,
  yawDeg: 19,
  pitchDeg: 18,
  focal: 1300,
  cx: 960,
  cy: 540,
}

export const ROAD = {
  laneW: 3.5,
  medianHalf: 0.6,
  /** carriageway edges */
  leftOuter: -7.6,
  leftInner: -0.6,
  rightInner: 0.6,
  rightOuter: 7.6,
  footpathW: 3.0,
  /** zebra crossing (along Y) */
  zebraY0: 16,
  zebraY1: 20,
  /** stop lines */
  stopLeftY: 14.6, // traffic moving +Y stops here
  stopRightY: 21.4, // traffic moving -Y stops here
  /** lane-divider dash cycle */
  dashLen: 3,
  dashCycle: 7.5,
  farY: 420,
  speedLimitKmh: 40,
} as const

/** Lane centre lines. dir +1 = away from camera (left carriageway), -1 = towards (right). */
export const LANES = [
  { id: 'L-kerb', x: -5.85, dir: 1 as const },
  { id: 'L-fast', x: -2.35, dir: 1 as const },
  { id: 'R-fast', x: 2.35, dir: -1 as const },
  { id: 'R-kerb', x: 5.85, dir: -1 as const },
]

/**
 * The public LED board: on a cantilever pole just past the crossing, facing riders who wait at the
 * left stop line. 160 x 48 LEDs, 45 mm apart.
 */
export const BOARD = { x: -4.35, y: 22, z: 7.35, w: 7.2, h: 2.16, tilt: 0.06 } as const

/** True when the board blocks the line of sight from the camera to a point on the road. */
export function behindBoard(cam: CameraModel, X: number, Y: number, Z: number): boolean {
  if (Y <= BOARD.y || cam.y >= BOARD.y) return false
  const t = (BOARD.y - cam.y) / (Y - cam.y)
  const x = cam.x + (X - cam.x) * t
  const z = cam.z + (Z - cam.z) * t
  return Math.abs(x - BOARD.x) < BOARD.w / 2 + 0.2 && Math.abs(z - BOARD.z) < BOARD.h / 2 + 0.2
}

export interface Projected {
  u: number
  v: number
  depth: number
}

interface Basis {
  r: [number, number, number]
  u: [number, number, number]
  f: [number, number, number]
}

const basisCache = new WeakMap<CameraModel, Basis>()

function basis(cam: CameraModel): Basis {
  const hit = basisCache.get(cam)
  if (hit) return hit
  const yaw = (cam.yawDeg * Math.PI) / 180
  const pitch = (cam.pitchDeg * Math.PI) / 180
  const f: [number, number, number] = [
    Math.sin(yaw) * Math.cos(pitch),
    Math.cos(yaw) * Math.cos(pitch),
    -Math.sin(pitch),
  ]
  const r: [number, number, number] = [Math.cos(yaw), -Math.sin(yaw), 0]
  const u: [number, number, number] = [
    r[1] * f[2] - r[2] * f[1],
    r[2] * f[0] - r[0] * f[2],
    r[0] * f[1] - r[1] * f[0],
  ]
  const b = { r, u, f }
  basisCache.set(cam, b)
  return b
}

export function project(cam: CameraModel, X: number, Y: number, Z: number): Projected | null {
  const { r, u, f } = basis(cam)
  const dx = X - cam.x
  const dy = Y - cam.y
  const dz = Z - cam.z
  const zc = dx * f[0] + dy * f[1] + dz * f[2]
  if (zc < 0.3) return null
  const xc = dx * r[0] + dy * r[1] + dz * r[2]
  const yc = dx * u[0] + dy * u[1] + dz * u[2]
  return { u: cam.cx + (cam.focal * xc) / zc, v: cam.cy - (cam.focal * yc) / zc, depth: zc }
}

/** Exact ground-plane homographies for the simulated camera (used for the calibration check). */
export function groundHomographies(cam: CameraModel = SIM_CAMERA): {
  groundToImage: Mat3
  imageToGround: Mat3
} {
  const ground: Pt[] = [
    { x: -6, y: 15 },
    { x: 6, y: 15 },
    { x: 6, y: 60 },
    { x: -6, y: 60 },
  ]
  const image = ground.map((g) => {
    const p = project(cam, g.x, g.y, 0)!
    return { x: p.u, y: p.v }
  })
  const g2i = homographyFrom4(ground, image)!
  const i2g = invert3(g2i)!
  return { groundToImage: g2i, imageToGround: i2g }
}

/** Ground y where a ground point appears at image row v (centre column), for layout decisions. */
export function horizonV(cam: CameraModel = SIM_CAMERA): number {
  return cam.cy - cam.focal * Math.tan((cam.pitchDeg * Math.PI) / 180)
}

/** Four dash starts that make a clean calibration rectangle on the simulated frame. */
export const EXAMPLE_CALIBRATION = {
  // lane-divider dash starts on both carriageways, one dash cycle apart
  ground: [
    { x: -4.1, y: 22.5 },
    { x: 4.1, y: 22.5 },
    { x: 4.1, y: 30 },
    { x: -4.1, y: 30 },
  ],
  widthM: 8.2,
  lengthM: 7.5,
}

export function projectGround(cam: CameraModel, p: Pt): Pt | null {
  const q = project(cam, p.x, p.y, 0)
  return q ? { x: q.u, y: q.v } : null
}
