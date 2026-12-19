/** The same rules as engine/photo.py: from what the models saw to a violation and a clean number. */
import type { Box, PhotoViolation, SeenBike } from './types'

export const SURE = { bike: 0.4, head: 0.35, bare: 0.5, phone: 0.5, plate: 0.4, three: 0.7, read: 0.8 }

/** x1, y1, x2, y2, how sure, class, and for heads: which look (0 colour, 1 black and white) */
export type Row = number[]

const size = (r: Row) => (r[2] - r[0]) * (r[3] - r[1])

/** Overlap of two boxes: shared area / joined area, or / area of the smaller box. */
export function cover(a: Row, b: Row, ofSmaller = false): number {
  const shared = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]))
  return shared / ((ofSmaller ? Math.min(size(a), size(b)) : size(a) + size(b) - shared) + 1e-9)
}

/** Keeps the surest box of each thing. */
export function singles(rows: Row[], least: number, sameKind = false, ofSmaller = false): Row[] {
  const left = [...rows].sort((a, b) => b[4] - a[4])
  const kept: Row[] = []
  for (const r of left) if (!kept.some((k) => cover(k, r, ofSmaller) > least && (!sameKind || k[5] === r[5]))) kept.push(r)
  return kept
}

const BIKE = 0
const BARE = 1
const HELMET = 2

/**
 * The heads of the people on this bike. Each is looked at in colour and in black and white: a black
 * helmet can look like hair in one of them, but seldom in both. A head is bare only if both looks say so.
 */
export function headsOn(bike: Row, colour: Row[], blackWhite: Row[]): SeenBike['heads'] {
  const w = bike[2] - bike[0]
  const h = bike[3] - bike[1]
  let looks = [...colour.map((r) => [...r.slice(0, 6), 0]), ...blackWhite.map((r) => [...r.slice(0, 6), 1])]
    .filter((r) => {
      const x = (r[0] + r[2]) / 2
      const y = (r[1] + r[3]) / 2
      return r[5] !== BIKE && x > bike[0] - 0.03 * w && x < bike[2] + 0.03 * w && y > bike[1] - 0.12 * h && y < bike[1] + 0.55 * h
    })
    .sort((a, b) => b[4] - a[4])
  const out: SeenBike['heads'] = []
  while (looks.length) {
    const first = looks[0]
    const one = looks.filter((r) => cover(first, r) > 0.4 || cover(first, r, true) > 0.75)
    looks = looks.filter((r) => !one.includes(r))
    const best = (kind: number, look?: number) => Math.max(0, ...one.filter((r) => r[5] === kind && (look === undefined || r[6] === look)).map((r) => r[4]))
    const bare = Math.min(best(BARE, 0), best(BARE, 1))
    out.push({ box: first.slice(0, 4) as Box, sure: first[4], helmet: best(HELMET) >= bare, bare })
  }
  return out.filter((q) => q.sure >= SURE.head)
}

/** The surest phone near the head or the hands of somebody on this bike. */
export function phoneAt(phones: Row[], heads: SeenBike['heads'], bike: Row): SeenBike['phone'] {
  const w = bike[2] - bike[0]
  const near = phones.filter((p) => {
    const x = (p[0] + p[2]) / 2
    const y = (p[1] + p[3]) / 2
    return (
      p[5] === 0 && p[4] >= SURE.phone && x > bike[0] - 0.1 * w && x < bike[2] + 0.1 * w && y > bike[1] && y < bike[1] + 0.6 * (bike[3] - bike[1]) &&
      heads.some((h) => y < h.box[3] + 2.5 * (h.box[3] - h.box[1]))
    )
  })
  const p = near.sort((a, b) => b[4] - a[4])[0]
  return p ? { box: p.slice(0, 4) as Box, sure: p[4] } : null
}

const STATES = new Set('AN AP AR AS BH BR CG CH DD DL DN GA GJ HP HR JH JK KA KL LA LD MH ML MN MP MZ NL OD OR PB PY RJ SK TG TN TR TS UK UP WB'.split(' '))
const AS_DIGIT: Record<string, string> = { O: '0', Q: '0', D: '0', U: '0', I: '1', L: '1', J: '1', Z: '2', A: '4', S: '5', G: '6', T: '7', B: '8' }
const AS_LETTER: Record<string, string> = { '0': 'O', '1': 'I', '2': 'Z', '4': 'A', '5': 'S', '6': 'G', '7': 'T', '8': 'B' }

/** "TN74AB3S97" becomes "TN 74 AB 3597" with one changed letter. Null if it cannot be an Indian number. */
export function indianNumber(raw: string): { text: string; changed: number } | null {
  const text = raw.startsWith('IND') ? raw.slice(3) : raw
  let best: { cost: number; text: string; changed: number } | null = null
  for (let series = 0; series < 4; series++) {
    const digits = text.length - 4 - series
    if (digits < 1 || digits > 4) continue
    const form = 'LLDD' + 'L'.repeat(series) + 'D'.repeat(digits)
    let out = ''
    let changed = 0
    for (let i = 0; i < form.length; i++) {
      const c = text[i]
      const fits = form[i] === 'L' ? /[A-Z]/.test(c) : /\d/.test(c)
      out += fits ? c : ((form[i] === 'L' ? AS_LETTER : AS_DIGIT)[c] ?? '?')
      if (!fits) changed++
    }
    if (out.includes('?') || !STATES.has(out.slice(0, 2))) continue
    const middle = out.slice(4, 4 + series)
    // nearly all have four digits and one or two letters before them; I and O are not used there
    const cost = changed + (digits !== 4 ? 1.5 : 0) + (series === 0 ? 1.5 : series === 3 ? 0.6 : 0) + (/[IO]/.test(middle) ? 1 : 0)
    const letters = middle.replaceAll('O', 'D').replace(/^I(?=..$)/, '') // an I at the start is the edge of the plate
    if (!best || cost < best.cost) best = { cost, changed, text: [out.slice(0, 2), out.slice(2, 4), letters, out.slice(4 + series)].filter(Boolean).join(' ') }
  }
  return best && { text: best.text, changed: best.changed }
}

/** What the law says no to, as far as one photo can show it. */
export function violationsOf(b: SeenBike): PhotoViolation[] {
  const out: PhotoViolation[] = []
  const bare = b.heads.filter((h) => !h.helmet && h.bare >= SURE.bare)
  if (bare.length) out.push({ type: 'no_helmet', sure: Math.max(...bare.map((h) => h.bare)), count: bare.length })
  if (b.three >= SURE.three || b.heads.length >= 3) out.push({ type: 'triple_riding', sure: Math.max(b.three, SURE.three), count: Math.max(3, b.heads.length) })
  if (b.phone) out.push({ type: 'phone_use', sure: b.phone.sure, count: 1 })
  return out
}
