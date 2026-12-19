/** The crash alarm, same limits as training/crash.py. */
import type { Box, CrashLook } from './types'

export const CRASH = { sure: 0.7, rise: 0.35, photo: 0.9 }

/** The highest score around this place in one picture. */
function level(looks: CrashLook[], b: Box): number {
  const [x, y, s] = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 0.6 * Math.max(b[2] - b[0], b[3] - b[1])]
  return Math.max(0, ...looks.filter(({ box: q }) => Math.abs((q[0] + q[2]) / 2 - x) < s && Math.abs((q[1] + q[3]) / 2 - y) < s).map((q) => q.sure))
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length

export interface Alarm {
  box: Box
  now: number
  before: number
}

/**
 * Is the last of these pictures (5 a second) the moment of an alarm? A crash is a sudden change: the score at one
 * place is high for three pictures, and it was much lower there before.
 */
export function crashAlarm(seen: CrashLook[][]): Alarm | null {
  if (seen.length < 5) return null
  for (const { box, sure } of seen[seen.length - 1]) {
    const now = mean(seen.slice(-3).map((s) => level(s, box)))
    const before = mean(seen.slice(-13, -3).map((s) => level(s, box)))
    if (sure >= CRASH.sure && now >= CRASH.sure && now - before >= CRASH.rise) return { box, now, before }
  }
  return null
}
