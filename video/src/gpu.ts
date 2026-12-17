/** Draws the junction. Same shaders as the website, plus lamps at night, glow, dots and a newsprint look. */
import { LED_COLS, LED_ROWS, ledKey, paintLed, type LedContent } from '../../web/src/components/led/matrix'
import { ATLAS, CELLS, paintAtlas } from '../../web/src/scene3d/atlas.ts'
import { cross, identity, lightMatrix, mul, norm, sub, translation, viewProjection, type M4, type V3 } from '../../web/src/scene3d/math.ts'
import { STRIDE, type MeshData } from '../../web/src/scene3d/mesh.ts'
import { model } from '../../web/src/scene3d/models.ts'
import { BLOB_FS, BLOB_VS, DECAL_FS, DECAL_VS, LED_FS, LED_VS, MAIN_FS, MAIN_VS, SHADOW_FS, SHADOW_VS, SKY_FS, SKY_VS } from '../../web/src/scene3d/shaders.ts'
import { buildTile, isProp, prop } from './junction.ts'

export interface Look { skyTop: V3; skyLow: V3; fogK: number; sunCol: V3; ambUp: V3; ambDn: V3; refl: V3; sun: V3; night: number; gray: number }
export interface Lamp { at: V3; col: V3; r: number }
export interface Glow { at: V3; col: V3; size: number; a: number }
export interface Face { p: V3[]; c: [number, number, number, number][] }
export interface Led { m: M4; content: LedContent }
export interface Shot {
  cam: any; look: Look; time: number; focus: V3; reach: number; world: 'town' | 'none'
  actors: { model: string; m: M4; tint: Float32Array }[]; contacts: { m: M4; alpha: number }[]
  lamps: Lamp[]; glows: Glow[]; faces: Face[]; leds: Led[]; plates: M4[]
}
export const COLS = 6, ROWS = 5, HERO = [2, 2] as const
export const tileAt = (i: number, j: number): [number, number] => [(i - HERO[0]) * 150, (j - HERO[1]) * 150]

const LAMPS = `uniform vec4 uLp[8]; uniform vec3 uLc[8]; uniform float uNight; uniform float uGray;
vec3 lamps(vec3 base, vec3 n, vec3 p){ vec3 s=vec3(0.0); for(int i=0;i<8;i++){ if(uLp[i].w<=0.0) continue; vec3 d=uLp[i].xyz-p; float l=length(d); float a=clamp(1.0-l/uLp[i].w,0.0,1.0); s+=base*uLc[i]*a*a*(0.25+0.75*max(dot(n,d/max(l,0.01)),0.0)); } return s; }
vec3 print(vec3 c){ float y=dot(c,vec3(0.3,0.59,0.11)); vec3 ink=mix(vec3(0.10,0.10,0.11),vec3(0.93,0.91,0.86),smoothstep(0.08,0.92,y)); return mix(c,ink,uGray); }
`
const fix = (s: string) => s.replace('vec3 shade(', LAMPS + 'vec3 shade(').replace('if (gloss > 0.0) {', 'c += lamps(base, n, p);\n  if (gloss > 0.0) {')
const MAIN = fix(MAIN_FS)
  .replace('frag = srgb(haze(c, vPos));\n}', `if (vKind == 1 && distance(vCol, vec3(0.029,0.06,0.102)) < 0.02) { vec3 q = floor(vPos * 0.62); float h = fract(sin(dot(q, vec3(12.9,78.2,37.7))) * 43758.5); c += vec3(1.0,0.62,0.22) * step(0.52, h) * uNight * (0.5 + 0.5 * h); }
  frag = srgb(haze(c, vPos)); frag.rgb = print(frag.rgb);\n}`)
  .replace('frag = srgb(haze(vCol, vPos));', 'frag = srgb(haze(vCol, vPos)); frag.rgb = print(frag.rgb);')
const DECAL = fix(DECAL_FS).replace(/\}\s*$/, '  frag.rgb = print(frag.rgb / max(frag.a, 0.001)) * frag.a;\n}')

const FACE_VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec4 c; uniform mat4 uVP; out vec4 v; void main(){ v=c; gl_Position=uVP*vec4(p,1.0); }`
const FACE_FS = `#version 300 es
precision highp float; in vec4 v; out vec4 f; void main(){ f=vec4(v.rgb*v.a,v.a); }`
const GLOW_VS = `#version 300 es
layout(location=0) in vec4 p; layout(location=1) in vec4 c; uniform mat4 uVP; uniform float uF; out vec4 v; void main(){ v=c; gl_Position=uVP*vec4(p.xyz,1.0); gl_PointSize=min(500.0,p.w*uF/max(gl_Position.w,0.1)); }`
const GLOW_FS = `#version 300 es
precision highp float; in vec4 v; out vec4 f; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=pow(max(0.0,1.0-d),2.2)+0.9*smoothstep(0.16,0.05,d); f=vec4(v.rgb*a*v.a,0.0); }`
/** Each dot is one person: it goes from its place in a field (a) to its place in a number (b). */
const DOT_VS = `#version 300 es
precision highp float; layout(location=0) in vec4 a; layout(location=1) in vec4 b; uniform vec2 uRes; uniform float uZoom,uMorph,uRed,uT,uSize,uFade,uSink,uMode; uniform vec2 uHole; out vec4 v;
void main(){ float r=b.z, r2=b.w; vec2 g=a.xy; float d=length(g);
 vec2 wob=vec2(sin(uT*1.3+g.x*0.006+g.y*0.011),cos(uT*1.1+g.y*0.009))*7.0*smoothstep(0.0,200.0,d);
 vec2 A=(g+wob)*uZoom;
 float m=clamp(uMorph*1.6-r*0.6,0.0,1.0); m=m*m*(3.0-2.0*m);
 vec2 B=b.xy+vec2(sin(uT*2.0+r*40.0),cos(uT*1.7+r2*40.0))*0.5;
 vec2 p=mix(A,B,m); float arc=sin(m*3.1416); p+=vec2(-(B.y-A.y),B.x-A.x)*0.16*arc*(r-0.5);
 float flag=a.z;
 float s=clamp(uSink*1.7-r2*0.7,0.0,1.0); s=s*s*s;
 p=mix(p,uHole,s);
 float red=step(r,0.0)+flag*smoothstep(0.0,1.0,uRed*1.5-(b.x/uRes.x+0.5)*0.5);
 vec3 white=vec3(0.93,0.94,0.92), rc=uMode<0.5?vec3(1.0,0.16,0.13):vec3(1.0,0.79,0.2);
 vec3 c=mix(uMode<0.5?white:vec3(1.0,0.16,0.13),rc,clamp(red,0.0,1.0));
 float k=0.72+0.28*sin(uT*3.0+r*60.0);
 float gone=uMode>0.5?(1.0-flag)*smoothstep(0.0,0.7,uMorph*1.3-r*0.3):0.0; p.y-=gone*260.0*(0.4+r2);
 v=vec4(c*k,uFade*(1.0-gone)*(1.0-s*0.6));
 if(uMode<0.5 && a.w>0.5) v=vec4(1.0,0.16,0.13,uFade);
 gl_Position=vec4(p/(uRes*0.5),0.0,1.0); gl_PointSize=max(1.0,uSize*mix(min(pow(uZoom,0.62),40.0),1.0,m)*(1.0-0.3*s)*(uMode<0.5&&a.w>0.5?1.5:1.0)); }`
const DOT_FS = `#version 300 es
precision highp float; in vec4 v; out vec4 f; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=smoothstep(1.0,0.72,d)*v.a; f=vec4(v.rgb*a,a); }`

interface Prog { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }
interface Gpu { vao: WebGLVertexArrayObject; count: number }
const SH = 4096

export class Stage {
  gl: WebGL2RenderingContext
  private P: Record<string, Prog> = {}
  private models = new Map<string, Gpu>()
  private hero: { g: Gpu; m: Gpu; s: Gpu; d: Gpu }
  private lite: { g: Gpu; m: Gpu; s: Gpu }[]
  private plate: Gpu; private ledQuad: Gpu; private blobQuad: Gpu; private empty: WebGLVertexArrayObject
  private shTex: WebGLTexture; private shFbo: WebGLFramebuffer; private atlas: WebGLTexture
  private ledTex = new Map<string, WebGLTexture>(); private ledC = document.createElement('canvas')
  private dyn: { vao: WebGLVertexArrayObject; vb: WebGLBuffer }[] = []
  private white = new Float32Array(24).fill(1)
  dots: Record<string, Gpu> = {}
  constructor(public canvas: HTMLCanvasElement, plate: string) {
    const gl = (this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })!)
    const add = (n: string, v: string, f: string) => (this.P[n] = this.prog(v, f))
    add('main', MAIN_VS, MAIN); add('sh', SHADOW_VS, SHADOW_FS); add('sky', SKY_VS, SKY_FS.replace('out vec4 frag;', 'out vec4 frag; uniform float uGray;').replace(/\}\s*$/, ' float y=dot(frag.rgb,vec3(.3,.59,.11)); frag.rgb=mix(frag.rgb,vec3(y)*vec3(1.0,.98,.92),uGray); }'))
    add('blob', BLOB_VS, BLOB_FS); add('decal', DECAL_VS, DECAL); add('led', LED_VS, LED_FS); add('face', FACE_VS, FACE_FS); add('glow', GLOW_VS, GLOW_FS); add('dot', DOT_VS, DOT_FS)
    const h = buildTile(true, 74)
    this.hero = { g: this.up(h.ground), m: this.up(h.marks), s: this.up(h.solid), d: this.upDecals(h.decals) }
    this.lite = [11, 23, 37].map((s) => { const t = buildTile(false, s); return { g: this.up(t.ground), m: this.up(t.marks), s: this.up(t.solid) } })
    this.plate = this.upDecals([{ art: 'plateHero', corners: [[-0.105, -0.945, 0.4], [0.105, -0.945, 0.4], [0.105, -0.945, 0.55], [-0.105, -0.945, 0.55]] }])
    const q = (a: number, c: number, u: number, t: number) => [a, 0, c, 0, -1, 0, u, t]
    this.ledQuad = this.upTex([...q(-3.6, -1.08, 0, 1), ...q(3.6, -1.08, 1, 1), ...q(3.6, 1.08, 1, 0), ...q(-3.6, 1.08, 0, 0)], [0, 1, 2, 0, 2, 3])
    const bv = gl.createVertexArray()!; gl.bindVertexArray(bv); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); this.blobQuad = { vao: bv, count: 4 }
    this.empty = gl.createVertexArray()!
    this.shTex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.shTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SH, SH)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    this.shFbo = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shTex, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    const ac = document.createElement('canvas'); paintAtlas(ac, plate); this.atlas = this.tex(ac, true)
    this.ledC.width = LED_COLS; this.ledC.height = LED_ROWS
    for (const [a, b] of [[3, 4], [4, 4]]) { const vao = gl.createVertexArray()!, vb = gl.createBuffer()!; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, a, gl.FLOAT, false, (a + b) * 4, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, b, gl.FLOAT, false, (a + b) * 4, a * 4); this.dyn.push({ vao, vb }) }
    gl.bindVertexArray(null)
  }
  private prog(vs: string, fs: string): Prog {
    const gl = this.gl, p = gl.createProgram()!
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o) + s.slice(0, 80)); gl.attachShader(p, o) }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)!)
    const u: Prog['u'] = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i)!.name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n) }
    return { p, u }
  }
  private tex(c: HTMLCanvasElement, pm = false) {
    const gl = this.gl, t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, pm); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e && pm) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 8); if (!pm) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE) }
    return t
  }
  private up(m: MeshData): Gpu {
    const gl = this.gl, vao = gl.createVertexArray()!; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, m.vertices, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, STRIDE, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, STRIDE, 24)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.indices, gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, count: m.indices.length }
  }
  private upTex(data: number[], idx: number[]): Gpu {
    const gl = this.gl, vao = gl.createVertexArray()!; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW)
    for (const [l, s, o] of [[0, 3, 0], [1, 3, 12], [2, 2, 24]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, 32, o) }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, count: idx.length }
  }
  private upDecals(list: any[]): Gpu {
    const data: number[] = [], idx: number[] = []
    for (const d of list) { const [x, y, w, h] = (CELLS as any)[d.art], c = d.corners, n = norm(cross(sub(c[1], c[0]), sub(c[3], c[0]))), b = data.length / 8
      const uv = [[x + 2, y + h - 2], [x + w - 2, y + h - 2], [x + w - 2, y + 2], [x + 2, y + 2]]; c.forEach((p: V3, i: number) => data.push(...p, ...n, uv[i][0] / ATLAS, uv[i][1] / ATLAS)); idx.push(b, b + 1, b + 2, b, b + 2, b + 3) }
    return this.upTex(data, idx)
  }
  private gpu(n: string) { let g = this.models.get(n); if (!g) this.models.set(n, (g = this.up(isProp(n) ? prop(n) : model(n as any)))); return g }
  private mesh(g: Gpu) { this.gl.bindVertexArray(g.vao); this.gl.drawElements(this.gl.TRIANGLES, g.count, this.gl.UNSIGNED_INT, 0) }
  setDots(name: string, a: Float32Array, b: Float32Array) {
    const gl = this.gl, vao = gl.createVertexArray()!; gl.bindVertexArray(vao); ;[a, b].forEach((d, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 0, 0) }); gl.bindVertexArray(null); this.dots[name] = { vao, count: a.length / 4 }
  }
  clear(c: V3) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.depthMask(true); gl.clearColor(c[0], c[1], c[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.clearColor(0, 0, 0, 1) }
  drawDots(name: string, u: Record<string, number>, hole: [number, number] = [0, 0]) {
    const gl = this.gl, P = this.P.dot, k = this.canvas.width / 1920; gl.useProgram(P.p); gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.uniform2f(P.u.uRes, 1920, 1080); gl.uniform2f(P.u.uHole, hole[0], hole[1]); for (const n of ['uZoom', 'uMorph', 'uRed', 'uT', 'uFade', 'uSink', 'uMode']) gl.uniform1f(P.u[n], u[n] ?? 0); gl.uniform1f(P.u.uSize, (u.uSize ?? 2.4) * k)
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(this.dots[name].vao); gl.drawArrays(gl.POINTS, 0, this.dots[name].count); gl.disable(gl.BLEND)
  }
  private led(c: LedContent) { const k = ledKey(c); let t = this.ledTex.get(k); if (!t) { paintLed(this.ledC.getContext('2d')!, c); this.ledTex.set(k, (t = this.tex(this.ledC))) } return t }
  private lit(P: Prog, s: Shot, vp: M4, light: M4) {
    const gl = this.gl, { look: L, cam } = s; gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uVP, false, vp); gl.uniformMatrix4fv(P.u.uLight, false, light); gl.uniform1i(P.u.uShadow, 1)
    for (const [n, v] of [['uSun', norm(L.sun)], ['uSunCol', L.sunCol], ['uAmbUp', L.ambUp], ['uAmbDn', L.ambDn], ['uRefl', L.refl], ['uFog', L.skyLow]] as const) gl.uniform3f(P.u[n], v[0], v[1], v[2])
    gl.uniform3f(P.u.uEye, cam.x, cam.y, cam.z); gl.uniform1f(P.u.uFogK, L.fogK); gl.uniform1f(P.u.uTexel, 1 / SH); gl.uniform1f(P.u.uNight, L.night); gl.uniform1f(P.u.uGray, L.gray)
    const lp = new Float32Array(32), lc = new Float32Array(24); s.lamps.slice(0, 8).forEach((l, i) => { lp.set([...l.at, l.r], i * 4); lc.set(l.col, i * 3) }); gl.uniform4fv(P.u.uLp, lp); gl.uniform3fv(P.u.uLc, lc)
  }
  draw(s: Shot) {
    const gl = this.gl, W = this.canvas.width, H = this.canvas.height, { cam, look: L } = s, k = W / 1920, far = cam.z > 120 ? 3200 : 900, near = cam.z > 120 ? 12 : 0.3
    const vp = viewProjection(cam, { s: 1, ox: 0, oy: 0 }, 1920, 1080, near, far), light = lightMatrix(norm(L.sun), s.focus, s.reach, Math.max(140, s.reach * 1.6), SH), id = identity()
    const tiles: [number, number, number][] = []; if (s.world === 'town') { const e = cam.z > 120 ? 5 : 0; for (let i = -e; i < COLS + e; i++) for (let j = -e; j < ROWS + e; j++) if (i !== HERO[0] || j !== HERO[1]) tiles.push([...tileAt(i, j), (i * 7 + j * 3 + 90) % 3]) }
    const near2 = tiles.filter(([x, y]) => Math.hypot(x - s.focus[0], y - s.focus[1]) < s.reach * 1.5 + 110)
    /* shadows */
    const S = this.P.sh; gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFbo); gl.viewport(0, 0, SH, SH); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.8, 4); gl.useProgram(S.p); gl.uniformMatrix4fv(S.u.uLight, false, light); gl.uniform1f(S.u.uTime, s.time)
    if (s.world === 'town') { gl.uniformMatrix4fv(S.u.uM, false, id); this.mesh(this.hero.s); for (const [x, y, n] of near2) { gl.uniformMatrix4fv(S.u.uM, false, translation(x, y, 0)); this.mesh(this.lite[n].s) } }
    for (const a of s.actors) { gl.uniformMatrix4fv(S.u.uM, false, a.m); this.mesh(this.gpu(a.model)) }
    gl.disable(gl.POLYGON_OFFSET_FILL)
    /* sky */
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST)
    const yaw = (cam.yawDeg * Math.PI) / 180, pi = (cam.pitchDeg * Math.PI) / 180, f: V3 = [Math.sin(yaw) * Math.cos(pi), Math.cos(yaw) * Math.cos(pi), -Math.sin(pi)], r: V3 = [Math.cos(yaw), -Math.sin(yaw), 0], u = cross(r, f), Y = this.P.sky
    gl.useProgram(Y.p); gl.uniform3f(Y.u.uF, ...f); gl.uniform3f(Y.u.uR, ...r); gl.uniform3f(Y.u.uU, ...u); gl.uniform3f(Y.u.uLens, cam.focal * k, cam.cx * k, cam.cy * k); gl.uniform1f(Y.u.uH, H); gl.uniform3f(Y.u.uTop, ...L.skyTop); gl.uniform3f(Y.u.uLow, ...L.skyLow); gl.uniform1f(Y.u.uGray, L.gray); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST)
    /* solid */
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.shTex); gl.activeTexture(gl.TEXTURE0)
    const M = this.P.main; this.lit(M, s, vp, light); gl.uniform1f(M.u.uTime, s.time); gl.uniform3fv(M.u.uTint, this.white); gl.uniformMatrix4fv(M.u.uM, false, id)
    if (s.world === 'town') { this.mesh(this.hero.s); this.mesh(this.hero.g); for (const [x, y, n] of tiles) { gl.uniformMatrix4fv(M.u.uM, false, translation(x, y, 0)); this.mesh(this.lite[n].s); this.mesh(this.lite[n].g) } }
    for (const a of s.actors) { gl.uniformMatrix4fv(M.u.uM, false, a.m); gl.uniform3fv(M.u.uTint, a.tint); this.mesh(this.gpu(a.model)) }
    gl.uniform3fv(M.u.uTint, this.white); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -2)
    if (s.world === 'town') { gl.uniformMatrix4fv(M.u.uM, false, id); this.mesh(this.hero.m); for (const [x, y, n] of tiles) { gl.uniformMatrix4fv(M.u.uM, false, translation(x, y, 0)); this.mesh(this.lite[n].m) } }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.polygonOffset(-2, -4)
    const B = this.P.blob; gl.useProgram(B.p); gl.uniformMatrix4fv(B.u.uVP, false, vp); gl.bindVertexArray(this.blobQuad.vao); for (const c of s.contacts) { gl.uniformMatrix4fv(B.u.uM, false, c.m); gl.uniform4f(B.u.uCol, 0.05, 0.06, 0.1, c.alpha); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4) }
    const D = this.P.decal; this.lit(D, s, vp, light); gl.bindTexture(gl.TEXTURE_2D, this.atlas); gl.uniform1i(D.u.uAtlas, 0); if (s.world === 'town') { gl.uniformMatrix4fv(D.u.uM, false, id); this.mesh(this.hero.d) } for (const p of s.plates) { gl.uniformMatrix4fv(D.u.uM, false, p); this.mesh(this.plate) }
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.BLEND); gl.depthMask(true)
    const E = this.P.led; for (const l of s.leds) { const t = this.led(l.content); gl.useProgram(E.p); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(E.u.uLed, 0); gl.uniform2f(E.u.uDim, LED_COLS, LED_ROWS); gl.uniformMatrix4fv(E.u.uVP, false, vp); gl.uniformMatrix4fv(E.u.uM, false, l.m); this.mesh(this.ledQuad) }
    /* see-through shapes, then light */
    gl.enable(gl.BLEND); gl.depthMask(false)
    if (s.faces.length) { const v: number[] = []; for (const q of s.faces) for (let i = 1; i + 1 < q.p.length; i++) for (const j of [0, i, i + 1]) v.push(...q.p[j], ...q.c[j]); const F = this.P.face; gl.useProgram(F.p); gl.uniformMatrix4fv(F.u.uVP, false, vp); gl.bindVertexArray(this.dyn[0].vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.dyn[0].vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, v.length / 7) }
    if (s.glows.length) { const v: number[] = []; for (const g of s.glows) v.push(...g.at, g.size, ...g.col, g.a); const G = this.P.glow; gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(G.p); gl.uniformMatrix4fv(G.u.uVP, false, vp); gl.uniform1f(G.u.uF, cam.focal * k); gl.bindVertexArray(this.dyn[1].vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.dyn[1].vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW); gl.drawArrays(gl.POINTS, 0, v.length / 8) }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null)
  }
}
export { mul }
