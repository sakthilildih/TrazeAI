// Makes the two PDFs. CH=<chrome> node submission/src/make.mjs (uses puppeteer-core from video/)
import { createRequire } from 'node:module'
import path from 'node:path'
const dir = import.meta.dirname, p = createRequire(path.join(dir, '../../video/'))('puppeteer-core')
const b = await p.launch({ executablePath: process.env.CH, headless: 'shell', args: ['--allow-file-access-from-files'] })
for (const [from, to] of [['idea', 'TRAZEAI-idea'], ['deck', 'TRAZEAI-pitch']]) {
  const g = await b.newPage(); await g.goto(`file://${dir}/${from}.html`, { waitUntil: 'networkidle0' }); await g.evaluate(() => document.fonts.ready)
  if (from === 'deck') console.log('too tall:', await g.evaluate(() => [...document.querySelectorAll('section')].map((s, i) => { const f = s.querySelector('footer').offsetTop, e = Math.max(...[...s.children].filter((c) => c.tagName !== 'FOOTER' && getComputedStyle(c).position !== 'absolute').map((c) => c.offsetTop + c.offsetHeight), 0); return [i + 1, Math.round(f - e)] }).filter(([, d]) => d < 10)))
  await g.pdf({ path: `${dir}/../${to}.pdf`, preferCSSPageSize: true, printBackground: true, tagged: true })
}
await b.close()
