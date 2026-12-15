/**
 * Planar homography maths for camera calibration (PRD F0).
 * The operator clicks four road points (image px) and enters the real distances; we solve
 * the 3x3 homography H that maps image pixels to ground metres with the normalised DLT
 * (Hartley & Zisserman, ch. 4). With exactly four points the system is square, so we solve
 * the 8x8 linear system directly after normalising both point sets for conditioning.
 */

export interface Pt {
  x: number
  y: number
}

/** Row-major 3x3 matrix. */
export type Mat3 = [number, number, number, number, number, number, number, number, number]

export function applyH(H: Mat3 | number[], p: Pt): Pt | null {
  const w = H[6] * p.x + H[7] * p.y + H[8]
  if (Math.abs(w) < 1e-12) return null
  return {
    x: (H[0] * p.x + H[1] * p.y + H[2]) / w,
    y: (H[3] * p.x + H[4] * p.y + H[5]) / w,
  }
}

/** Like applyH but also returns the homogeneous w, so callers can reject points behind the horizon. */
export function applyHw(H: Mat3 | number[], p: Pt): { x: number; y: number; w: number } {
  const w = H[6] * p.x + H[7] * p.y + H[8]
  return {
    x: (H[0] * p.x + H[1] * p.y + H[2]) / w,
    y: (H[3] * p.x + H[4] * p.y + H[5]) / w,
    w,
  }
}

export function multiply(A: Mat3 | number[], B: Mat3 | number[]): Mat3 {
  const r = new Array(9).fill(0) as Mat3
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      r[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]
  return r
}

export function invert3(m: Mat3 | number[]): Mat3 | null {
  const [a, b, c, d, e, f, g, h, i] = m
  const A = e * i - f * h
  const B = -(d * i - f * g)
  const C = d * h - e * g
  const det = a * A + b * B + c * C
  if (Math.abs(det) < 1e-14) return null
  const inv: Mat3 = [
    A / det,
    -(b * i - c * h) / det,
    (b * f - c * e) / det,
    B / det,
    (a * i - c * g) / det,
    -(a * f - c * d) / det,
    C / det,
    -(a * h - b * g) / det,
    (a * e - b * d) / det,
  ]
  return inv
}

/** Scale so the last element is 1 (conventional display form). */
export function normaliseH(H: Mat3): Mat3 {
  const s = Math.abs(H[8]) > 1e-12 ? H[8] : 1
  return H.map((v) => v / s) as Mat3
}

/** Similarity transform that moves the centroid to 0 and the mean distance to sqrt(2). */
function normaliser(pts: Pt[]): Mat3 {
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length
  const meanDist =
    pts.reduce((s, p) => s + Math.hypot(p.x - cx, p.y - cy), 0) / pts.length || 1
  const s = Math.SQRT2 / meanDist
  return [s, 0, -s * cx, 0, s, -s * cy, 0, 0, 1]
}

/** Gaussian elimination with partial pivoting. Returns null if singular. */
export function solveLinear(A: number[][], b: number[]): number[] | null {
  const n = b.length
  const M = A.map((row, i) => [...row, b[i]])
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r
    if (Math.abs(M[pivot][col]) < 1e-12) return null
    ;[M[col], M[pivot]] = [M[pivot], M[col]]
    for (let r = col + 1; r < n; r++) {
      const f = M[r][col] / M[col][col]
      for (let k = col; k <= n; k++) M[r][k] -= f * M[col][k]
    }
  }
  const x = new Array(n).fill(0)
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n]
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k]
    x[r] = s / M[r][r]
  }
  return x
}

function cross(o: Pt, a: Pt, b: Pt) {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
}

export type QuadProblem = 'collinear' | 'self_intersecting' | null

/** Checks the clicked quadrilateral: no three points collinear, and edges A-B-C-D-A don't cross. */
export function checkQuad(p: Pt[]): QuadProblem {
  if (p.length !== 4) return null
  const area =
    Math.abs(
      p.reduce((s, q, i) => {
        const r = p[(i + 1) % 4]
        return s + (q.x * r.y - r.x * q.y)
      }, 0),
    ) / 2
  for (let i = 0; i < 4; i++) {
    const a = p[i]
    const b = p[(i + 1) % 4]
    const c = p[(i + 2) % 4]
    if (Math.abs(cross(a, b, c)) < 1e-6 * Math.max(1, area)) return 'collinear'
  }
  const signs = [0, 1, 2, 3].map((i) => Math.sign(cross(p[i], p[(i + 1) % 4], p[(i + 2) % 4])))
  if (!signs.every((s) => s === signs[0])) return 'self_intersecting'
  return null
}

/**
 * Homography from four (or more, least-squares not supported here) correspondences src -> dst.
 * Returns null for degenerate input.
 */
export function homographyFrom4(src: Pt[], dst: Pt[]): Mat3 | null {
  if (src.length !== 4 || dst.length !== 4) return null
  const Ts = normaliser(src)
  const Td = normaliser(dst)
  const s = src.map((p) => applyH(Ts, p)!)
  const d = dst.map((p) => applyH(Td, p)!)
  const A: number[][] = []
  const b: number[] = []
  for (let i = 0; i < 4; i++) {
    const { x, y } = s[i]
    const { x: X, y: Y } = d[i]
    A.push([x, y, 1, 0, 0, 0, -x * X, -y * X])
    b.push(X)
    A.push([0, 0, 0, x, y, 1, -x * Y, -y * Y])
    b.push(Y)
  }
  const h = solveLinear(A, b)
  if (!h || h.some((v) => !Number.isFinite(v))) return null
  const Hn: Mat3 = [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1]
  const TdInv = invert3(Td)
  if (!TdInv) return null
  // Denormalise: H = Td^-1 * Hn * Ts
  return normaliseH(multiply(multiply(TdInv, Hn), Ts))
}

/** Ground rectangle for the "rectangle" calibration method: A=(0,0), B=(w,0), C=(w,l), D=(0,l). */
export function rectangleGround(widthM: number, lengthM: number): [Pt, Pt, Pt, Pt] {
  return [
    { x: 0, y: 0 },
    { x: widthM, y: 0 },
    { x: widthM, y: lengthM },
    { x: 0, y: lengthM },
  ]
}

export function distance(a: Pt, b: Pt) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/** Ground distance between two image points via H (image -> ground). */
export function groundDistance(H: Mat3 | number[], a: Pt, b: Pt): number | null {
  const ga = applyH(H, a)
  const gb = applyH(H, b)
  if (!ga || !gb) return null
  return distance(ga, gb)
}
