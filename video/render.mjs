// node render.mjs prep            cuts the screen recordings into pictures
// node render.mjs shots a.jpg "8,20,34" [columns]   quick pictures of those seconds
// node render.mjs film [fps]      renders/full.mp4, with sound. CH=<chrome>
import p from 'puppeteer-core'
import http from 'node:http'
import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises'
import { spawn, execFileSync } from 'node:child_process'
const [job, out, list, cols = '3'] = process.argv.slice(2), KIND = { html: 'text/html', svg: 'image/svg+xml', js: 'text/javascript', jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2' }
if (job === 'prep') {
  const names = (await readdir('assets/rec')).filter((f) => f.endsWith('.mp4')).map((f) => f.slice(0, -4)), marks = {}
  await rm('.tmp/rec', { recursive: true, force: true })
  await Promise.all(names.map(async (n) => { marks[n] = JSON.parse(await readFile(`assets/rec/${n}.json`, 'utf8')); await mkdir(`.tmp/rec/${n}`, { recursive: true }); await new Promise((r) => spawn('ffmpeg', ['-v', 'error', '-y', '-i', `assets/rec/${n}.mp4`, '-q:v', '2', `.tmp/rec/${n}/%04d.jpg`], { stdio: 'inherit' }).on('close', r)) }))
  await writeFile('assets/rec/marks.json', JSON.stringify(marks, Object.keys(marks).sort().concat(...Object.values(marks).map(Object.keys)), 1)); console.log('cut', names.join(' ')); process.exit()
}
const srv = http.createServer(async (q, r) => { try { const u = decodeURI(q.url.split('?')[0]), f = await readFile('.' + u); r.setHeader('content-type', KIND[u.split('.').pop()] ?? 'application/octet-stream'); r.end(f) } catch { r.statusCode = 404; r.end() } }).listen(0)
const open = async () => {
  const b = await p.launch({ executablePath: process.env.CH, headless: 'shell', protocolTimeout: 120000, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), g = await b.newPage()
  g.on('pageerror', (e) => console.log('ERR', e.message)); g.on('console', (m) => m.type() === 'error' && console.log('LOG', m.text()))
  await g.setViewport({ width: 1920, height: 1080 }); await g.goto(`http://localhost:${srv.address().port}/index.html`); await g.waitForFunction('window.filmReady === true', { timeout: 40000 }); return [b, g]
}
if (job === 'shots') {
  const [b, g] = await open(), T = list.split(',').map(Number)
  const data = await g.evaluate(async (T, n) => { const w = 1920 / Math.min(n, 2.4), h = (w * 9) / 16, c = document.createElement('canvas'); c.width = w * n; c.height = h * Math.ceil(T.length / n); const x = c.getContext('2d'); for (const [i, t] of T.entries()) { await film.settle(t); const X = (i % n) * w, Y = Math.floor(i / n) * h; for (const k of ['street', 'top']) x.drawImage(document.getElementById(k), X, Y, w, h); x.fillStyle = '#000'; x.fillRect(X, Y, 80, 28); x.fillStyle = '#fff'; x.font = '20px sans-serif'; x.fillText(t, X + 6, Y + 21) } return c.toDataURL('image/jpeg', 0.88) }, T, +cols)
  await writeFile(out, Buffer.from(data.split(',')[1], 'base64')); await b.close()
}
if (job === 'film') {
  const fps = +(out ?? 60), WORK = 5, t0 = Date.now(); await mkdir('renders', { recursive: true }); await mkdir('.tmp/parts', { recursive: true })
  const length = Object.values(JSON.parse(await readFile('timing.json', 'utf8'))).pop().to, all = Math.floor(length * fps), PARTS = 15; let next = 0, done = 0
  await Promise.all(Array.from({ length: WORK }, async () => {
    const [b, g] = await open()
    for (let k; (k = next++) < PARTS; ) {
      const a = Math.round((all * k) / PARTS), z = Math.round((all * (k + 1)) / PARTS), ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-maxrate', '18M', '-bufsize', '36M', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', `.tmp/parts/${k}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] }), end = new Promise((r) => ff.on('close', r))
      for (let i = a; i < z; i++) {
        const s = await g.evaluate(async (t) => { await film.settle(t); const m = (window.__m ??= Object.assign(document.createElement('canvas'), { width: 1920, height: 1080 }).getContext('2d')); for (const k of ['street', 'top']) m.drawImage(document.getElementById(k), 0, 0, 1920, 1080); return m.canvas.toDataURL('image/jpeg', 0.95).slice(23) }, i / fps)
        if (!ff.stdin.write(Buffer.from(s, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r))
      }
      ff.stdin.end(); await end; console.log(`${++done}/${PARTS}`, ((Date.now() - t0) / 1000).toFixed(0), 's')
    }
    await b.close()
  }))
  await writeFile('.tmp/parts/list.txt', Array.from({ length: PARTS }, (_, i) => `file '${i}.mp4'`).join('\n'))
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', '.tmp/parts/list.txt', '-i', 'assets/voice.wav', '-i', 'assets/bed.wav', '-filter_complex', '[1]aresample=48000,asplit[v][k];[2]volume=0.42[b];[b][k]sidechaincompress=threshold=0.05:ratio=3:attack=40:release=350[d];[v][d]amix=inputs=2:normalize=0,volume=7dB,alimiter=limit=0.84:level=0:attack=2:release=60[a]', '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-t', String(length), '-movflags', '+faststart', 'renders/full.mp4'])
  console.log('renders/full.mp4', length.toFixed(1), 's of film in', ((Date.now() - t0) / 1000).toFixed(0), 's')
}
srv.close()
