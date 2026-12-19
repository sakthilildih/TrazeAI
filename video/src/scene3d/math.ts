/**
 * Small matrix helpers for the 3D junction. World frame in metres, same as lib/scene.ts:
 * X across the road, Y along it, Z up. Matrices are column-major Float32Arrays, as WebGL wants.
 */
import type { CameraModel } from '../../../web/src/lib/scene.ts'

export type V3 = readonly [number, number, number]
export type M4 = Float32Array

export function identity(): M4 {
  const m = new Float32Array(16)
  m[0] = m[5] = m[10] = m[15] = 1
  return m
}

/** out = a * b */
export function mul(a: M4, b: M4, out: M4 = new Float32Array(16)): M4 {
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]
      out[c * 4 + r] = s
    }
  return out
}

export function translation(x: number, y: number, z: number): M4 {
  const m = identity()
  m[12] = x
  m[13] = y
  m[14] = z
  return m
}

export function scaling(x: number, y: number, z: number): M4 {
  const m = identity()
  m[0] = x
  m[5] = y
  m[10] = z
  return m
}

export function rotation(axis: 'x' | 'y' | 'z', rad: number): M4 {
  const m = identity()
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  if (axis === 'x') {
    m[5] = c
    m[6] = s
    m[9] = -s
    m[10] = c
  } else if (axis === 'y') {
    m[0] = c
    m[2] = -s
    m[8] = s
    m[10] = c
  } else {
    m[0] = c
    m[1] = s
    m[4] = -s
    m[5] = c
  }
  return m
}

/**
 * Places a model on the road. `heading` follows the simulation: 0 faces +Y, and the model turns
 * clockwise seen from above. `roll` leans it about its own forward axis.
 */
export function place(x: number, y: number, z: number, heading = 0, roll = 0, scale = 1): M4 {
  let m = translation(x, y, z)
  if (heading) m = mul(m, rotation('z', -heading))
  if (roll) m = mul(m, rotation('y', roll))
  if (scale !== 1) m = mul(m, scaling(scale, scale, scale))
  return m
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
export const smooth = (t: number) => {
  const k = clamp(t)
  return k * k * (3 - 2 * k)
}
/** Progress of t through [a, b], clamped to 0..1. */
export const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a))

export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const times = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
export const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]

/** Catmull-Rom through p1..p2. */
export function spline(p0: V3, p1: V3, p2: V3, p3: V3, t: number): V3 {
  const f = (a: number, b: number, c: number, d: number) =>
    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
  return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1]), f(p0[2], p1[2], p2[2], p3[2])]
}

/* --------------------------------------------------------------- cameras */

/** How a camera's virtual frame lands on the canvas: canvas px = offset + frame px * scale. */
export interface Fit {
  s: number
  ox: number
  oy: number
}

/** Covers the canvas with a 1920x1080 frame, like CSS object-fit: cover. fx, fy place the crop. */
export function coverFit(w: number, h: number, fx = 0.5, fy = 0.5): Fit {
  const s = Math.max(w / 1920, h / 1080)
  return { s, ox: (w - 1920 * s) * fx, oy: (h - 1080 * s) * fy }
}

/** A pinhole camera at `from` looking at `to`, without roll. */
export function lookAt(from: V3, to: V3, focal: number, cx: number, cy: number): CameraModel {
  const d = norm(sub(to, from))
  return {
    x: from[0],
    y: from[1],
    z: from[2],
    yawDeg: (Math.atan2(d[0], d[1]) * 180) / Math.PI,
    pitchDeg: (-Math.asin(d[2]) * 180) / Math.PI,
    focal,
    cx,
    cy,
  }
}

/** View-projection matrix that matches project() in lib/scene.ts pixel for pixel. */
export function viewProjection(cam: CameraModel, fit: Fit, w: number, h: number, near = 0.25, far = 900): M4 {
  const yaw = (cam.yawDeg * Math.PI) / 180
  const pitch = (cam.pitchDeg * Math.PI) / 180
  const f: V3 = [Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch), -Math.sin(pitch)]
  const r: V3 = [Math.cos(yaw), -Math.sin(yaw), 0]
  const u = cross(r, f)
  const eye: V3 = [cam.x, cam.y, cam.z]
  const view = new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, eye), -dot(u, eye), dot(f, eye), 1])
  const fl = cam.focal * fit.s
  const cx = fit.ox + cam.cx * fit.s
  const cy = fit.oy + cam.cy * fit.s
  const proj = new Float32Array(16)
  proj[0] = (2 * fl) / w
  proj[5] = (2 * fl) / h
  proj[8] = 1 - (2 * cx) / w
  proj[9] = (2 * cy) / h - 1
  proj[10] = -(far + near) / (far - near)
  proj[11] = -1
  proj[14] = (-2 * far * near) / (far - near)
  return mul(proj, view)
}

/** Orthographic light matrix: looks along -sun at `centre`, covering `half` metres each way. */
export function lightMatrix(sun: V3, centre: V3, half: number, depth: number, texels: number): M4 {
  const f = times(norm(sun), -1)
  const r = norm(cross(f, [0, 0, 1]))
  const u = cross(r, f)
  // snap to whole shadow texels so edges do not crawl when the centre moves
  const step = (2 * half) / texels
  const cr = Math.round(dot(centre, r) / step) * step
  const cu = Math.round(dot(centre, u) / step) * step
  const cf = dot(centre, f)
  const view = new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -cr, -cu, cf, 1])
  const proj = scaling(1 / half, 1 / half, -1 / depth)
  return mul(proj, view)
}

export function hexToLinear(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  const f = (v: number) => Math.pow(v / 255, 2.2)
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)]
}
