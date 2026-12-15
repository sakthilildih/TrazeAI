/**
 * Mesh builder: every road user, house and palm in the junction is modelled in code with the
 * handful of shapes below. No model files are loaded.
 */
import { add, cross, identity, mul, norm, rotation, scaling, spline, sub, times, translation, type M4, type V3 } from './math.ts'

/** What a surface is made of. Stored next to the colour, read by the shader. */
export const MATTE = 0
export const GLOSS = 1
export const EMISSIVE = 2
/** Thin, two-sided, moves in the wind. */
export const LEAF = 3
/** Thin, two-sided, still. */
export const SHEET = 4

export interface MeshData {
  /** position (3 floats), normal (3 floats), colour + material (4 bytes) */
  vertices: ArrayBuffer
  indices: Uint32Array
}

export const STRIDE = 28

export interface Section {
  /** Centre of the cross-section. */
  at: V3
  /** Half sizes of the cross-section. */
  a: number
  b: number
  /** Superellipse exponent: 2 is round, 4 is a soft box. */
  n?: number
}

type Axis = 'x' | 'y' | 'z'
type Cap = 'flat' | 'round' | 'none'

export class MeshBuilder {
  private pos: number[] = []
  private nor: number[] = []
  private col: number[] = []
  private idx: number[] = []
  private m: M4 = identity()
  private stack: M4[] = []
  private cof: number[] = [1, 0, 0, 0, 1, 0, 0, 0, 1]
  private mirrored = false
  private rgba: [number, number, number, number] = [255, 255, 255, 0]

  /* ------------------------------------------------------------- state */

  /** Fixed colour. */
  paint(hex: string, kind: number = MATTE) {
    const v = parseInt(hex.slice(1), 16)
    this.rgba = [(v >> 16) & 255, (v >> 8) & 255, v & 255, kind << 4]
    return this
  }

  /** Colour chosen when the model is drawn: slot 1 to 8. `shade` darkens it for this part. */
  tint(slot: number, kind: number = MATTE, shade = 1) {
    const g = Math.round(255 * Math.pow(shade, 1 / 2.2))
    this.rgba = [g, g, g, (kind << 4) | slot]
    return this
  }

  private apply(t: M4) {
    this.m = mul(this.m, t)
    this.refresh()
  }

  private refresh() {
    const m = this.m
    const x: V3 = [m[0], m[1], m[2]]
    const y: V3 = [m[4], m[5], m[6]]
    const z: V3 = [m[8], m[9], m[10]]
    const c0 = cross(y, z)
    const c1 = cross(z, x)
    const c2 = cross(x, y)
    this.cof = [...c0, ...c1, ...c2]
    this.mirrored = x[0] * c0[0] + x[1] * c0[1] + x[2] * c0[2] < 0
  }

  /** Runs `fn` with a moved, turned or scaled frame, then restores it. */
  at(t: { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; s?: number | V3 }, fn: () => void) {
    this.stack.push(this.m)
    this.apply(translation(t.x ?? 0, t.y ?? 0, t.z ?? 0))
    if (t.rz) this.apply(rotation('z', t.rz))
    if (t.rx) this.apply(rotation('x', t.rx))
    if (t.ry) this.apply(rotation('y', t.ry))
    if (t.s !== undefined) {
      const s = typeof t.s === 'number' ? ([t.s, t.s, t.s] as const) : t.s
      this.apply(scaling(s[0], s[1], s[2]))
    }
    fn()
    this.m = this.stack.pop()!
    this.refresh()
    return this
  }

  /** Runs `fn` twice: as is, and mirrored left to right. */
  both(fn: () => void) {
    this.at({}, fn)
    this.at({ s: [-1, 1, 1] }, fn)
    return this
  }

  private vertex(p: V3, n: V3): number {
    const m = this.m
    const c = this.cof
    this.pos.push(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14])
    const s = this.mirrored ? -1 : 1
    const q = norm([s * (c[0] * n[0] + c[3] * n[1] + c[6] * n[2]), s * (c[1] * n[0] + c[4] * n[1] + c[7] * n[2]), s * (c[2] * n[0] + c[5] * n[1] + c[8] * n[2])])
    this.nor.push(q[0], q[1], q[2])
    this.col.push(...this.rgba)
    return this.pos.length / 3 - 1
  }

  private tri(a: number, b: number, c: number) {
    if (this.mirrored) this.idx.push(a, c, b)
    else this.idx.push(a, b, c)
  }

  /* ------------------------------------------------------------ shapes */

  /** Flat polygon (convex, in order). */
  poly(points: V3[]) {
    const n = norm(cross(sub(points[1], points[0]), sub(points[points.length - 1], points[0])))
    const ids = points.map((p) => this.vertex(p, n))
    for (let i = 1; i < ids.length - 1; i++) this.tri(ids[0], ids[i], ids[i + 1])
    return this
  }

  /** Flat rectangle on the ground, seen from above. */
  ground(x0: number, x1: number, y0: number, y1: number, z = 0) {
    return this.poly([
      [x0, y0, z],
      [x1, y0, z],
      [x1, y1, z],
      [x0, y1, z],
    ])
  }

  /** Hard-edged box given by its centre and full sizes. */
  box(cx: number, cy: number, cz: number, w: number, d: number, h: number) {
    const x0 = cx - w / 2
    const x1 = cx + w / 2
    const y0 = cy - d / 2
    const y1 = cy + d / 2
    const z0 = cz - h / 2
    const z1 = cz + h / 2
    this.poly([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]])
    this.poly([[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]])
    this.poly([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]])
    this.poly([[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]])
    this.poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]])
    this.poly([[x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0]])
    return this
  }

  /** Box with rounded edges. `top` scales the upper face, for tapered cabins and bases. */
  rbox(cx: number, cy: number, cz: number, w: number, d: number, h: number, r = 0.04, seg = 2, top: readonly [number, number] = [1, 1], shift = 0) {
    const rad = Math.min(r, w / 2 - 1e-4, d / 2 - 1e-4, h / 2 - 1e-4)
    const rings: number[][] = []
    const slopeX = ((1 - top[0]) * w) / 2 / h
    const slopeY = ((1 - top[1]) * d) / 2 / h
    const ring = (phi: number, up: boolean) => {
      const c = Math.cos(phi)
      const s = Math.sin(phi)
      const z = (up ? h / 2 - rad : -h / 2 + rad) + rad * s
      const k = (z + h / 2) / h
      const ids: number[] = []
      for (let q = 0; q < 4; q++)
        for (let i = 0; i <= seg; i++) {
          const a = ((q + i / seg) * Math.PI) / 2
          const sx = q === 0 || q === 3 ? 1 : -1
          const sy = q < 2 ? 1 : -1
          const x = (sx * (w / 2 - rad) + rad * c * Math.cos(a)) * (1 + (top[0] - 1) * k)
          const y = (sy * (d / 2 - rad) + rad * c * Math.sin(a)) * (1 + (top[1] - 1) * k) + shift * k
          ids.push(this.vertex([cx + x, cy + y, cz + z], [Math.cos(a) * c, Math.sin(a) * c, s + c * (Math.abs(Math.cos(a)) * slopeX + Math.abs(Math.sin(a)) * slopeY)]))
        }
      rings.push(ids)
    }
    for (let i = 0; i <= seg; i++) ring(-Math.PI / 2 + (i / seg) * (Math.PI / 2), false)
    for (let i = 0; i <= seg; i++) ring((i / seg) * (Math.PI / 2), true)
    const n = rings[0].length
    for (let j = 0; j < rings.length - 1; j++)
      for (let i = 0; i < n; i++) {
        const a = rings[j][i]
        const b = rings[j][(i + 1) % n]
        const c = rings[j + 1][(i + 1) % n]
        const e = rings[j + 1][i]
        this.tri(a, b, c)
        this.tri(a, c, e)
      }
    const first = rings[0]
    const last = rings[rings.length - 1]
    for (let i = 1; i < n - 1; i++) {
      this.tri(first[0], first[i + 1], first[i])
      this.tri(last[0], last[i], last[i + 1])
    }
    return this
  }

  /** Surface from a function of u, v in 0..1 with smooth normals. */
  surface(nu: number, nv: number, f: (u: number, v: number) => V3, opts: { closeU?: boolean; flip?: boolean } = {}) {
    const p: V3[] = []
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(f(i / nu, j / nv))
    const n: [number, number, number][] = p.map(() => [0, 0, 0])
    const w = nu + 1
    const bump = (i: number, v: V3) => {
      n[i][0] += v[0]
      n[i][1] += v[1]
      n[i][2] += v[2]
    }
    const faces: [number, number, number][] = []
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = j * w + i
        const quad = opts.flip ? ([[a, a + w, a + 1], [a + 1, a + w, a + w + 1]] as const) : ([[a, a + 1, a + w], [a + 1, a + w + 1, a + w]] as const)
        for (const [x, y, z] of quad) {
          const fn = cross(sub(p[y], p[x]), sub(p[z], p[x]))
          if (Math.hypot(fn[0], fn[1], fn[2]) < 1e-10) continue
          bump(x, fn)
          bump(y, fn)
          bump(z, fn)
          faces.push([x, y, z])
        }
      }
    if (opts.closeU)
      for (let j = 0; j <= nv; j++) {
        const a = n[j * w]
        const b = n[j * w + nu]
        const s: [number, number, number] = [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
        n[j * w] = s
        n[j * w + nu] = [...s]
      }
    const ids = p.map((q, i) => this.vertex(q, norm(n[i])))
    for (const [a, b, c] of faces) this.tri(ids[a], ids[b], ids[c])
    return this
  }

  /** Part of an ellipsoid. Azimuth 0 faces +Y; elevation 90 is the top. Degrees. */
  ellipsoid(c: V3, r: V3, opts: { az?: [number, number]; el?: [number, number] | ((azDeg: number) => [number, number]); nu?: number; nv?: number } = {}) {
    const [a0, a1] = opts.az ?? [-180, 180]
    const rangeEl = typeof opts.el === 'function' ? opts.el : () => (opts.el as [number, number] | undefined) ?? [-90, 90]
    return this.surface(
      opts.nu ?? 18,
      opts.nv ?? 12,
      (u, v) => {
        const az = a0 + (a1 - a0) * u
        const [e0, e1] = rangeEl(az)
        const el = ((e0 + (e1 - e0) * v) * Math.PI) / 180
        const a = (az * Math.PI) / 180
        return [c[0] + r[0] * Math.sin(a) * Math.cos(el), c[1] + r[1] * Math.cos(a) * Math.cos(el), c[2] + r[2] * Math.sin(el)]
      },
      { closeU: a1 - a0 >= 360, flip: true },
    )
  }

  /** Skin stretched over cross-sections along an axis: scooter bodies, torsos, car shells. */
  loft(axis: Axis, input: Section[], opts: { seg?: number; sub?: number; caps?: [Cap, Cap] } = {}) {
    const seg = opts.seg ?? 16
    const steps = opts.sub ?? 3
    const list: Required<Section>[] = []
    const full = input.map((s) => ({ ...s, n: s.n ?? 2 }))
    for (let i = 0; i < full.length - 1; i++) {
      const p0 = full[Math.max(0, i - 1)]
      const p1 = full[i]
      const p2 = full[i + 1]
      const p3 = full[Math.min(full.length - 1, i + 2)]
      for (let k = 0; k < steps; k++) {
        const t = k / steps
        const size = spline([p0.a, p0.b, p0.n], [p1.a, p1.b, p1.n], [p2.a, p2.b, p2.n], [p3.a, p3.b, p3.n], t)
        list.push({ at: spline(p0.at, p1.at, p2.at, p3.at, t), a: Math.max(1e-3, size[0]), b: Math.max(1e-3, size[1]), n: size[2] })
      }
    }
    list.push(full[full.length - 1])
    const [c0, c1] = opts.caps ?? ['round', 'round']
    const dome = (s: Required<Section>, dir: 1 | -1): Required<Section>[] => {
      const depth = Math.min(s.a, s.b) * 0.7
      return [0.5, 0.85, 1].map((k) => {
        const q = Math.sqrt(Math.max(0, 1 - k * k))
        const o: V3 = axis === 'x' ? [dir * depth * k, 0, 0] : axis === 'y' ? [0, dir * depth * k, 0] : [0, 0, dir * depth * k]
        return { at: add(s.at, o), a: Math.max(1e-4, s.a * q), b: Math.max(1e-4, s.b * q), n: s.n }
      })
    }
    const start = list[0]
    const end = list[list.length - 1]
    const dir: 1 | -1 = end.at[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] >= start.at[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] ? 1 : -1
    if (c0 === 'round') list.unshift(...dome(start, dir === 1 ? -1 : 1).reverse())
    if (c1 === 'round') list.push(...dome(end, dir))
    const point = (s: Required<Section>, u: number): V3 => {
      const th = u * Math.PI * 2
      const c = Math.cos(th)
      const si = Math.sin(th)
      const e = 2 / s.n
      const p = Math.sign(c) * Math.pow(Math.abs(c), e) * s.a
      const q = Math.sign(si) * Math.pow(Math.abs(si), e) * s.b
      if (axis === 'x') return [s.at[0], s.at[1] + p, s.at[2] + q]
      if (axis === 'y') return [s.at[0] + p, s.at[1], s.at[2] + q]
      return [s.at[0] + p, s.at[1] + q, s.at[2]]
    }
    const nv = list.length - 1
    // outward winding depends on the axis handedness and the direction of travel
    const flip = (axis === 'y') !== (dir === -1)
    this.surface(seg, nv, (u, v) => point(list[Math.round(v * nv)], u), { closeU: true, flip })
    const flat = (s: Required<Section>, outward: 1 | -1) => {
      const ring = Array.from({ length: seg }, (_, i) => point(s, i / seg))
      const forward = outward === 1 ? axis !== 'y' : axis === 'y'
      this.poly(forward ? ring : ring.reverse())
    }
    if (c0 === 'flat') flat(start, dir === 1 ? -1 : 1)
    if (c1 === 'flat') flat(end, dir)
    return this
  }

  /** Round tube along a path, with rounded ends: arms, legs, poles, handlebars, palm trunks. */
  tube(path: V3[], radius: number | number[], opts: { seg?: number; sub?: number; caps?: boolean } = {}) {
    const seg = opts.seg ?? 8
    const steps = opts.sub ?? 4
    const rad = (i: number) => (typeof radius === 'number' ? radius : radius[Math.min(i, radius.length - 1)])
    const pts: V3[] = []
    const rs: number[] = []
    for (let i = 0; i < path.length - 1; i++)
      for (let k = 0; k < steps; k++) {
        const t = k / steps
        pts.push(spline(path[Math.max(0, i - 1)], path[i], path[i + 1], path[Math.min(path.length - 1, i + 2)], t))
        rs.push(rad(i) + (rad(i + 1) - rad(i)) * t)
      }
    pts.push(path[path.length - 1])
    rs.push(rad(path.length - 1))
    const dirs = pts.map((_, i) => norm(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)])))
    if (opts.caps !== false) {
      const round = (p: V3, d: V3, r: number, sgn: number) =>
        [0.5, 0.87, 1].map((k) => ({ p: add(p, times(d, sgn * r * k)), r: Math.max(1e-4, r * Math.sqrt(Math.max(0, 1 - k * k))) }))
      const a = round(pts[0], dirs[0], rs[0], -1).reverse()
      const b = round(pts[pts.length - 1], dirs[dirs.length - 1], rs[rs.length - 1], 1)
      pts.unshift(...a.map((x) => x.p))
      rs.unshift(...a.map((x) => x.r))
      dirs.unshift(...a.map(() => dirs[0]))
      pts.push(...b.map((x) => x.p))
      rs.push(...b.map((x) => x.r))
      dirs.push(...b.map(() => dirs[dirs.length - 1]))
    }
    // carry one frame along the path so the tube does not twist
    let side = norm(cross(dirs[0], Math.abs(dirs[0][2]) > 0.9 ? [0, 1, 0] : [0, 0, 1]))
    const frames = dirs.map((d) => {
      side = norm(sub(side, times(d, side[0] * d[0] + side[1] * d[1] + side[2] * d[2])))
      return { s: side, t: cross(side, d) }
    })
    const nv = pts.length - 1
    return this.surface(
      seg,
      nv,
      (u, v) => {
        const i = Math.round(v * nv)
        const a = u * Math.PI * 2
        const fr = frames[i]
        return add(pts[i], add(times(fr.s, rs[i] * Math.cos(a)), times(fr.t, rs[i] * Math.sin(a))))
      },
      { closeU: true, flip: true },
    )
  }

  /** Straight cylinder or cone with flat ends. */
  cylinder(a: V3, b: V3, r0: number, r1 = r0, seg = 14) {
    const d = norm(sub(b, a))
    const s = norm(cross(d, Math.abs(d[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1]))
    const t = cross(s, d)
    const at = (c: V3, r: number, u: number): V3 => {
      const th = u * Math.PI * 2
      return add(c, add(times(s, r * Math.cos(th)), times(t, r * Math.sin(th))))
    }
    this.surface(seg, 1, (u, v) => (v < 0.5 ? at(a, r0, u) : at(b, r1, u)), { closeU: true, flip: true })
    if (r0 > 1e-3) this.poly(Array.from({ length: seg }, (_, i) => at(a, r0, i / seg)))
    if (r1 > 1e-3) this.poly(Array.from({ length: seg }, (_, i) => at(b, r1, 1 - i / seg)))
    return this
  }

  /** Tyre and rim in the YZ plane (a wheel that rolls along Y). */
  wheel(c: V3, r: number, width: number, rim = '#c3c8cf') {
    const t = r * 0.3
    const keep = this.rgba
    this.paint('#24262c')
    this.surface(
      22,
      8,
      (u, v) => {
        const a = u * Math.PI * 2
        const b = v * Math.PI * 2
        const e = (k: number) => Math.sign(k) * Math.pow(Math.abs(k), 0.6)
        const rr = r - t / 2 + (t / 2) * e(Math.cos(b))
        return [c[0] + (width / 2) * e(Math.sin(b)), c[1] + rr * Math.cos(a), c[2] + rr * Math.sin(a)]
      },
      { closeU: true },
    )
    this.paint(rim, GLOSS)
    this.cylinder([c[0] - width * 0.3, c[1], c[2]], [c[0] + width * 0.3, c[1], c[2]], r - t * 0.85, r - t * 0.85, 18)
    this.paint('#4a4e57')
    this.cylinder([c[0] - width * 0.42, c[1], c[2]], [c[0] + width * 0.42, c[1], c[2]], r * 0.22, r * 0.22, 10)
    this.rgba = keep
    return this
  }

  /* ------------------------------------------------------------- output */

  get triangles() {
    return this.idx.length / 3
  }

  build(): MeshData {
    const count = this.pos.length / 3
    const buf = new ArrayBuffer(count * STRIDE)
    const f = new Float32Array(buf)
    const b = new Uint8Array(buf)
    for (let i = 0; i < count; i++) {
      const o = (i * STRIDE) / 4
      f[o] = this.pos[i * 3]
      f[o + 1] = this.pos[i * 3 + 1]
      f[o + 2] = this.pos[i * 3 + 2]
      f[o + 3] = this.nor[i * 3]
      f[o + 4] = this.nor[i * 3 + 1]
      f[o + 5] = this.nor[i * 3 + 2]
      b.set(this.col.slice(i * 4, i * 4 + 4), i * STRIDE + 24)
    }
    return { vertices: buf, indices: new Uint32Array(this.idx) }
  }
}
