// Narration with Kokoro, run on this computer. KOKORO points at a folder that has kokoro-js installed.
import os from 'node:os'
import path from 'node:path'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
const root = process.env.KOKORO ?? path.join(os.homedir(), 'projects/anyway-chat')
const { KokoroTTS } = await import(pathToFileURL(path.join(root, 'node_modules/kokoro-js/dist/kokoro.js')))
const voice = process.env.VOICE ?? 'af_heart'
// Part two starts PART seconds in. "lahk", "Trays AI" and "Kunya Koomaari" are spelled so Kokoro says them right.
const PART = 62
// scene changes run slower; this moves every line with the picture
const slow = JSON.parse(await readFile('timing.json', 'utf8'))
const real = (t) => slow.reduce((n, [a, b, x]) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return n + x * k * k * (3 - 2 * k) }, t)
// start, latest end, words
const ONE = [
  [0.15, 5.95, "In twenty twenty-five, eighty-eight thousand and seventy two-wheeler users died on India's roads."], [6.05, 7.85, 'Two in three had no helmet.'],
  [8.1, 11.35, 'Today, cities use number plate cameras, called ANPR.'], [11.45, 14.5, 'One costs over two lahk, and sees only three metres.'], [14.6, 16.2, 'A nine metre road needs three.'], [16.3, 17.95, 'Four roads, twelve cameras.'], [18.05, 19.85, 'Over twenty-six lahk rupees.'],
  [20.4, 22.5, 'Thirty junctions? Almost eight crore.'], [22.6, 24.45, 'Small cities struggle to pay that.'],
  [24.9, 26.25, 'What I propose is simple.'], [26.35, 28.3, 'Tell the rider right there, not later.'],
  [28.65, 30.45, 'And this is not just an idea.'], [30.6, 33.7, 'This is Kaaval AI, with the Kunya Koomaari police.'], [35.0, 37.0, 'Police said more riders wore helmets.'], [37.15, 39.15, 'By July, it reached ten places.'], [39.5, 42.1, 'And this is me, recognised by the police chief.'],
  [42.5, 44.65, 'But that was a team project, for helmets.'], [44.85, 46.2, 'Trays AI is mine.'], [46.3, 48.15, 'I designed it and built it alone.'], [48.25, 50.05, 'New code. New AI models.'], [50.2, 51.6, 'Nine safety features.'],
  [51.8, 55.9, 'One camera, a small AI computer, a night light, and an LED board.'],
  [56.2, 57.85, 'It warns the rider on the spot.'], [57.95, 60.0, 'A police officer decides the fine.'], [60.25, 61.5, 'Now, see it working.'],
]
const TWO = [
  [0.05, 1.1, 'One junction.'], [1.2, 2.15, 'One evening.'], [2.22, 3.35, 'He has a helmet.'], [3.45, 4.8, 'His daughter does not.'],
  [4.85, 6.05, 'The board tells them.'], [6.15, 7.05, 'And they stop.'], [7.2, 8.3, 'That is the goal.'], [8.4, 9.3, 'Not the fine.'], [9.42, 10.4, 'This moment.'],
  [10.6, 15.1, 'Last year, helmets could have saved nearly twenty-five thousand more lives.'], [15.5, 16.55, 'Trays AI.'], [16.65, 18.2, 'So everyone gets home.'],
]
const LINES = [...ONE.map((l) => [...l, 1.05]), ...TWO.map(([a, b, w]) => [a + PART, b + PART, w, 1])]
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'fp32', device: 'cpu' })
const trim = (a) => { let i = 0, j = a.length - 1; while (i < j && Math.abs(a[i]) < 0.008) i++; while (j > i && Math.abs(a[j]) < 0.008) j--; return a.slice(Math.max(0, i - 480), j + 1600) }
const R = 24000, mix = new Float32Array(Math.ceil(real(PART + 18.4) * R))
for (const [start, end, words, pace] of LINES) {
  const room = end - start
  let speed = pace, a
  for (let k = 0; k < 4; k++) { a = trim((await tts.generate(words, { voice, speed })).audio); const l = a.length / R - 0.06; if (l <= room) break; speed = Math.min(1.45, speed * (l / room) * 1.02) }
  const l = a.length / R
  console.log(real(start).toFixed(2), l.toFixed(2), '/', room.toFixed(2), 'speed', speed.toFixed(2), words)
  const o = Math.round(real(start) * R); for (let i = 0; i < a.length && o + i < mix.length; i++) mix[o + i] += a[i]
}
const b = Buffer.alloc(44 + mix.length * 2)
b.write('RIFF', 0); b.writeUInt32LE(36 + mix.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(R, 24); b.writeUInt32LE(R * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(mix.length * 2, 40)
const peak = mix.reduce((m, v) => Math.max(m, Math.abs(v)), 0); mix.forEach((v, i) => b.writeInt16LE(Math.round((v / peak) * 0.89 * 32767), 44 + i * 2))
await mkdir('assets', { recursive: true }); await writeFile('assets/voice.wav', b)
