/**
 * Road users, modelled in code. Each model faces +Y with the road at z = 0, in metres.
 * Colours that change from one road user to the next are tint slots, filled in when drawn.
 */
import { EMISSIVE, GLOSS, LEAF, MATTE, MeshBuilder, SHEET, type MeshData } from './mesh.ts'
import type { V3 } from './math.ts'

export const SLOT = { paint: 1, shirt: 2, trousers: 3, skin: 4, helmet: 5, hair: 6, accent: 7, extra: 8 } as const

const DARK = '#2a2c33'
const STEEL = '#b9bec6'

/** Where each seat's head is, along the bike from its centre (rider, pillion, third person). */
export const HEAD_Y = [0.13, -0.3, -0.67] as const
export const HEAD_Z = [1.56, 1.6, 1.6] as const
const HIP_Y = [0.03, -0.36, -0.71] as const

/* ----------------------------------------------------------------- scooter */

function scooter(b: MeshBuilder) {
  const R = 0.23
  b.wheel([0, 0.63, R], R, 0.1)
  b.wheel([0, -0.62, R], R, 0.11)

  // leg shield, from the front wheel up to the handlebar
  b.tint(SLOT.paint, GLOSS)
  b.loft(
    'z',
    [
      { at: [0, 0.6, 0.34], a: 0.1, b: 0.045, n: 2.6 },
      { at: [0, 0.575, 0.5], a: 0.17, b: 0.05, n: 2.8 },
      { at: [0, 0.515, 0.72], a: 0.205, b: 0.055, n: 2.8 },
      { at: [0, 0.455, 0.9], a: 0.18, b: 0.06, n: 2.6 },
      { at: [0, 0.42, 0.98], a: 0.11, b: 0.055 },
    ],
    { seg: 20, sub: 4 },
  )
  // front mudguard
  b.tint(SLOT.paint, GLOSS, 0.92)
  b.surface(14, 4, (u, v) => {
    const a = ((-12 + 172 * u) * Math.PI) / 180
    const x = (v - 0.5) * 0.15
    const r = R + 0.04 - x * x * 3
    return [x, 0.63 + r * Math.cos(a), R + r * Math.sin(a)]
  })
  b.paint(STEEL, GLOSS)
  b.both(() => b.tube([[0.07, 0.63, R], [0.075, 0.6, 0.42]], 0.016, { sub: 1 }))

  // handlebar, headlamp and mirrors
  b.tint(SLOT.paint, GLOSS)
  b.rbox(0, 0.4, 1.035, 0.3, 0.17, 0.13, 0.055, 3)
  b.paint('#fff3cf', EMISSIVE)
  b.ellipsoid([0, 0.475, 1.03], [0.08, 0.028, 0.045], { nu: 14, nv: 8 })
  b.both(() => {
    b.paint(STEEL, GLOSS)
    b.tube([[0.12, 0.38, 1.05], [0.22, 0.365, 1.055], [0.36, 0.3, 1.05]], 0.012, { seg: 6 })
    b.paint(DARK)
    b.tube([[0.235, 0.358, 1.055], [0.375, 0.295, 1.05]], 0.02, { seg: 8, sub: 1 })
    b.tube([[0.2, 0.38, 1.08], [0.25, 0.4, 1.17], [0.285, 0.4, 1.235]], 0.007, { seg: 5 })
    b.ellipsoid([0.3, 0.4, 1.27], [0.06, 0.014, 0.04], { nu: 14, nv: 8 })
    b.paint('#d9e6ee', GLOSS)
    b.ellipsoid([0.3, 0.39, 1.27], [0.05, 0.012, 0.032], { nu: 12, nv: 6 })
  })

  // footboard and engine
  b.paint(DARK)
  b.rbox(0, 0.24, 0.325, 0.37, 0.48, 0.05, 0.02)
  b.tint(SLOT.paint, GLOSS, 0.8)
  b.rbox(0, 0.24, 0.285, 0.33, 0.46, 0.06, 0.025)
  b.paint('#3a3d46')
  b.rbox(0, -0.42, 0.3, 0.2, 0.5, 0.2, 0.05)
  b.paint('#8e949e', GLOSS)
  b.tube([[0.12, -0.2, 0.25], [0.16, -0.5, 0.25], [0.17, -0.78, 0.29]], [0.03, 0.05, 0.05], { seg: 10 })
  b.paint(DARK)
  b.cylinder([0.17, -0.8, 0.293], [0.172, -0.87, 0.3], 0.036, 0.034, 10)

  // rear body
  b.tint(SLOT.paint, GLOSS)
  b.loft(
    'y',
    [
      { at: [0, 0.07, 0.5], a: 0.12, b: 0.15, n: 2.6 },
      { at: [0, -0.06, 0.53], a: 0.165, b: 0.19, n: 2.8 },
      { at: [0, -0.32, 0.555], a: 0.2, b: 0.19, n: 2.8 },
      { at: [0, -0.62, 0.585], a: 0.19, b: 0.16, n: 2.6 },
      { at: [0, -0.84, 0.63], a: 0.14, b: 0.11, n: 2.4 },
      { at: [0, -0.92, 0.65], a: 0.09, b: 0.07 },
    ],
    { seg: 20, sub: 4 },
  )
  // a paler flash along each side panel
  b.tint(SLOT.accent, GLOSS)
  b.both(() =>
    b.surface(10, 1, (u, v) => {
      const y = -0.12 - 0.62 * u
      return [0.205 - 0.03 * u * u + (v - 0.5) * 0.006, y, 0.56 + 0.06 * u + (v - 0.5) * (0.05 - 0.03 * u)]
    }),
  )

  // seat, rail, tail lamp, plate holder
  b.paint('#23252b')
  b.loft(
    'y',
    [
      { at: [0, 0.13, 0.745], a: 0.09, b: 0.03, n: 2.6 },
      { at: [0, 0.02, 0.765], a: 0.14, b: 0.045, n: 3 },
      { at: [0, -0.26, 0.77], a: 0.155, b: 0.05, n: 3 },
      { at: [0, -0.52, 0.79], a: 0.15, b: 0.05, n: 3 },
      { at: [0, -0.8, 0.79], a: 0.11, b: 0.04, n: 2.6 },
    ],
    { seg: 16, sub: 3 },
  )
  b.paint(STEEL, GLOSS)
  b.tube([[-0.13, -0.66, 0.79], [-0.14, -0.88, 0.83], [0, -0.97, 0.845], [0.14, -0.88, 0.83], [0.13, -0.66, 0.79]], 0.013, { seg: 6 })
  b.paint('#e3242b', EMISSIVE)
  b.rbox(0, -0.955, 0.66, 0.19, 0.05, 0.05, 0.02)
  b.paint('#ff9d1c', EMISSIVE)
  b.both(() => b.ellipsoid([0.125, -0.93, 0.645], [0.025, 0.02, 0.018], { nu: 8, nv: 6 }))
  b.paint(DARK)
  b.rbox(0, -0.93, 0.475, 0.225, 0.02, 0.16, 0.008, 1)
  b.surface(8, 2, (u, v) => {
    const a = ((20 + 95 * u) * Math.PI) / 180
    return [(v - 0.5) * 0.13, -0.62 - (R + 0.05) * Math.sin(a), R + (R + 0.05) * Math.cos(a)]
  })
}

/* ------------------------------------------------------------------- people */

/** Someone sitting on a two-wheeler, without the head. Seat 0 rides, the others hold on. */
function seated(b: MeshBuilder, seat: 0 | 1 | 2, kurta: boolean, phone = false) {
  const h = HIP_Y[seat]
  const lift = seat === 0 ? 0 : 0.03
  const lean = seat === 0 ? 0.1 : 0.06
  const Z = (z: number) => z + lift

  // legs first: thigh, shin, foot
  const knee: V3 = seat === 0 ? [0.15, h + 0.37, Z(0.765)] : [0.225, h + 0.27, Z(0.68)]
  const ankle: V3 = seat === 0 ? [0.12, h + 0.33, 0.43] : [0.215, h + 0.12, 0.36]
  b.both(() => {
    b.tint(SLOT.trousers)
    b.tube([[0.085, h + 0.0, Z(0.82)], knee], [0.095, 0.072], { seg: 10, sub: 3 })
    b.tube([knee, ankle], [0.07, 0.048], { seg: 10, sub: 3 })
    b.tint(SLOT.skin)
    b.tube([ankle, [ankle[0], ankle[1] + 0.01, ankle[2] - 0.04]], 0.036, { seg: 8, sub: 1 })
    b.paint('#2f2623')
    b.rbox(ankle[0], ankle[1] + 0.06, ankle[2] - 0.065, 0.085, 0.24, 0.055, 0.025)
  })

  // torso
  b.tint(SLOT.shirt)
  b.loft(
    'z',
    [
      { at: [0, h - 0.01, Z(0.76)], a: 0.165, b: 0.13, n: 2.5 },
      { at: [0, h, Z(0.9)], a: 0.16, b: 0.12, n: 2.5 },
      { at: [0, h + lean * 0.25, Z(1.08)], a: 0.18, b: 0.12, n: 2.5 },
      { at: [0, h + lean * 0.55, Z(1.24)], a: 0.2, b: 0.11, n: 2.5 },
      { at: [0, h + lean * 0.75, Z(1.335)], a: 0.165, b: 0.085, n: 2.4 },
      { at: [0, h + lean * 0.85, Z(1.39)], a: 0.075, b: 0.06 },
    ],
    { seg: 18, sub: 3 },
  )
  if (kurta) {
    // the long top falls over the thighs
    b.loft(
      'y',
      [
        { at: [0, h - 0.13, Z(0.74)], a: 0.17, b: 0.1, n: 2.6 },
        { at: [0, h + 0.05, Z(0.75)], a: 0.215, b: 0.105, n: 2.6 },
        { at: [0, h + 0.22, Z(0.72)], a: 0.25, b: 0.085, n: 2.6 },
      ],
      { seg: 16, sub: 3 },
    )
  }

  // arms
  const sh: V3 = [0.185, h + lean * 0.65, Z(1.3)]
  const elbow: V3 = seat === 0 ? [0.29, h + 0.2, 1.1] : [0.27, h + 0.14, Z(1.08)]
  const hand: V3 = seat === 0 ? [0.3, 0.33, 1.075] : [0.17, h + 0.33, Z(1.03)]
  const oneArm = (sh: V3, elbow: V3, hand: V3) => {
    const mid: V3 = [sh[0] + (elbow[0] - sh[0]) * 0.62, sh[1] + (elbow[1] - sh[1]) * 0.62, sh[2] + (elbow[2] - sh[2]) * 0.62]
    b.tint(SLOT.shirt)
    b.tube([sh, mid], [0.062, 0.054], { seg: 10, sub: 3 })
    b.tint(SLOT.skin)
    b.tube([mid, elbow, hand], [0.042, 0.04, 0.03], { seg: 8, sub: 4 })
    b.ellipsoid(hand, [0.036, 0.045, 0.034], { nu: 10, nv: 8 })
  }
  if (phone) {
    // the left hand holds a phone to the ear, the right one stays on the throttle
    oneArm(sh, elbow, hand)
    oneArm([-sh[0], sh[1], sh[2]], [-0.42, h + 0.16, 1.27], [-0.205, 0.15, 1.5])
    b.paint('#15171c', GLOSS)
    b.rbox(-0.172, 0.15, 1.545, 0.022, 0.085, 0.175, 0.008)
  } else b.both(() => oneArm(sh, elbow, hand))
  b.tube([[0, h + lean * 0.82, Z(1.36)], [0, h + lean * 1.0, Z(1.46)]], 0.05, { seg: 10, sub: 1 })
}

/** Bare head centred on the origin, facing +Y. */
function head(b: MeshBuilder, long: boolean) {
  b.tint(SLOT.skin)
  b.ellipsoid([0, 0.005, 0], [0.083, 0.097, 0.118], { nu: 22, nv: 16 })
  b.both(() => b.ellipsoid([0.083, 0, -0.005], [0.014, 0.024, 0.032], { nu: 8, nv: 6 }))
  b.ellipsoid([0, 0.1, -0.012], [0.015, 0.018, 0.022], { nu: 8, nv: 6 })
  b.paint('#1d1715')
  b.both(() => b.ellipsoid([0.032, 0.092, 0.018], [0.011, 0.008, 0.012], { nu: 8, nv: 6 }))
  b.tint(SLOT.hair)
  b.both(() => b.ellipsoid([0.033, 0.094, 0.042], [0.02, 0.006, 0.005], { nu: 8, nv: 4 }))
  if (!long) b.ellipsoid([0, 0.102, -0.04], [0.03, 0.01, 0.008], { nu: 10, nv: 4 })
  // hair: a cap that comes down lower at the back than at the forehead
  b.ellipsoid([0, -0.006, 0.012], [0.093, 0.105, 0.122], {
    nu: 28,
    nv: 10,
    el: (az) => {
      const k = (1 - Math.cos((az * Math.PI) / 180)) / 2
      return [34 - 78 * Math.pow(k, 0.8), 90]
    },
  })
  if (long) {
    b.ellipsoid([0, -0.07, 0.0], [0.07, 0.06, 0.08], { nu: 14, nv: 10 })
    b.tube([[0, -0.1, -0.04], [0, -0.15, -0.16], [0, -0.165, -0.32], [0.01, -0.16, -0.5]], [0.036, 0.034, 0.028, 0.014], { seg: 8 })
    b.paint('#f4f1e4')
    // a string of jasmine
    b.tube([[-0.06, -0.12, 0.02], [0, -0.15, -0.01], [0.06, -0.12, 0.02]], 0.018, { seg: 6 })
  }
}

/** Full-face helmet centred on the head, facing +Y. */
function helmet(b: MeshBuilder) {
  b.tint(SLOT.helmet, GLOSS)
  b.ellipsoid([0, 0, 0.012], [0.137, 0.162, 0.158], { nu: 28, nv: 16, el: [-58, 90] })
  b.paint('#1b1d22')
  b.ellipsoid([0, 0, 0.012], [0.134, 0.158, 0.15], { nu: 22, nv: 3, el: [-90, -57] })
  // visor
  b.paint('#20242c', GLOSS)
  b.ellipsoid([0, 0.003, 0.014], [0.14, 0.165, 0.16], { nu: 18, nv: 8, az: [-72, 72], el: (az) => [-12 + Math.abs(az) * 0.05, 34 - Math.abs(az) * 0.16] })
  // stripe over the top
  b.tint(SLOT.accent, GLOSS)
  b.ellipsoid([0, 0, 0.012], [0.139, 0.165, 0.161], { nu: 4, nv: 18, az: [-9, 9], el: [38, 90] })
  b.ellipsoid([0, 0, 0.012], [0.139, 0.165, 0.161], { nu: 4, nv: 18, az: [171, 189], el: [-30, 90] })
}

/** Standing body without legs, arms or head: those are drawn apart so they can swing. */
function walker(b: MeshBuilder) {
  b.tint(SLOT.shirt)
  b.loft(
    'z',
    [
      { at: [0, 0, 0.8], a: 0.155, b: 0.1, n: 2.4 },
      { at: [0, 0, 0.98], a: 0.15, b: 0.095, n: 2.4 },
      { at: [0, 0.005, 1.18], a: 0.18, b: 0.105, n: 2.5 },
      { at: [0, 0.005, 1.34], a: 0.185, b: 0.095, n: 2.5 },
      { at: [0, 0, 1.42], a: 0.12, b: 0.07, n: 2.3 },
      { at: [0, 0, 1.455], a: 0.06, b: 0.05 },
    ],
    { seg: 16, sub: 3 },
  )
  b.tint(SLOT.skin)
  b.tube([[0, 0, 1.43], [0, 0.005, 1.5]], 0.046, { seg: 8, sub: 1 })
}

/** Leg hinged at its top. */
function leg(b: MeshBuilder) {
  b.tint(SLOT.trousers)
  b.tube([[0, 0, 0], [0, 0.015, -0.4], [0, -0.005, -0.74]], [0.085, 0.066, 0.05], { seg: 10 })
  b.paint('#3a2d27')
  b.rbox(0, 0.045, -0.8, 0.085, 0.24, 0.06, 0.025)
}

/** Arm hinged at the shoulder. */
function arm(b: MeshBuilder) {
  b.tint(SLOT.shirt)
  b.tube([[0, 0, 0], [0.012, -0.005, -0.2]], [0.056, 0.05], { seg: 8, sub: 2 })
  b.tint(SLOT.skin)
  b.tube([[0.012, -0.005, -0.19], [0.016, 0.005, -0.3], [0.01, 0.06, -0.54]], [0.038, 0.035, 0.028], { seg: 8 })
  b.ellipsoid([0.01, 0.07, -0.57], [0.026, 0.032, 0.045], { nu: 8, nv: 6 })
}

/** A woman in a saree: the drape is one solid shape, so only the arms swing. */
function saree(b: MeshBuilder) {
  b.tint(SLOT.shirt)
  b.loft(
    'z',
    [
      { at: [0, 0.01, 0.03], a: 0.2, b: 0.17, n: 2.2 },
      { at: [0, 0, 0.45], a: 0.185, b: 0.145, n: 2.3 },
      { at: [0, 0, 0.82], a: 0.165, b: 0.12, n: 2.4 },
      { at: [0, 0, 1.0], a: 0.14, b: 0.098, n: 2.4 },
    ],
    { seg: 18, sub: 3 },
  )
  b.tint(SLOT.accent)
  b.loft('z', [{ at: [0, 0.01, 0.02], a: 0.206, b: 0.176, n: 2.2 }, { at: [0, 0.01, 0.1], a: 0.204, b: 0.173, n: 2.2 }], { seg: 18, sub: 1 })
  b.loft(
    'z',
    [
      { at: [0, 0, 1.02], a: 0.14, b: 0.095, n: 2.4 },
      { at: [0, 0.005, 1.2], a: 0.165, b: 0.1, n: 2.5 },
      { at: [0, 0.005, 1.33], a: 0.168, b: 0.088, n: 2.5 },
      { at: [0, 0, 1.41], a: 0.1, b: 0.065, n: 2.3 },
      { at: [0, 0, 1.445], a: 0.055, b: 0.048 },
    ],
    { seg: 16, sub: 3 },
  )
  // the end of the saree, over the left shoulder and down the back
  b.tint(SLOT.shirt, MATTE, 0.9)
  b.surface(6, 12, (u, v) => {
    const w = (u - 0.5) * (0.12 + 0.1 * v)
    if (v < 0.5) {
      const t = v * 2
      return [-0.12 + 0.24 * (1 - t) * 0.9 + w * 0.5, 0.11 + 0.01 * Math.sin(t * 3), 0.98 + 0.43 * t + w * 0.4]
    }
    const t = (v - 0.5) * 2
    return [-0.11 + w, 0.09 - 0.2 * Math.min(1, t * 3) - 0.02 * t, 1.42 - 0.72 * t * t]
  })
  b.tint(SLOT.skin)
  b.tube([[0, 0, 1.42], [0, 0.005, 1.49]], 0.042, { seg: 8, sub: 1 })
}

/* ------------------------------------------------------------ other traffic */

/** Auto-rickshaw: yellow body, dark hood, driver inside. */
function auto(b: MeshBuilder) {
  b.wheel([0, 0.98, 0.21], 0.21, 0.11)
  b.both(() => b.wheel([0.58, -0.82, 0.21], 0.21, 0.12))
  // tub and nose
  b.tint(SLOT.paint, GLOSS)
  b.loft(
    'y',
    [
      { at: [0, 1.2, 0.56], a: 0.17, b: 0.26, n: 2.8 },
      { at: [0, 1.0, 0.6], a: 0.34, b: 0.32, n: 3 },
      { at: [0, 0.68, 0.56], a: 0.5, b: 0.3, n: 3.4 },
      { at: [0, 0.4, 0.42], a: 0.6, b: 0.16, n: 4 },
      { at: [0, 0.0, 0.42], a: 0.66, b: 0.16, n: 4 },
      { at: [0, -0.35, 0.5], a: 0.67, b: 0.24, n: 4 },
      { at: [0, -1.0, 0.54], a: 0.66, b: 0.28, n: 4 },
      { at: [0, -1.28, 0.56], a: 0.62, b: 0.26, n: 3.6 },
    ],
    { seg: 26, sub: 3 },
  )
  // hood
  b.tint(SLOT.accent)
  b.loft(
    'y',
    [
      { at: [0, 0.78, 1.62], a: 0.48, b: 0.05, n: 2.6 },
      { at: [0, 0.4, 1.66], a: 0.58, b: 0.08, n: 3 },
      { at: [0, -0.4, 1.68], a: 0.62, b: 0.09, n: 3.2 },
      { at: [0, -1.0, 1.62], a: 0.6, b: 0.12, n: 3.2 },
    ],
    { seg: 22, sub: 3 },
  )
  b.loft(
    'z',
    [
      { at: [0, -1.12, 0.72], a: 0.63, b: 0.12, n: 5 },
      { at: [0, -1.1, 1.2], a: 0.62, b: 0.12, n: 5 },
      { at: [0, -1.02, 1.62], a: 0.58, b: 0.12, n: 4 },
    ],
    { seg: 22, sub: 2 },
  )
  b.paint('#39414b', GLOSS)
  b.rbox(0, -1.225, 1.22, 0.62, 0.03, 0.26, 0.012)
  // side posts, windscreen
  b.paint(DARK)
  b.both(() => {
    b.tube([[0.4, 0.92, 0.86], [0.46, 0.74, 1.6]], 0.02, { seg: 6, sub: 1 })
    b.tube([[0.63, -0.42, 0.7], [0.6, -0.42, 1.64]], 0.018, { seg: 6, sub: 1 })
  })
  b.paint('#b9d3dc', GLOSS)
  b.poly([[-0.4, 0.93, 0.88], [0.4, 0.93, 0.88], [0.45, 0.76, 1.58], [-0.45, 0.76, 1.58]])
  b.paint('#fff3cf', EMISSIVE)
  b.ellipsoid([0, 1.2, 0.74], [0.075, 0.03, 0.075], { nu: 14, nv: 8 })
  // seats and driver
  b.paint('#4b3a36')
  b.rbox(0, -0.72, 0.78, 1.1, 0.42, 0.16, 0.05)
  b.rbox(0, 0.3, 0.72, 0.62, 0.3, 0.16, 0.05)
  b.paint('#a98a5a')
  b.loft('z', [{ at: [0, 0.26, 0.78], a: 0.17, b: 0.12, n: 2.5 }, { at: [0, 0.3, 1.1], a: 0.19, b: 0.12, n: 2.5 }, { at: [0, 0.33, 1.28], a: 0.1, b: 0.07 }], { seg: 14 })
  b.paint('#7b4c33')
  b.ellipsoid([0, 0.36, 1.43], [0.083, 0.096, 0.115], { nu: 14, nv: 10 })
  b.paint('#1a1512')
  b.ellipsoid([0, 0.35, 1.445], [0.092, 0.104, 0.118], { nu: 18, nv: 8, el: (az) => [30 - 70 * ((1 - Math.cos((az * Math.PI) / 180)) / 2), 90] })
  b.paint('#e3242b', EMISSIVE)
  b.both(() => b.rbox(0.5, -1.3, 0.6, 0.1, 0.04, 0.08, 0.015))
  b.paint(DARK)
  b.rbox(0, -1.3, 0.34, 1.2, 0.08, 0.08, 0.02)
}

function car(b: MeshBuilder) {
  b.both(() => {
    b.wheel([0.76, 1.28, 0.31], 0.31, 0.2)
    b.wheel([0.76, -1.26, 0.31], 0.31, 0.2)
  })
  b.tint(SLOT.paint, GLOSS)
  b.loft(
    'y',
    [
      { at: [0, 2.06, 0.5], a: 0.7, b: 0.2, n: 3.6 },
      { at: [0, 1.75, 0.58], a: 0.83, b: 0.3, n: 4 },
      { at: [0, 1.0, 0.63], a: 0.87, b: 0.35, n: 4.4 },
      { at: [0, -0.9, 0.65], a: 0.88, b: 0.37, n: 4.4 },
      { at: [0, -1.75, 0.65], a: 0.86, b: 0.36, n: 4.2 },
      { at: [0, -2.03, 0.62], a: 0.78, b: 0.28, n: 3.8 },
    ],
    { seg: 28, sub: 3 },
  )
  // cabin glass, then the roof on top
  b.paint('#2b333d', GLOSS)
  b.loft(
    'z',
    [
      { at: [0, -0.42, 0.95], a: 0.8, b: 1.42, n: 5 },
      { at: [0, -0.5, 1.18], a: 0.74, b: 1.18, n: 5 },
      { at: [0, -0.56, 1.41], a: 0.65, b: 0.92, n: 4.6 },
    ],
    { seg: 28, sub: 3, caps: ['flat', 'flat'] },
  )
  b.tint(SLOT.paint, GLOSS)
  b.loft('z', [{ at: [0, -0.56, 1.395], a: 0.655, b: 0.93, n: 4.6 }, { at: [0, -0.57, 1.46], a: 0.61, b: 0.86, n: 4.2 }, { at: [0, -0.58, 1.49], a: 0.45, b: 0.68, n: 3.6 }], { seg: 28, sub: 2, caps: ['none', 'flat'] })
  b.both(() => b.tube([[0.8, -0.2, 0.96], [0.66, -0.36, 1.42]], 0.035, { seg: 6, sub: 1 }))
  b.paint('#fff3cf', EMISSIVE)
  b.both(() => b.ellipsoid([0.6, 1.98, 0.64], [0.16, 0.07, 0.07], { nu: 12, nv: 8 }))
  b.paint('#e3242b', EMISSIVE)
  b.both(() => b.rbox(0.68, -2.0, 0.78, 0.2, 0.06, 0.13, 0.025))
  b.paint(DARK)
  b.rbox(0, 2.0, 0.36, 1.36, 0.1, 0.14, 0.04)
  b.rbox(0, -2.0, 0.4, 1.4, 0.1, 0.14, 0.04)
  b.paint('#f3f4ee')
  b.rbox(0, -2.075, 0.62, 0.5, 0.015, 0.11, 0.005, 1)
  b.both(() => {
    b.tint(SLOT.paint, GLOSS)
    b.rbox(0.94, 0.62, 1.0, 0.16, 0.1, 0.12, 0.04)
  })
}

/** Town bus: tall windows, a cream band, an amber route board. */
function bus(b: MeshBuilder) {
  const L = 10.8
  b.both(() => {
    b.wheel([1.08, 3.3, 0.48], 0.48, 0.28)
    b.wheel([1.08, -2.7, 0.48], 0.48, 0.28)
  })
  b.tint(SLOT.paint, GLOSS)
  b.rbox(0, 0, 0.98, 2.5, L, 1.3, 0.14, 3)
  b.tint(SLOT.accent, GLOSS)
  b.rbox(0, 0, 1.5, 2.515, L + 0.015, 0.2, 0.05, 2)
  b.paint('#2b3440', GLOSS)
  b.rbox(0, 0, 2.1, 2.44, L - 0.1, 1.06, 0.12, 2)
  b.tint(SLOT.paint, GLOSS)
  b.rbox(0, 0, 2.88, 2.5, L, 0.56, 0.2, 3)
  // window posts
  b.both(() => {
    for (let i = 0; i < 8; i++) b.box(1.235, -4.6 + i * 1.28, 2.12, 0.05, 0.12, 1.0)
  })
  b.both(() => b.box(0.62, -L / 2 + 0.06, 2.1, 0.08, 0.06, 1.0))
  b.paint('#ffb21c', EMISSIVE)
  b.rbox(0, L / 2 + 0.005, 2.83, 1.5, 0.04, 0.2, 0.02, 1)
  b.rbox(0, -L / 2 - 0.005, 2.83, 0.9, 0.04, 0.18, 0.02, 1)
  b.paint('#fff3cf', EMISSIVE)
  b.both(() => b.ellipsoid([0.92, L / 2, 0.82], [0.16, 0.05, 0.11], { nu: 12, nv: 8 }))
  b.paint('#e3242b', EMISSIVE)
  b.both(() => b.rbox(1.05, -L / 2 - 0.005, 0.95, 0.18, 0.04, 0.26, 0.02))
  b.paint(DARK)
  b.rbox(0, L / 2, 0.45, 2.3, 0.14, 0.22, 0.05)
  b.rbox(0, -L / 2, 0.45, 2.3, 0.14, 0.22, 0.05)
  b.paint('#f3f4ee')
  b.rbox(0, -L / 2 - 0.02, 0.72, 0.56, 0.02, 0.15, 0.005, 1)
  b.paint('#d9dde2')
  b.rbox(0, 0.6, 3.2, 1.3, 2.2, 0.14, 0.05)
}

/** Goods lorry with the painted cab and striped tailboard seen all over South India. */
function truck(b: MeshBuilder) {
  b.both(() => {
    b.wheel([0.98, 2.5, 0.46], 0.46, 0.26)
    b.wheel([0.98, -1.9, 0.46], 0.46, 0.34)
  })
  b.paint('#3a3d46')
  b.rbox(0, 0, 0.72, 1.1, 7.0, 0.24, 0.04)
  b.tint(SLOT.accent, GLOSS)
  b.rbox(0, 2.75, 1.55, 2.3, 1.7, 1.75, 0.16, 3, [0.94, 0.86], -0.06)
  b.paint('#2b3440', GLOSS)
  b.rbox(0, 3.55, 1.95, 1.95, 0.08, 0.62, 0.05, 2, [0.94, 1], -0.09)
  b.both(() => b.rbox(1.12, 2.85, 1.95, 0.06, 0.9, 0.55, 0.02))
  b.paint('#ffcc33')
  b.rbox(0, 3.05, 2.6, 2.1, 1.0, 0.36, 0.1, 2)
  b.tint(SLOT.paint)
  b.rbox(0, -0.95, 1.8, 2.42, 5.3, 1.85, 0.06, 2)
  b.tint(SLOT.paint, MATTE, 0.7)
  b.both(() => {
    for (let i = 0; i < 6; i++) b.box(1.23, -3.3 + i * 0.95, 1.8, 0.05, 0.1, 1.8)
  })
  const stripes = ['#ffcc33', '#1c6dd0', '#ffffff', '#e3242b', '#ffcc33']
  stripes.forEach((c, i) => {
    b.paint(c)
    b.box(0, -3.62, 1.12 + i * 0.16, 2.3, 0.04, 0.15)
  })
  b.paint('#e3242b', EMISSIVE)
  b.both(() => b.rbox(0.95, -3.64, 0.86, 0.22, 0.05, 0.14, 0.02))
  b.paint('#f3f4ee')
  b.rbox(0, -3.66, 0.86, 0.56, 0.02, 0.15, 0.005, 1)
  b.paint('#fff3cf', EMISSIVE)
  b.both(() => b.ellipsoid([0.82, 3.62, 1.05], [0.14, 0.05, 0.12], { nu: 12, nv: 8 }))
}

function bicycle(b: MeshBuilder) {
  for (const y of [0.52, -0.52]) {
    b.paint('#24262c')
    b.surface(26, 6, (u, v) => {
      const a = u * Math.PI * 2
      const q = v * Math.PI * 2
      const r = 0.33 + 0.018 * Math.cos(q)
      return [0.018 * Math.sin(q), y + r * Math.cos(a), 0.35 + r * Math.sin(a)]
    })
    b.paint('#aeb4bc')
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI
      b.cylinder([0, y - 0.32 * Math.cos(a), 0.35 - 0.32 * Math.sin(a)], [0, y + 0.32 * Math.cos(a), 0.35 + 0.32 * Math.sin(a)], 0.004, 0.004, 4)
    }
  }
  b.tint(SLOT.paint, GLOSS)
  const f = (a: V3, c: V3) => b.tube([a, c], 0.018, { seg: 6, sub: 1 })
  f([0, 0.42, 0.86], [0, -0.18, 0.82])
  f([0, 0.42, 0.8], [0, -0.02, 0.32])
  f([0, -0.2, 0.9], [0, -0.02, 0.32])
  f([0, -0.18, 0.82], [0, -0.52, 0.35])
  f([0, -0.02, 0.32], [0, -0.52, 0.35])
  f([0, 0.39, 0.95], [0, 0.52, 0.35])
  b.paint(STEEL, GLOSS)
  b.tube([[-0.27, 0.26, 1.02], [-0.12, 0.4, 1.0], [0.12, 0.4, 1.0], [0.27, 0.26, 1.02]], 0.013, { seg: 6 })
  b.paint(DARK)
  b.rbox(0, -0.22, 0.93, 0.15, 0.26, 0.06, 0.028)
}

/** Cyclist, drawn over the bicycle. */
function cyclist(b: MeshBuilder) {
  b.tint(SLOT.shirt)
  b.loft('z', [{ at: [0, -0.2, 0.92], a: 0.15, b: 0.11, n: 2.5 }, { at: [0, -0.12, 1.16], a: 0.17, b: 0.11, n: 2.5 }, { at: [0, -0.02, 1.38], a: 0.16, b: 0.09, n: 2.5 }, { at: [0, 0.02, 1.45], a: 0.07, b: 0.06 }], { seg: 16 })
  b.both(() => {
    b.tint(SLOT.trousers)
    b.tube([[0.08, -0.18, 0.95], [0.11, 0.16, 0.78]], [0.085, 0.06], { seg: 8, sub: 2 })
    b.tube([[0.11, 0.16, 0.78], [0.11, 0.04, 0.4]], [0.058, 0.042], { seg: 8, sub: 2 })
    b.paint('#3a2d27')
    b.rbox(0.11, 0.08, 0.33, 0.08, 0.23, 0.055, 0.022)
    b.tint(SLOT.shirt)
    b.tube([[0.17, -0.02, 1.36], [0.22, 0.1, 1.22]], [0.054, 0.046], { seg: 8, sub: 2 })
    b.tint(SLOT.skin)
    b.tube([[0.22, 0.1, 1.22], [0.25, 0.26, 1.05]], [0.036, 0.028], { seg: 8, sub: 2 })
  })
  b.tube([[0, 0.02, 1.42], [0, 0.06, 1.52]], 0.046, { seg: 8, sub: 1 })
}

/* ------------------------------------------------------------------- plants */

/** Coconut palm. The trunk leans a little; the crown is drawn as folded leaves. */
export function palm(b: MeshBuilder, height: number, lean: number, turn: number, rnd: () => number) {
  const top: V3 = [lean, lean * 0.2, height]
  b.at({ rz: turn }, () => {
    const rings = 9
    for (let i = 0; i < rings; i++) {
      const t0 = i / rings
      const t1 = (i + 1) / rings
      const p = (t: number): V3 => [lean * t * t, lean * 0.2 * t * t, height * t]
      b.paint(i % 2 ? '#a98663' : '#b89470')
      b.cylinder(p(t0), p(t1), 0.2 - 0.09 * t0, 0.195 - 0.09 * t1, 8)
    }
    const n = 13
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.35
      const up = i % 3 === 0 ? 0.95 : i % 3 === 1 ? 0.55 : 0.12
      const len = 3.1 + rnd() * 0.9
      const drop = 1.5 + rnd() * 0.8 + (1 - up) * 0.5
      const dir: V3 = [Math.cos(a), Math.sin(a), 0]
      const side: V3 = [-Math.sin(a), Math.cos(a), 0]
      const seg = 11
      const spine = (t: number): V3 => {
        const r = len * (t - 0.1 * t * t)
        return [top[0] + dir[0] * r, top[1] + dir[1] * r, top[2] + up * 1.9 * t - drop * 2.0 * t * t]
      }
      const width = (t: number, odd: boolean) => 0.62 * Math.sin(Math.PI * Math.min(1, 0.14 + 0.82 * t)) * (odd ? 1 : 0.62)
      for (const s of [1, -1]) {
        for (let k = 0; k < seg; k++) {
          const t0 = k / seg
          const t1 = (k + 1) / seg
          const a0 = spine(t0)
          const a1 = spine(t1)
          const w0 = width(t0, k % 2 === 1) * s
          const w1 = width(t1, k % 2 === 0) * s
          const o = (p: V3, w: number): V3 => [p[0] + side[0] * w, p[1] + side[1] * w, p[2] - Math.abs(w) * 0.75]
          b.paint(k < 3 ? '#3f7d3a' : k < 7 ? '#5a9a3f' : '#7cb548', LEAF)
          b.poly([a0, a1, o(a1, w1), o(a0, w0)])
        }
      }
    }
    b.paint('#d99a2b')
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3
      b.ellipsoid([top[0] + Math.cos(a) * 0.24, top[1] + Math.sin(a) * 0.24, top[2] - 0.22], [0.14, 0.14, 0.17], { nu: 8, nv: 6 })
    }
  })
}

/** Broad shade tree: rounded clumps of leaves on a short trunk. */
export function shadeTree(b: MeshBuilder, size: number, rnd: () => number) {
  b.paint('#7d5f49')
  b.tube([[0, 0, 0], [0.05, 0.03, size * 0.25], [0, 0, size * 0.5]], [0.2, 0.15, 0.1], { seg: 8 })
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + rnd()
    b.tube([[0, 0, size * 0.36], [Math.cos(a) * size * 0.14, Math.sin(a) * size * 0.14, size * 0.52], [Math.cos(a) * size * 0.28, Math.sin(a) * size * 0.28, size * 0.62]], [0.09, 0.07, 0.04], { seg: 6 })
  }
  const greens = ['#3f8a48', '#4d9c4b', '#62ad50', '#377a45']
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4
    const r = size * 0.36 * Math.sqrt((i + 0.4) / 11)
    const z = size * (0.66 + 0.2 * (1 - r / (size * 0.36)) + 0.05 * (rnd() - 0.5))
    const q = size * (0.15 + 0.06 * rnd())
    b.paint(greens[i % greens.length], LEAF)
    b.ellipsoid([Math.cos(a) * r, Math.sin(a) * r, z], [q, q, q * 0.78], { nu: 9, nv: 6 })
  }
}

/** Median planting: green with bougainvillea. */
export function bush(b: MeshBuilder, x: number, y: number, rnd: () => number) {
  const flower = rnd() > 0.45
  for (let i = 0; i < 4; i++) {
    const q = 0.2 + rnd() * 0.14
    b.paint(['#4b9449', '#3d8246', '#5ba350'][i % 3], LEAF)
    b.ellipsoid([x + (rnd() - 0.5) * 0.3, y + (i - 1.5) * 0.28, 0.32 + rnd() * 0.12], [q, q * 1.15, q], { nu: 8, nv: 5 })
  }
  if (flower)
    for (let i = 0; i < 7; i++) {
      const q = 0.07 + rnd() * 0.06
      b.paint(i % 3 ? '#e2458f' : '#f078b4', LEAF)
      b.ellipsoid([x + (rnd() - 0.5) * 0.5, y + (rnd() - 0.5) * 1.1, 0.5 + rnd() * 0.2], [q, q, q], { nu: 6, nv: 4 })
    }
}

/* ---------------------------------------------------------------- registry */

const BUILD = {
  scooter,
  rider: (b: MeshBuilder) => seated(b, 0, false),
  riderPhone: (b: MeshBuilder) => seated(b, 0, false, true),
  pillion: (b: MeshBuilder) => seated(b, 1, false),
  pillionKurta: (b: MeshBuilder) => seated(b, 1, true),
  third: (b: MeshBuilder) => seated(b, 2, false),
  head: (b: MeshBuilder) => head(b, false),
  headLong: (b: MeshBuilder) => head(b, true),
  helmet,
  walker,
  leg,
  arm,
  saree,
  auto,
  car,
  bus,
  truck,
  bicycle,
  cyclist,
} satisfies Record<string, (b: MeshBuilder) => void>

export type ModelName = keyof typeof BUILD
export const MODEL_NAMES = Object.keys(BUILD) as ModelName[]

const cache = new Map<ModelName, MeshData>()

export function model(name: ModelName): MeshData {
  let m = cache.get(name)
  if (!m) {
    const b = new MeshBuilder()
    BUILD[name](b)
    m = b.build()
    cache.set(name, m)
  }
  return m
}

export { SHEET }
