/**
 * The ambulance on its way: where it is and what it is doing at a given moment. The demo runs the
 * drive faster than real time, so every time shown comes from here and not from the wall clock.
 */
import { useEffect, useState } from 'react'
import type { AmbulanceCall } from '../api/types'

/** How much faster than real time the drive is shown. */
export const DEMO_SPEED = 20
/** Time the crew needs at the crash before it leaves, an assumption for the demo. */
const ON_SCENE_S = 100

export type DrivePhase = 'calling' | 'to_crash' | 'at_crash' | 'to_hospital' | 'arrived'

export interface Drive {
  phase: DrivePhase
  /** Seconds left until the next place, in real driving time. */
  left: number
  /** Part of the current stretch that is done, 0 to 1. */
  part: number
}

const start = (c: AmbulanceCall) => Date.parse(c.accepted_at)
const secs = (r: AmbulanceCall['to_crash']) => r.duration_s ?? r.duration_min * 60

/** Moments of the drive, as time stamps. */
export function driveTimes(c: AmbulanceCall) {
  const crash = start(c) + secs(c.to_crash) * 1000
  const leave = crash + ON_SCENE_S * 1000
  return { accepted: start(c), crash, leave, hospital: leave + secs(c.to_hospital) * 1000 }
}

export function driveAt(c: AmbulanceCall, now: number): Drive {
  if (now < start(c)) return { phase: 'calling', left: 0, part: 0 }
  const t = ((now - start(c)) / 1000) * DEMO_SPEED
  const there = secs(c.to_crash)
  if (t < there) return { phase: 'to_crash', left: there - t, part: t / there }
  if (t < there + ON_SCENE_S) return { phase: 'at_crash', left: there + ON_SCENE_S - t, part: 1 }
  const on = t - there - ON_SCENE_S
  const rest = secs(c.to_hospital)
  return on < rest ? { phase: 'to_hospital', left: rest - on, part: on / rest } : { phase: 'arrived', left: 0, part: 1 }
}

/** What the ambulance is doing now, looked up a few times a second until it has arrived. */
export function useDrive(call: AmbulanceCall | undefined): Drive | null {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!call) return
    const t = window.setInterval(() => {
      const at = Date.now()
      setNow(at)
      if (driveAt(call, at).phase === 'arrived') window.clearInterval(t)
    }, 200)
    return () => window.clearInterval(t)
  }, [call])
  return call ? driveAt(call, now) : null
}

/** The point after a given part of a route, and the direction of travel (1 = to the right). */
export function pointAt(route: [number, number][], part: number): { at: [number, number]; dir: number } {
  const len = route.slice(1).map((p, i) => Math.hypot(p[0] - route[i][0], p[1] - route[i][1]))
  let rest = Math.min(1, Math.max(0, part)) * len.reduce((a, b) => a + b, 0)
  for (let i = 0; i < len.length; i++) {
    if (rest <= len[i] || i === len.length - 1) {
      const f = len[i] ? Math.min(1, rest / len[i]) : 1
      const [a, b] = [route[i], route[i + 1]]
      return { at: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], dir: b[1] >= a[1] ? 1 : -1 }
    }
    rest -= len[i]
  }
  return { at: route[0], dir: 1 }
}

export const minSec = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
