/**
 * Draws the street with WebGL2: one shadow map, one pass, no libraries. The camera is the same
 * pinhole model as lib/scene.ts, so anything projected on the page lands on the right pixel.
 */
import { BOARD, type CameraModel } from '../../../web/src/lib/scene'
import { LED_COLS, LED_ROWS, ledKey, paintLed, type LedContent } from '../../../web/src/components/led/matrix'
import { ATLAS, CELLS, paintAtlas } from './atlas.ts'
import { cross, hexToLinear, identity, lightMatrix, mix3, norm, sub, translation, rotation, mul, viewProjection, type M4, type V3 } from './math.ts'
import { STRIDE, type MeshData } from './mesh.ts'
import { model, type ModelName } from './models.ts'
import { BLOB_FS, BLOB_VS, DECAL_FS, DECAL_VS, LED_FS, LED_VS, MAIN_FS, MAIN_VS, SHADOW_FS, SHADOW_VS, SKY_FS, SKY_VS } from './shaders.ts'
import { buildWorld, type Decal, type World } from './world.ts'

/* -------------------------------------------------------------------- looks */

export interface Look {
  skyTop: V3
  skyLow: V3
  /** Haze per metre. */
  fogK: number
  sunCol: V3
  ambUp: V3
  ambDn: V3
  refl: V3
}

/** Marigold sky and cool shade: the poster on the front page. */
export const POSTER: Look = {
  skyTop: hexToLinear('#ffc629'),
  skyLow: hexToLinear('#ffe394'),
  fogK: 0.0036,
  sunCol: [0.98, 0.88, 0.68],
  ambUp: [0.36, 0.4, 0.52],
  ambDn: [0.26, 0.21, 0.18],
  refl: [0.9, 0.75, 0.45],
}

/** Plain daylight, the way a traffic camera sees it. */
export const DAYLIGHT: Look = {
  skyTop: hexToLinear('#b9d6ea'),
  skyLow: hexToLinear('#e6eef2'),
  fogK: 0.0034,
  sunCol: [0.94, 0.87, 0.72],
  ambUp: [0.36, 0.41, 0.5],
  ambDn: [0.23, 0.21, 0.19],
  refl: [0.7, 0.8, 0.9],
}

export function mixLook(a: Look, b: Look, t: number): Look {
  if (t <= 0) return a
  if (t >= 1) return b
  return {
    skyTop: mix3(a.skyTop, b.skyTop, t),
    skyLow: mix3(a.skyLow, b.skyLow, t),
    fogK: a.fogK + (b.fogK - a.fogK) * t,
    sunCol: mix3(a.sunCol, b.sunCol, t),
    ambUp: mix3(a.ambUp, b.ambUp, t),
    ambDn: mix3(a.ambDn, b.ambDn, t),
    refl: mix3(a.refl, b.refl, t),
  }
}

/** Direction to the sun: behind the rider's left shoulder, mid-morning. */
const SUN: V3 = norm([-0.52, -0.5, 0.78])

/* -------------------------------------------------------------------- scene */

export interface Actor {
  model: ModelName
  m: M4
  /** Eight linear colours, one per tint slot. */
  tint: Float32Array
}

export interface Contact {
  m: M4
  alpha: number
}

export interface Shot {
  /** Focal length and centre in CSS pixels of the output. */
  cam: CameraModel
  width: number
  height: number
  dpr: number
  time: number
  look: Look
  /** Where shadows are drawn, and how far around it. */
  focus: V3
  reach: number
  actors: Actor[]
  contacts: Contact[]
}

const PLATE_SLOT = 'plateHero'
/** Number plate on the back of the featured scooter, in the scooter's own frame. */
const PLATE: Decal['corners'] = [
  [-0.105, -0.945, 0.4],
  [0.105, -0.945, 0.4],
  [0.105, -0.945, 0.55],
  [-0.105, -0.945, 0.55],
]

interface Prog {
  p: WebGLProgram
  u: Record<string, WebGLUniformLocation | null>
}

interface Gpu {
  vao: WebGLVertexArrayObject
  count: number
  buffers: WebGLBuffer[]
}

let worldCache: World | null = null
/** The street, built once per page. About 0.15 s of work, so callers may want to wait for idle. */
export function street(): World {
  worldCache ??= buildWorld()
  return worldCache
}

const SHADOW = 2048

export class StreetRenderer {
  private gl: WebGL2RenderingContext
  private main: Prog
  private depth: Prog
  private sky: Prog
  private blob: Prog
  private decal: Prog
  private led: Prog
  private models = new Map<ModelName, Gpu>()
  private ground: Gpu
  private markings: Gpu
  private chunks: (Gpu & { y0: number; y1: number })[]
  private decals: Gpu
  private plate: Gpu
  private ledQuad: Gpu
  private blobQuad: Gpu
  private emptyVao: WebGLVertexArrayObject
  private shadowTex: WebGLTexture
  private shadowFbo: WebGLFramebuffer
  private atlasTex: WebGLTexture
  private ledTex: WebGLTexture
  private ledNow: HTMLCanvasElement
  private ledPrev: HTMLCanvasElement
  private ledNext: HTMLCanvasElement
  private ledKeyNow = ''
  private ledT0 = -1
  private atlasCanvas: HTMLCanvasElement
  private tmp = new Float32Array(24)
  /** What is on screen now, so that taking a still can put it back. */
  private live: { shot: Shot; plateAt: M4 | null; W: number; H: number } | null = null
  lost = false

  static supported(): boolean {
    try {
      const gl = document.createElement('canvas').getContext('webgl2')
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
      return gl !== null
    } catch {
      return false
    }
  }

  readonly canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement, plate = 'TN 74 •• 3597') {
    this.canvas = canvas
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('WebGL2 is not available')
    this.gl = gl
    canvas.addEventListener('webglcontextlost', this.onLost)

    this.main = this.program(MAIN_VS, MAIN_FS)
    this.depth = this.program(SHADOW_VS, SHADOW_FS)
    this.sky = this.program(SKY_VS, SKY_FS)
    this.blob = this.program(BLOB_VS, BLOB_FS)
    this.decal = this.program(DECAL_VS, DECAL_FS)
    this.led = this.program(LED_VS, LED_FS)

    const w = street()
    this.ground = this.upload(w.ground)
    this.markings = this.upload(w.markings)
    this.chunks = w.chunks.map((c) => ({ ...this.upload(c.mesh), y0: c.y0, y1: c.y1 }))
    this.decals = this.uploadDecals(w.decals)
    this.plate = this.uploadDecals([{ art: PLATE_SLOT, corners: PLATE }])
    this.ledQuad = this.uploadQuad(BOARD.w, BOARD.h)
    this.blobQuad = this.uploadFlat()
    this.emptyVao = gl.createVertexArray()!

    // shadow map
    this.shadowTex = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL)
    this.shadowFbo = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0)
    gl.drawBuffers([gl.NONE])
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)

    // printed signs
    this.atlasCanvas = document.createElement('canvas')
    this.atlasTex = gl.createTexture()!
    this.setPlate(plate)

    // LED board
    const led = () => {
      const c = document.createElement('canvas')
      c.width = LED_COLS
      c.height = LED_ROWS
      const g = c.getContext('2d')!
      g.fillStyle = '#000'
      g.fillRect(0, 0, LED_COLS, LED_ROWS)
      return c
    }
    this.ledNow = led()
    this.ledPrev = led()
    this.ledNext = led()
    this.ledTex = gl.createTexture()!
    this.uploadLed()
  }

  private onLost = (e: Event) => {
    e.preventDefault()
    this.lost = true
  }

  /* ---------------------------------------------------------------- uploads */

  private program(vs: string, fs: string): Prog {
    const gl = this.gl
    const p = gl.createProgram()!
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'Shader error')
      gl.attachShader(p, s)
      gl.deleteShader(s)
    }
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) ?? 'Link error')
    const u: Prog['u'] = {}
    const n = (gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number) ?? 0
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(p, i)!.name.replace('[0]', '')
      u[name] = gl.getUniformLocation(p, name)
    }
    return { p, u }
  }

  private upload(m: MeshData): Gpu {
    const gl = this.gl
    const vao = gl.createVertexArray()!
    const vb = gl.createBuffer()!
    const ib = gl.createBuffer()!
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, vb)
    gl.bufferData(gl.ARRAY_BUFFER, m.vertices, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE, 0)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, STRIDE, 12)
    gl.enableVertexAttribArray(2)
    gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, STRIDE, 24)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.indices, gl.STATIC_DRAW)
    gl.bindVertexArray(null)
    return { vao, count: m.indices.length, buffers: [vb, ib] }
  }

  private uploadTextured(data: number[], idx: number[]): Gpu {
    const gl = this.gl
    const vao = gl.createVertexArray()!
    const vb = gl.createBuffer()!
    const ib = gl.createBuffer()!
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, vb)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW)
    for (const [loc, size, off] of [[0, 3, 0], [1, 3, 12], [2, 2, 24]] as const) {
      gl.enableVertexAttribArray(loc)
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 32, off)
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW)
    gl.bindVertexArray(null)
    return { vao, count: idx.length, buffers: [vb, ib] }
  }

  private uploadDecals(list: Decal[]): Gpu {
    const data: number[] = []
    const idx: number[] = []
    for (const d of list) {
      const [x, y, w, h] = CELLS[d.art]
      const n = norm(cross(sub(d.corners[1], d.corners[0]), sub(d.corners[3], d.corners[0])))
      const base = data.length / 8
      const pad = 2
      const uv: [number, number][] = [[x + pad, y + h - pad], [x + w - pad, y + h - pad], [x + w - pad, y + pad], [x + pad, y + pad]]
      d.corners.forEach((c, i) => data.push(c[0], c[1], c[2], n[0], n[1], n[2], uv[i][0] / ATLAS, uv[i][1] / ATLAS))
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
    return this.uploadTextured(data, idx)
  }

  /** Upright rectangle facing -y, for the LED face. */
  private uploadQuad(w: number, h: number): Gpu {
    const x = w / 2
    const z = h / 2
    const v = (a: number, c: number, u: number, t: number) => [a, 0, c, 0, -1, 0, u, t]
    return this.uploadTextured([...v(-x, -z, 0, 1), ...v(x, -z, 1, 1), ...v(x, z, 1, 0), ...v(-x, z, 0, 0)], [0, 1, 2, 0, 2, 3])
  }

  private uploadFlat(): Gpu {
    const gl = this.gl
    const vao = gl.createVertexArray()!
    const vb = gl.createBuffer()!
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, vb)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(null)
    return { vao, count: 4, buffers: [vb] }
  }

  private gpu(name: ModelName): Gpu {
    let g = this.models.get(name)
    if (!g) {
      g = this.upload(model(name))
      this.models.set(name, g)
    }
    return g
  }

  /** Reprints signs and the featured number plate (also call once web fonts have loaded). */
  setPlate(plate: string) {
    const gl = this.gl
    paintAtlas(this.atlasCanvas, plate)
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, this.atlasCanvas)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    const ext = gl.getExtension('EXT_texture_filter_anisotropic')
    if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 8)
  }

  /* -------------------------------------------------------------- LED board */

  /** Changes the message. It wipes across the board unless `instant`. */
  setLed(content: LedContent, now: number, instant = false) {
    const key = ledKey(content)
    if (key === this.ledKeyNow && !content.photo) return
    const same = key === this.ledKeyNow
    this.ledKeyNow = key
    this.ledPrev.getContext('2d')!.drawImage(this.ledNow, 0, 0)
    paintLed(this.ledNext.getContext('2d')!, content)
    if (instant || same) {
      this.ledNow.getContext('2d')!.drawImage(this.ledNext, 0, 0)
      this.ledT0 = -1
      this.uploadLed()
    } else this.ledT0 = now
  }

  private uploadLed() {
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_2D, this.ledTex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, this.ledNow)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }

  private stepLed(now: number) {
    if (this.ledT0 < 0) return
    const t = Math.min(1, (now - this.ledT0) / 0.42)
    const cut = Math.round(t * LED_COLS)
    const g = this.ledNow.getContext('2d')!
    g.drawImage(this.ledPrev, 0, 0)
    if (cut > 0) g.drawImage(this.ledNext, 0, 0, cut, LED_ROWS, 0, 0, cut, LED_ROWS)
    if (cut < LED_COLS) {
      g.fillStyle = 'rgba(255,255,255,0.9)'
      g.fillRect(cut, 0, 1, LED_ROWS)
    }
    this.uploadLed()
    if (t >= 1) this.ledT0 = -1
  }

  /* ------------------------------------------------------------------- draw */

  /** Draws a frame. `plateAt` is the featured scooter's matrix, if its number plate should show. */
  draw(shot: Shot, plateAt: M4 | null = null) {
    if (this.lost || this.gl.isContextLost()) return
    const W = Math.max(1, Math.round(shot.width * shot.dpr))
    const H = Math.max(1, Math.round(shot.height * shot.dpr))
    this.size(W, H)
    this.stepLed(shot.time)
    this.render(shot, W, H, plateAt)
    this.live = { shot: { ...shot, actors: shot.actors.slice(), contacts: shot.contacts.slice() }, plateAt, W, H }
  }

  private size(W: number, H: number) {
    if (this.canvas.width !== W) this.canvas.width = W
    if (this.canvas.height !== H) this.canvas.height = H
  }

  /** Takes a still at the size of `out`. A live view on the same canvas is put back afterwards. */
  snap(shot: Omit<Shot, 'width' | 'height' | 'dpr'>, out: HTMLCanvasElement, plateAt: M4 | null = null) {
    if (this.lost || this.gl.isContextLost()) return
    const W = out.width
    const H = out.height
    const { live } = this
    if (this.canvas.width < W) this.canvas.width = W
    if (this.canvas.height < H) this.canvas.height = H
    this.render({ ...shot, width: W, height: H, dpr: 1 }, W, H, plateAt)
    out.getContext('2d')?.drawImage(this.canvas, 0, this.canvas.height - H, W, H, 0, 0, W, H)
    if (live) {
      this.size(live.W, live.H)
      this.render(live.shot, live.W, live.H, live.plateAt)
    }
  }

  private render(shot: Shot, W: number, H: number, plateAt: M4 | null) {
    const gl = this.gl
    const { cam, look } = shot
    const k = shot.dpr
    const vp = viewProjection(cam, { s: 1, ox: 0, oy: 0 }, shot.width, shot.height, 0.3, 700)
    const light = lightMatrix(SUN, shot.focus, shot.reach, 120, SHADOW)
    const id = identity()
    const lo = shot.focus[1] - shot.reach * 1.5
    const hi = shot.focus[1] + shot.reach * 1.5

    /* shadows */
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo)
    gl.viewport(0, 0, SHADOW, SHADOW)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.POLYGON_OFFSET_FILL)
    gl.polygonOffset(1.6, 4)
    gl.useProgram(this.depth.p)
    gl.uniformMatrix4fv(this.depth.u.uLight, false, light)
    gl.uniform1f(this.depth.u.uTime, shot.time)
    gl.uniformMatrix4fv(this.depth.u.uM, false, id)
    for (const c of this.chunks) if (c.y1 > lo && c.y0 < hi) this.mesh(c)
    for (const a of shot.actors) {
      if (a.m[13] < lo || a.m[13] > hi) continue
      gl.uniformMatrix4fv(this.depth.u.uM, false, a.m)
      this.mesh(this.gpu(a.model))
    }
    gl.disable(gl.POLYGON_OFFSET_FILL)

    /* sky */
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, W, H)
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(0, 0, W, H)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.disable(gl.DEPTH_TEST)
    gl.useProgram(this.sky.p)
    const yaw = (cam.yawDeg * Math.PI) / 180
    const pitch = (cam.pitchDeg * Math.PI) / 180
    const f: V3 = [Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch), -Math.sin(pitch)]
    const r: V3 = [Math.cos(yaw), -Math.sin(yaw), 0]
    const u = cross(r, f)
    gl.uniform3f(this.sky.u.uF, f[0], f[1], f[2])
    gl.uniform3f(this.sky.u.uR, r[0], r[1], r[2])
    gl.uniform3f(this.sky.u.uU, u[0], u[1], u[2])
    gl.uniform3f(this.sky.u.uLens, cam.focal * k, cam.cx * k, cam.cy * k)
    gl.uniform1f(this.sky.u.uH, H)
    gl.uniform3fv(this.sky.u.uTop, look.skyTop as unknown as Float32List)
    gl.uniform3fv(this.sky.u.uLow, look.skyLow as unknown as Float32List)
    gl.bindVertexArray(this.emptyVao)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.enable(gl.DEPTH_TEST)

    /* solid things */
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex)
    gl.activeTexture(gl.TEXTURE0)
    this.lit(this.main, shot, vp, light)
    gl.uniform1f(this.main.u.uTime, shot.time)
    gl.uniformMatrix4fv(this.main.u.uM, false, id)
    this.tmp.fill(1)
    gl.uniform3fv(this.main.u.uTint, this.tmp)
    // chunks wholly behind the camera are skipped
    for (const c of this.chunks) if (f[1] <= 0.2 || c.y1 > cam.y - 4) this.mesh(c)
    for (const a of shot.actors) {
      gl.uniformMatrix4fv(this.main.u.uM, false, a.m)
      gl.uniform3fv(this.main.u.uTint, a.tint)
      this.mesh(this.gpu(a.model))
    }
    gl.uniformMatrix4fv(this.main.u.uM, false, id)
    this.mesh(this.ground)
    gl.enable(gl.POLYGON_OFFSET_FILL)
    gl.polygonOffset(-1, -2)
    this.mesh(this.markings)

    /* contact shadows and print, blended over the road */
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.depthMask(false)
    gl.polygonOffset(-2, -4)
    gl.useProgram(this.blob.p)
    gl.uniformMatrix4fv(this.blob.u.uVP, false, vp)
    gl.bindVertexArray(this.blobQuad.vao)
    for (const c of shot.contacts) {
      gl.uniformMatrix4fv(this.blob.u.uM, false, c.m)
      gl.uniform4f(this.blob.u.uCol, 0.08, 0.09, 0.14, c.alpha)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
    this.lit(this.decal, shot, vp, light)
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex)
    gl.uniform1i(this.decal.u.uAtlas, 0)
    gl.uniformMatrix4fv(this.decal.u.uM, false, id)
    this.mesh(this.decals)
    if (plateAt) {
      gl.uniformMatrix4fv(this.decal.u.uM, false, plateAt)
      this.mesh(this.plate)
    }
    gl.disable(gl.BLEND)
    gl.disable(gl.POLYGON_OFFSET_FILL)
    gl.depthMask(true)

    /* LED face */
    gl.useProgram(this.led.p)
    gl.bindTexture(gl.TEXTURE_2D, this.ledTex)
    gl.uniform1i(this.led.u.uLed, 0)
    gl.uniform2f(this.led.u.uDim, LED_COLS, LED_ROWS)
    gl.uniformMatrix4fv(this.led.u.uVP, false, vp)
    gl.uniformMatrix4fv(this.led.u.uM, false, mul(translation(BOARD.x, BOARD.y, BOARD.z), rotation('x', BOARD.tilt)))
    this.mesh(this.ledQuad)
    gl.bindVertexArray(null)
    gl.disable(gl.SCISSOR_TEST)
  }

  private mesh(g: Gpu) {
    this.gl.bindVertexArray(g.vao)
    this.gl.drawElements(this.gl.TRIANGLES, g.count, this.gl.UNSIGNED_INT, 0)
  }

  private lit(p: Prog, shot: Shot, vp: M4, light: M4) {
    const gl = this.gl
    const { look, cam } = shot
    gl.useProgram(p.p)
    gl.uniformMatrix4fv(p.u.uVP, false, vp)
    gl.uniformMatrix4fv(p.u.uLight, false, light)
    gl.uniform1i(p.u.uShadow, 1)
    gl.uniform3f(p.u.uSun, SUN[0], SUN[1], SUN[2])
    gl.uniform3f(p.u.uSunCol, ...look.sunCol)
    gl.uniform3f(p.u.uAmbUp, ...look.ambUp)
    gl.uniform3f(p.u.uAmbDn, ...look.ambDn)
    gl.uniform3f(p.u.uRefl, ...look.refl)
    gl.uniform3f(p.u.uFog, ...look.skyLow)
    gl.uniform3f(p.u.uEye, cam.x, cam.y, cam.z)
    gl.uniform1f(p.u.uFogK, look.fogK)
    gl.uniform1f(p.u.uTexel, 1 / SHADOW)
  }

  dispose() {
    const gl = this.gl
    this.canvas.removeEventListener('webglcontextlost', this.onLost)
    for (const g of [...this.models.values(), ...this.chunks, this.ground, this.markings, this.decals, this.plate, this.ledQuad, this.blobQuad]) {
      gl.deleteVertexArray(g.vao)
      g.buffers.forEach((b) => gl.deleteBuffer(b))
    }
    for (const t of [this.shadowTex, this.atlasTex, this.ledTex]) gl.deleteTexture(t)
    gl.deleteFramebuffer(this.shadowFbo)
    for (const p of [this.main, this.depth, this.sky, this.blob, this.decal, this.led]) gl.deleteProgram(p.p)
    this.lost = true
  }
}
