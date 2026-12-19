/** What the models see in one photo. Boxes are x1, y1, x2, y2 in pixels of the photo. */
export type Box = [number, number, number, number]

export interface SeenPlate {
  box: Box
  /** "TN 74 AB 3597", or whatever could be read when it is not a whole Indian number. */
  text: string
  /** It has the form of an Indian number. */
  valid: boolean
  /** How sure the reader is of its letters, 0 to 1. */
  sure: number
}

export interface SeenBike {
  box: Box
  heads: { box: Box; helmet: boolean; sure: number; bare: number }[]
  /** How sure the rider model is that three or more people are on it. */
  three: number
  phone: { box: Box; sure: number } | null
  plate: SeenPlate | null
}

export interface PhotoResult {
  width: number
  height: number
  bikes: SeenBike[]
  /** Number plates of other vehicles. */
  plates: SeenPlate[]
  /** Milliseconds for the five models together, and what they ran on. */
  ms: number
  device: 'webgpu' | 'wasm'
}

/** One vehicle, and how sure the crash model is that it is in a crash. */
export interface CrashLook {
  box: Box
  sure: number
}

export type PhotoViolation = { type: 'no_helmet' | 'triple_riding' | 'phone_use'; sure: number; count: number }

export type Progress = { step: 'models'; loaded: number; total: number } | { step: 'riders' } | { step: 'plate' }
