// Quick pictures: node shot.mjs out.jpg "t1,t2,..." [columns]
import p from 'puppeteer-core'
import http from 'node:http'
import { readFile } from 'node:fs/promises'
const [out, list, cols = '4'] = process.argv.slice(2), T = list.split(',').map(Number)
const srv = http.createServer(async (q, r) => { try { const f = await readFile('.' + decodeURI(q.url.split('?')[0])); r.setHeader('content-type', q.url.endsWith('.html') ? 'text/html' : q.url.endsWith('.svg') ? 'image/svg+xml' : q.url.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'); r.end(f) } catch { r.statusCode = 404; r.end() } }).listen(0)
const b = await p.launch({ executablePath: process.env.CH, headless: 'shell', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), g = await b.newPage()
g.on('pageerror', (e) => console.log('ERR', e.message)); g.on('console', (m) => m.type() === 'error' && console.log('LOG', m.text()))
await g.setViewport({ width: 1920, height: 1080 }); await g.goto(`http://localhost:${srv.address().port}/index.html`); await g.waitForFunction('window.__hfTimelinesBuilding === false', { timeout: 40000 })
const data = await g.evaluate((T, n) => { const w = 1920 / Math.min(n, 2.4), h = (w * 9) / 16, c = document.createElement('canvas'); c.width = w * n; c.height = h * Math.ceil(T.length / n); const x = c.getContext('2d'); T.forEach((t, i) => { film.render(t); const X = (i % n) * w, Y = Math.floor(i / n) * h; for (const k of ['street', 'top']) x.drawImage(document.getElementById(k), X, Y, w, h); x.fillStyle = '#000'; x.fillRect(X, Y, 80, 28); x.fillStyle = '#fff'; x.font = '20px sans-serif'; x.fillText(t, X + 6, Y + 21) }); return c.toDataURL('image/jpeg', 0.85) }, T, +cols)
await (await import('node:fs/promises')).writeFile(out, Buffer.from(data.split(',')[1], 'base64')); await b.close(); srv.close()
