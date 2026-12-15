/**
 * Writes public/mock/detections.sample.json: a small detections file in the
 * trazeai.detections/v1 format (docs/API_CONTRACT.md), produced by the SIMULATOR.
 * It exists so the footage overlay path can be tested without a real video.
 *
 *   node scripts/gen-sample-detections.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { Simulation } from '../src/sim/simulation.ts'
import type { DetectedObject, DetectionFrame, DetectionsFile } from '../src/api/types.ts'

const FPS = 10
const DURATION_S = 8

const sim = new Simulation({ seed: 7, scripted: true, warmup: 20 })
const frames: DetectionFrame[] = []
for (let i = 0; i < DURATION_S * FPS; i++) {
  sim.step(0.05)
  sim.step(0.05)
  const objects = sim
    .frame()
    .objects.filter((o) => o.bbox[3] - o.bbox[1] >= 14)
    .map((o) => {
      const out: DetectedObject = { track_id: o.track_id, cls: o.cls, bbox: o.bbox, conf: o.conf }
      if (o.speed_kmh != null) out.speed_kmh = o.speed_kmh
      if (o.riders?.length) out.riders = o.riders.map((r) => ({ seat: r.seat, helmet: r.helmet, ...(r.bbox ? { bbox: r.bbox.map(Math.round) as [number, number, number, number] } : {}) }))
      if (o.flags?.length) out.flags = o.flags
      if (o.vote) out.vote = o.vote
      return out
    })
  frames.push({ t: Math.round((i / FPS) * 100) / 100, objects })
}

const file: DetectionsFile = {
  schema: 'trazeai.detections/v1',
  camera_id: 'cam-01',
  simulated: true,
  source: { name: 'TRAZEAI simulator, seed 7 (not real footage)', width: 1920, height: 1080, fps: FPS, duration_s: DURATION_S },
  frames,
}

mkdirSync(new URL('../public/mock/', import.meta.url), { recursive: true })
const out = new URL('../public/mock/detections.sample.json', import.meta.url)
writeFileSync(out, JSON.stringify(file))
console.log(`wrote ${frames.length} frames, ${frames.reduce((s, f) => s + f.objects.length, 0)} objects`)
