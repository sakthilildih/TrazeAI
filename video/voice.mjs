// Narration with Kokoro, run on this computer. KOKORO points at a folder that has kokoro-js installed.
// The words decide the length of every scene: this writes assets/voice.wav and timing.json, and the film follows them.
import os from 'node:os'
import path from 'node:path'
import { writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
const root = process.env.KOKORO ?? path.join(os.homedir(), 'projects/anyway-chat')
const { KokoroTTS } = await import(pathToFileURL(path.join(root, 'node_modules/kokoro-js/dist/kokoro.js')))
// scene, seconds before the first line, seconds after the last line, lines. A number between lines is an extra pause.
// "lahk" and "A.N.P.R." get their exact sounds from SOUNDS below; "Trays AI" and "Kunya Koomaari" are spelled so Kokoro says them right.
const SCENES = [
  ['deaths', 0.15, 0.45, "In twenty twenty-five, eighty-eight thousand and seventy two-wheeler users died on India's roads.", 'Two in three had no helmet.'],
  ['cost', 0.1, 0.4, 'Today, cities use number plate cameras, called A.N.P.R.', 'One costs over two lahk, and sees only three metres.', 'A nine metre road needs three.', 'Four roads, twelve cameras.', 'Over twenty-six lahk rupees.'],
  ['proof', 0.1, 0.25, 'I noticed this, and I started to build.', 'This is Kaaval AI, with the Kunya Koomaari police.', 0.9, 'And this is me, recognised by the police chief.'],
  ['real', 0.2, 0.5, 'This is not only an idea.', 'It is already working on the road, in Kunya Koomaari.', 'One normal camera, and one LED board.', 'Now the police have it in ten places.'],
  ['name', 0.1, 0.5, 'That was a team project.', 'Trays AI is mine.', 'One camera. Nine checks.'],
  ['parts', 0.25, 0.9, 'It needs one camera, a small AI computer, a night light, and an LED board.', 'About forty-four thousand rupees, for one road.'],
  ['idea', 0.2, 0.35, 'It takes the live camera video, and cuts it into ten pictures a second.', 'It finds every vehicle, follows it, and zooms in.', 'Then five models, trained by me on fifty thousand pictures, look closer.'],
  ['helmet', 0.15, 0.6, 'Every nine minutes, someone without a helmet dies.', 'My model sees the bare head. Score, eighty-five percent.', 'An officer decides the fine.'],
  ['three', 0.15, 1.2, 'Three on one bike.', 'My model counts the people.'],
  ['phone', 0.15, 1.25, 'Phone while riding.', 'Score, eighty-eight percent.'],
  ['wrong', 0.15, 0.4, 'Wrong side.', 'It learns the direction from the traffic, and finds who goes against it.'],
  ['speed', 0.15, 1.25, 'Speed. No radar.', 'The lane lines are the ruler.'],
  ['plate', 0.15, 0.9, 'Number plate. Found, and read.', 'Score, ninety-six percent.'],
  ['crash', 0.15, 0.9, 'Now, a crash.', 'Highway ambulances must come in ten minutes. But first, someone has to call.', 'My model sees the crash, and Trays AI calls the nearest ambulance by itself.'],
  ['papers', 0.25, 0.7, 'After a death, insurance helps the family.', 'This father was killed on his bicycle.', 'The car had no insurance.', 'The court found almost nothing for his wife and two children.', 'One in five accidents has no insurance.', 'This bus had no fitness certificate.', 'Thirteen people died.', 'Trays AI checks the papers before the crash. Not after.'],
  ['board', 0.3, 0.55, 'And the board speaks to the rider, right there.', 'He has a helmet.', 'His daughter does not.', 'The board tells them.', 'And they stop.', 'That is the goal. Not the fine. This moment.'],
  ['home', 0.5, 1.2, 'Trays AI.', 'So everyone gets home.'],
]
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'fp32', device: 'cpu' })
// The letters one by one, and lakh the Indian way: long open "aa", soft "kh" at the end.
const SOUNDS = [[/ˌ?ˈ?eɪ\s?[ˌˈ]?ɛn\s?p[ˌˈ]?iː\s?[ˌˈ]?ɑːɹ/g, 'ˈeɪ ˈɛn pˈiː ˈɑːɹ'], [/l[ˌˈ]?ɑːk/g, 'lˈaːkʰ']]
const ids = tts.tokenizer
tts.tokenizer = (p, o) => { const q = SOUNDS.reduce((a, [f, to]) => a.replace(f, to), p); if (q !== p) console.log('sounds', q); return ids(q, o) }
const R = 24000, GAP = 0.2, sounds = [], timing = {}
const trim = (a) => { let i = 0, j = a.length - 1; while (i < j && Math.abs(a[i]) < 0.008) i++; while (j > i && Math.abs(a[j]) < 0.008) j--; return a.slice(Math.max(0, i - 480), j + 1200) }
let t = 0
for (const [id, lead, tail, ...lines] of SCENES) {
  const from = t, said = []; t += lead
  for (const l of lines) {
    if (typeof l === 'number') { t += l; continue }
    const a = trim((await tts.generate(l, { voice: process.env.VOICE ?? 'af_heart', speed: 1.08 })).audio), d = a.length / R - 0.06
    said.push([+t.toFixed(3), +(t + d).toFixed(3)]); sounds.push([t, a]); t += d + GAP
  }
  t += tail - GAP; timing[id] = { from: +from.toFixed(3), to: +t.toFixed(3), lines: said }
  console.log(id.padEnd(8), from.toFixed(1), (t - from).toFixed(1))
}
const mix = new Float32Array(Math.ceil(t * R))
for (const [s, a] of sounds) { const o = Math.round(s * R); for (let i = 0; i < a.length && o + i < mix.length; i++) mix[o + i] += a[i] }
const b = Buffer.alloc(44 + mix.length * 2)
b.write('RIFF', 0); b.writeUInt32LE(36 + mix.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(R, 24); b.writeUInt32LE(R * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(mix.length * 2, 40)
const peak = mix.reduce((m, v) => Math.max(m, Math.abs(v)), 0); mix.forEach((v, i) => b.writeInt16LE(Math.round((v / peak) * 0.89 * 32767), 44 + i * 2))
await writeFile('assets/voice.wav', b); await writeFile('timing.json', JSON.stringify(timing, null, 1)); console.log('all', t.toFixed(1), 's')
