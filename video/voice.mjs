// Narration with Kokoro, run on this computer. KOKORO points at a folder that has kokoro-js installed.
import os from 'node:os'
import path from 'node:path'
import { writeFile, mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
const root = process.env.KOKORO ?? path.join(os.homedir(), 'projects/anyway-chat')
const { KokoroTTS } = await import(pathToFileURL(path.join(root, 'node_modules/kokoro-js/dist/kokoro.js')))
const voice = process.env.VOICE ?? 'af_heart'
// start, latest end, words
const LINES = [
  [0.15, 5.95, "In twenty twenty-five, eighty-eight thousand and seventy two-wheeler users died on India's roads."], [6.15, 7.95, 'Two in three had no helmet.'],
  [8.3, 12.85, 'In June, my college team and the police put a warning board at one roundabout.'], [13.0, 15.5, 'Police said more riders wore helmets.'],
  [15.7, 17.75, 'But others just took another road.'], [17.95, 19.75, 'So one junction is not enough.'], [19.9, 20.95, 'We need many.'],
  [21.1, 24.5, 'With number plate cameras, one junction needs twelve.'], [24.65, 26.65, 'Over twenty-six lakh rupees.'],
  [26.8, 27.85, 'Thirty junctions?'], [27.95, 29.15, 'Almost eight crore.'], [29.3, 33.2, "More than double one district's share of the state road safety fund."],
  [33.5, 35.3, 'So I started again, alone,'], [35.4, 37.1, 'and built Trays A I.'],
  [37.3, 38.95, 'One CCTV camera.'], [39.05, 40.75, 'A small AI computer.'], [40.85, 41.75, 'A night light.'], [41.85, 43.4, 'And an LED board.'],
  [43.65, 45.15, 'It checks every rider,'], [45.2, 46.6, 'warns them on the spot,'], [46.7, 49.15, 'and a police officer decides the fine.'], [49.35, 51.0, 'Now, see it working.'],
  [51.25, 52.3, 'One junction.'], [52.4, 53.35, 'One evening.'], [53.42, 54.55, 'He has a helmet.'], [54.65, 56.0, 'His daughter does not.'],
  [56.05, 57.25, 'The board tells them.'], [57.35, 58.25, 'And they stop.'], [58.4, 59.5, 'That is the goal.'], [59.6, 60.5, 'Not the fine.'], [60.62, 61.6, 'This moment.'],
  [61.8, 66.3, 'Last year, helmets could have saved nearly twenty-five thousand more lives.'], [66.7, 67.75, 'Trays A I.'], [67.85, 69.4, 'So everyone gets home.'],
]
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'fp32', device: 'cpu' })
const trim = (a) => { let i = 0, j = a.length - 1; while (i < j && Math.abs(a[i]) < 0.008) i++; while (j > i && Math.abs(a[j]) < 0.008) j--; return a.slice(Math.max(0, i - 480), j + 1600) }
const R = 24000, mix = new Float32Array(Math.ceil(69.6 * R))
for (const [start, end, words] of LINES) {
  const room = end - start
  let speed = 1, a
  for (let k = 0; k < 4; k++) { a = trim((await tts.generate(words, { voice, speed })).audio); const l = a.length / R - 0.06; if (l <= room) break; speed = Math.min(1.45, speed * (l / room) * 1.02) }
  const l = a.length / R
  console.log(start.toFixed(2), l.toFixed(2), '/', room.toFixed(2), 'speed', speed.toFixed(2), words)
  const o = Math.round(start * R); for (let i = 0; i < a.length && o + i < mix.length; i++) mix[o + i] += a[i]
}
const b = Buffer.alloc(44 + mix.length * 2)
b.write('RIFF', 0); b.writeUInt32LE(36 + mix.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(R, 24); b.writeUInt32LE(R * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(mix.length * 2, 40)
const peak = mix.reduce((m, v) => Math.max(m, Math.abs(v)), 0); mix.forEach((v, i) => b.writeInt16LE(Math.round((v / peak) * 0.89 * 32767), 44 + i * 2))
await mkdir('assets', { recursive: true }); await writeFile('assets/voice.wav', b)
