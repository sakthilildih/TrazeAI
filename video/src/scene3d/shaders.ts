/** GLSL for the 3D junction. Lighting is done in linear light, then written out as sRGB. */

const LIGHT = /* glsl */ `
uniform highp sampler2DShadow uShadow;
uniform vec3 uSun, uSunCol, uAmbUp, uAmbDn, uFog, uEye, uRefl;
uniform float uFogK, uTexel;

float sunAt(vec4 ls) {
  vec3 q = ls.xyz * 0.5 + 0.5;
  if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0 || q.z > 1.0) return 1.0;
  vec2 edge = abs(q.xy - 0.5);
  float fade = smoothstep(0.40, 0.49, max(edge.x, edge.y));
  float s = 0.0;
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) s += texture(uShadow, vec3(q.xy + vec2(x, y) * uTexel * 1.4, q.z));
  return mix(s / 9.0, 1.0, fade);
}

vec3 shade(vec3 base, vec3 n, vec3 p, vec4 ls, float gloss) {
  float sun = sunAt(ls);
  float ndl = max(dot(n, uSun), 0.0);
  vec3 amb = mix(uAmbDn, uAmbUp, n.z * 0.5 + 0.5);
  // walls and wheels sit a little darker where they meet the road
  float ground = mix(mix(0.62, 1.0, smoothstep(0.0, 1.1, p.z)), 1.0, clamp(n.z, 0.0, 1.0));
  vec3 c = base * (amb * ground + uSunCol * ndl * sun);
  if (gloss > 0.0) {
    vec3 v = normalize(uEye - p);
    vec3 h = normalize(v + uSun);
    float spec = pow(max(dot(n, h), 0.0), 70.0) * sun;
    float rim = pow(1.0 - max(dot(n, v), 0.0), 4.0);
    c += uSunCol * spec * 0.5 * gloss + uRefl * (rim * 0.4 + 0.03) * gloss;
  }
  return c;
}

vec3 haze(vec3 c, vec3 p) {
  float d = distance(uEye, p);
  return mix(uFog, c, exp(-pow(d * uFogK, 1.35)));
}

vec4 srgb(vec3 c) {
  c = max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.14), 0.0);
  return vec4(pow(min(c, 1.0), vec3(1.0 / 2.2)), 1.0);
}
`

const WIND = /* glsl */ `
uniform float uTime;
vec3 windy(vec3 w, float rest) {
  float k = clamp((w.z - rest) * 0.12, 0.0, 1.0);
  float a = sin(uTime * 1.1 + w.x * 0.35 + w.y * 0.22);
  float b = sin(uTime * 2.3 + w.x * 1.3 - w.y * 0.9);
  return w + vec3(a * 0.16 + b * 0.05, a * 0.10 - b * 0.04, b * 0.05) * k;
}
`

export const MAIN_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec4 aCol;
uniform mat4 uVP, uM, uLight;
uniform vec3 uTint[8];
${WIND}
out vec3 vPos;
out vec3 vNor;
out vec3 vCol;
out vec4 vLs;
flat out int vKind;
void main() {
  int code = int(aCol.a * 255.0 + 0.5);
  int slot = code & 15;
  vKind = code >> 4;
  vec3 col = pow(aCol.rgb, vec3(2.2));
  if (slot > 0) col *= uTint[slot - 1];
  vCol = col;
  vec4 w = uM * vec4(aPos, 1.0);
  if (vKind == 3) w.xyz = windy(w.xyz, 1.5);
  vPos = w.xyz;
  vNor = normalize(mat3(uM) * aNor);
  vLs = uLight * vec4(w.xyz + vNor * 0.05, 1.0);
  gl_Position = uVP * w;
}`

export const MAIN_FS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
in vec3 vPos;
in vec3 vNor;
in vec3 vCol;
in vec4 vLs;
flat in int vKind;
${LIGHT}
out vec4 frag;
void main() {
  if (vKind == 2) {
    frag = srgb(haze(vCol, vPos));
    return;
  }
  vec3 n = normalize(vNor);
  if (vKind >= 3 && dot(n, uEye - vPos) < 0.0) n = -n;
  vec3 c = shade(vCol, n, vPos, vLs, vKind == 1 ? 1.0 : 0.0);
  // light that passes through leaves
  if (vKind == 3) c += vCol * uSunCol * max(-dot(n, uSun), 0.0) * 0.35;
  frag = srgb(haze(c, vPos));
}`

export const SHADOW_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 2) in vec4 aCol;
uniform mat4 uM, uLight;
${WIND}
void main() {
  vec4 w = uM * vec4(aPos, 1.0);
  if ((int(aCol.a * 255.0 + 0.5) >> 4) == 3) w.xyz = windy(w.xyz, 1.5);
  gl_Position = uLight * w;
}`

export const SHADOW_FS = /* glsl */ `#version 300 es
precision mediump float;
void main() {}`

/** Sky: a vertical wash, paler towards the horizon. Drawn first, behind everything. */
export const SKY_VS = /* glsl */ `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 1.0, 1.0);
}`

export const SKY_FS = /* glsl */ `#version 300 es
precision highp float;
uniform vec3 uF, uR, uU, uTop, uLow;
uniform vec3 uLens; // focal, cx, cy in canvas pixels
uniform float uH;
out vec4 frag;
void main() {
  vec2 px = vec2(gl_FragCoord.x, uH - gl_FragCoord.y);
  vec3 d = normalize(uF * uLens.x + uR * (px.x - uLens.y) + uU * (uLens.z - px.y));
  vec3 c = mix(uLow, uTop, smoothstep(0.0, 0.30, d.z));
  frag = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
}`

/** Soft dark patch under each road user, so nothing floats. */
export const BLOB_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
uniform mat4 uVP, uM;
out vec2 vUv;
void main() {
  vUv = aPos;
  gl_Position = uVP * uM * vec4(aPos, 0.0, 1.0);
}`

export const BLOB_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec4 uCol;
out vec4 frag;
void main() {
  vec2 q = abs(vUv);
  float d = pow(pow(q.x, 3.0) + pow(q.y, 3.0), 1.0 / 3.0);
  float a = (1.0 - smoothstep(0.35, 1.0, d)) * uCol.a;
  frag = vec4(uCol.rgb * a, a);
}`

/** Printed things: number plates, shop boards, letters painted on the road. */
export const DECAL_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec2 aUv;
uniform mat4 uVP, uM, uLight;
out vec3 vPos;
out vec3 vNor;
out vec2 vUv;
out vec4 vLs;
void main() {
  vec4 w = uM * vec4(aPos, 1.0);
  vPos = w.xyz;
  vNor = normalize(mat3(uM) * aNor);
  vUv = aUv;
  vLs = uLight * vec4(w.xyz + vNor * 0.05, 1.0);
  gl_Position = uVP * w;
}`

export const DECAL_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vPos;
in vec3 vNor;
in vec2 vUv;
in vec4 vLs;
uniform sampler2D uAtlas;
${LIGHT}
out vec4 frag;
void main() {
  vec4 t = texture(uAtlas, vUv);
  if (t.a < 0.02) discard;
  vec3 c = haze(shade(pow(t.rgb / max(t.a, 0.001), vec3(2.2)), normalize(vNor), vPos, vLs, 0.0), vPos);
  frag = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)) * t.a, t.a);
}`

/**
 * The LED board. The texture holds one texel per LED; the dots, the dark face between them and a
 * little bloom are worked out per pixel, so the board stays sharp up close and calm far away.
 */
export const LED_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 2) in vec2 aUv;
uniform mat4 uVP, uM;
out vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = uVP * uM * vec4(aPos, 1.0);
}`

export const LED_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uLed;
uniform vec2 uDim;
out vec4 frag;
void main() {
  vec2 g = vUv * uDim;
  vec2 cell = clamp(floor(g), vec2(0.0), uDim - 1.0);
  vec4 t = texelFetch(uLed, ivec2(cell), 0);
  float on = clamp(max(t.r, max(t.g, t.b)) * 1.6, 0.0, 1.0);
  float px = max(fwidth(g.x), fwidth(g.y));
  float d = length(g - cell - 0.5);
  float dotShape = 1.0 - smoothstep(0.45 - px * 0.6, 0.45 + px * 0.6, d);
  vec3 face = vec3(0.018, 0.019, 0.023);
  vec3 unlit = vec3(0.055, 0.057, 0.065);
  vec3 lit = t.rgb * 1.06 + 0.14 * on * (1.0 - smoothstep(0.0, 0.3, d));
  vec3 led = mix(unlit, lit, on);
  vec3 sharp = mix(face, led, dotShape);
  vec3 far = mix(face, textureLod(uLed, vUv, max(0.0, log2(px) + 0.2)).rgb, 0.92);
  vec3 bloom = textureLod(uLed, vUv, 2.4).rgb * 0.30;
  vec3 c = mix(sharp, far * 1.15, smoothstep(0.30, 0.8, px)) + bloom;
  frag = vec4(min(c, 1.0), 1.0);
}`
