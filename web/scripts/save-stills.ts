/**
 * Saves the pictures drawn by /stills.html into src/assets/stills. Listens on this computer only.
 *
 *   npm run stills
 *   open http://localhost:5173/stills.html?save
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'

const OUT = fileURLToPath(new URL('../src/assets/stills/', import.meta.url))
const LIMIT = 4 * 1024 * 1024

await mkdir(OUT, { recursive: true })

createServer(async (req, res) => {
  const origin = req.headers.origin ?? ''
  if (/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Access-Control-Allow-Headers', 'content-type')
  if (req.method === 'OPTIONS') return void res.writeHead(204).end()
  const name = /^\/([a-z][a-z-]{0,40})\.webp$/.exec(req.url ?? '')?.[1]
  if (req.method !== 'POST' || !name) return void res.writeHead(404).end()
  const parts: Buffer[] = []
  let size = 0
  for await (const part of req) {
    size += part.length
    if (size > LIMIT) return void res.writeHead(413).end()
    parts.push(part as Buffer)
  }
  await writeFile(`${OUT}${name}.webp`, Buffer.concat(parts))
  console.log(`${name}.webp  ${Math.round(size / 1024)} kB`)
  res.writeHead(200).end('ok')
}).listen(5199, '127.0.0.1', () => console.log('Ready. Open http://localhost:5173/stills.html?save'))
