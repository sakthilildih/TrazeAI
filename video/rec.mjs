// Screen recordings of the real website, with the models running. node rec.mjs helmet crash ...   (needs the site on port 5173 and CH=<chrome>)
import p from 'puppeteer-core'
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
const SITE = process.env.SITE ?? 'http://localhost:5173', W = 1280, H = 800
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

/** Runs in the page: draws a pointer that follows the real mouse. */
function helper() {
  const start = () => {
    const c = document.createElement('div'); c.id = '__cursor'
    c.innerHTML = '<svg width="30" height="38" viewBox="0 0 15 23"><path d="M0 0v19l5-4.400 3.400 7.400 3.200-1.400-3.400-7.200h6.400z" fill="#111" stroke="#fff" stroke-width="1.500"/></svg>'
    c.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;pointer-events:none;transform:translate(1100px,620px)'
    document.documentElement.append(c)
    addEventListener('mousemove', (e) => (c.style.transform = `translate(${e.clientX}px,${e.clientY}px)`), true)
    addEventListener('mousedown', (e) => { const r = document.createElement('div'); r.style.cssText = `position:fixed;left:${e.clientX - 26}px;top:${e.clientY - 26}px;width:52px;height:52px;border-radius:50%;border:5px solid #20242b;z-index:99998;pointer-events:none`; document.documentElement.append(r); r.animate([{ transform: 'scale(.3)', opacity: 1 }, { transform: 'scale(1.3)', opacity: 0 }], 520).onfinish = () => r.remove() }, true)
    const css = document.createElement('style'); css.textContent = '::-webkit-scrollbar{display:none}'; document.head.append(css)
    const fix = () => {
      // a real vehicle never stands beside a made-up paper result
      for (const h of document.querySelectorAll('h4')) if (/If Vahan says/.test(h.textContent)) h.parentElement.parentElement.style.display = 'none'
    }
    new MutationObserver(fix).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['src'] }); fix()
  }
  if (document.body) start(); else addEventListener('DOMContentLoaded', start)
}

async function record(name, run) {
  const limit = setTimeout(() => { console.log(name, 'took too long'); process.exit(1) }, 75000)
  const b = await p.launch({ executablePath: process.env.CH, headless: 'shell', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--autoplay-policy=no-user-gesture-required'] })
  const g = await b.newPage(); await g.setViewport({ width: W, height: H, deviceScaleFactor: 2 })
  g.on('pageerror', (e) => console.log(name, 'ERR', e.message))
  await g.evaluateOnNewDocument(helper)
  const cdp = await g.createCDPSession(), dir = `.tmp/rec-${name}`, frames = [], marks = {}; let t0 = 0, on = false, writes = []
  await rm(dir, { recursive: true, force: true }); await mkdir(dir, { recursive: true })
  cdp.on('Page.screencastFrame', (f) => { cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); if (!on) return; const i = frames.length; frames.push(f.metadata.timestamp); writes.push(writeFile(`${dir}/${i}.jpg`, Buffer.from(f.data, 'base64'))) })
  let mx = 1100, my = 620
  const k = {
    g, wait, mark: (m) => { marks[m] = +(Date.now() / 1000 - t0).toFixed(3) },
    go: (u, text) => g.goto(SITE + u).then(() => text && g.waitForFunction((t) => new RegExp(t).test(document.body.innerText), { timeout: 50000 }, text)),
    begin: async () => { await g.mouse.move(mx, my); await wait(250); on = true; t0 = Date.now() / 1000; await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W * 2, maxHeight: H * 2, everyNthFrame: 1 }) },
    seen: (text, ms = 50000) => g.waitForFunction((t) => new RegExp(t).test(document.body.innerText), { timeout: ms, polling: 50 }, text),
    move: async (x, y, ms = 600) => { const n = Math.round(ms / 16), [a, c] = [mx, my], s = Date.now(); for (let i = 1; i <= n; i++) { const q = i / n, e = q * q * (3 - 2 * q); await g.mouse.move(a + (x - a) * e, c + (y - c) * e); const d = s + i * 16 - Date.now(); if (d > 0) await wait(d) } mx = x; my = y },
    find: async (sel, text) => { const h = await g.evaluateHandle((s, t) => [...document.querySelectorAll(s)].find((e) => !t || e.textContent.includes(t)), sel, text); const q = await h.asElement().boundingBox(); return [q.x + q.width / 2, q.y + q.height / 2, q] },
    click: async (x, y, ms) => { await k.move(x, y, ms); await wait(90); await g.mouse.down(); await wait(60); await g.mouse.up() },
    scroll: (y, ms) => g.evaluate((y, ms) => new Promise((r) => { const a = scrollY, s = performance.now(), f = (n) => { const q = Math.min(1, (n - s) / ms), e = q < 0.5 ? 2 * q * q : 1 - (2 - 2 * q) ** 2 / 2; scrollTo(0, a + (y - a) * e); q < 1 ? requestAnimationFrame(f) : r() }; requestAnimationFrame(f) }), y, ms),
    top: (sel, text) => g.evaluate((s, t) => { const e = [...document.querySelectorAll(s)].find((e) => !t || e.textContent.includes(t)); return e.getBoundingClientRect().top + scrollY }, sel, text),
  }
  try { await run(k) } catch (e) { await g.screenshot({ path: `.tmp/fail-${name}.png` }); await b.close(); clearTimeout(limit); throw e }
  const end = Date.now() / 1000; on = false; await cdp.send('Page.stopScreencast'); await Promise.all(writes)
  const list = frames.map((t, i) => `file '${i}.jpg'\nduration ${Math.max(0.001, (frames[i + 1] ?? end) - (i ? t : t0)).toFixed(4)}`).join('\n') + `\nfile '${frames.length - 1}.jpg'\n`
  await writeFile(`${dir}/list.txt`, list)
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', `${dir}/list.txt`, '-vf', 'fps=30,scale=1920:1200:flags=lanczos', '-c:v', 'libx264', '-crf', '16', '-preset', 'fast', '-pix_fmt', 'yuv420p', `assets/rec/${name}.mp4`])
  await writeFile(`assets/rec/${name}.json`, JSON.stringify({ length: +(end - t0).toFixed(2), ...marks }))
  console.log(name, (end - t0).toFixed(1), 's', frames.length, 'pictures', JSON.stringify(marks)); await b.close(); clearTimeout(limit)
}

/** One sample on the test page: the real click, the models at work, the answer. */
const photo = (group, sample) => async (k) => {
  await k.go('/app/test?sample=ok-1', 'Checked in'); await k.wait(500)
  const y = await k.g.evaluate((s) => { const e = document.querySelector(`img[src*="samples/${s}.jpg"]`); e.scrollIntoView({ block: 'center', behavior: 'instant' }); return scrollY }, sample); await k.wait(700)
  await k.begin(); await k.wait(250)
  const [x, yy] = await k.find(`img[src*="samples/${sample}.jpg"]`); await k.click(x, yy, 650); k.mark('click')
  await k.g.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await k.g.waitForFunction((s) => location.search.includes(s), {}, sample)
  await k.seen('Looking at|Reading the', 4000).catch(() => {}); await k.g.waitForFunction(() => !document.querySelector('[role=status] .animate-spin') && /Checked in/.test(document.body.innerText), { polling: 30 }); k.mark('result')
  await k.move(770, 690, 700); await k.wait(3800)
}
const S = {
  helmet: photo('No helmet', 'no-helmet-1'), three: photo('Three on a bike', 'three-1'), phone: photo('Phone', 'phone-1'),
  officer: async (k) => {
    await k.go('/app/violations', 'Review queue'); await k.wait(700); const t = await k.find('button', 'Review queue'); await k.g.mouse.click(t[0], t[1]); await k.seen('waiting for review'); await k.wait(1200)
    await k.g.evaluate(() => [...document.querySelectorAll('button')].find((x) => /^Approve(A)?$/.test(x.textContent.trim())).scrollIntoView({ block: 'end', behavior: 'instant' })); await k.wait(400)
    await k.begin(); await k.wait(700); await k.g.evaluate(() => { const e = [...document.querySelectorAll('button')].find((x) => /^Approve(A)?$/.test(x.textContent.trim())); e.id = '__yes' }); const y = await k.find('#__yes'); await k.click(y[0], y[1], 800); k.mark('click'); await k.wait(2600)
  },
  wrong: async (k) => {
    await k.go('/app/violations?kind=wrong_side', 'real riders'); await k.wait(500); const y = await k.top('h3', 'real riders'); await k.g.evaluate((y) => scrollTo(0, y), y - 110); await k.wait(900)
    await k.begin(); const n = (await k.g.$$('button[aria-label^="Play clip"]')).length
    for (let i = 1; i <= Math.min(6, n); i++) { const q = await k.find(`button[aria-label="Play clip ${i}"]`).catch(() => null); if (q && q[1] < 780) { await k.click(q[0], q[1], 260); if (i === 1) k.mark('click') } }
    await k.move(1230, 700, 400); await k.wait(6000)
  },
  speed: async (k) => { await k.go('/app/live?source=mumbai&t=2.6', 'On the board now'); await k.begin(); k.mark('play'); await k.seen('53 km/h', 9000).catch(() => {}); k.mark('found'); await k.wait(4500) },
  live: async (k) => { await k.go('/app/live?source=mandalay&t=11', 'On the board now'); await k.begin(); await k.wait(8000) },
  plate: async (k) => {
    await k.go('/app/documents?sample=ok-1', 'sure'); await k.g.evaluate(() => scrollTo(0, 130)); await k.wait(500); await k.begin(); await k.wait(200)
    const q = await k.find('button[aria-label="Picture 6"]'); await k.click(q[0], q[1], 550); k.mark('click'); await k.wait(120); await k.g.waitForFunction(() => /OCR reads the number[\s\S]*% sure/.test(document.body.innerText) && !document.querySelector('[role=status] .animate-spin'), { polling: 30 }); k.mark('result'); await k.move(1150, 520, 700); await k.wait(4000)
  },
  papers: async (k) => {
    await k.go('/app/documents', 'sure'); await k.wait(600); const y = await k.top('#seen-h'); await k.g.evaluate((y) => scrollTo(0, y - 110), y); await k.wait(500); await k.begin(); k.mark('list'); await k.wait(600)
    const q = await k.find('button[aria-pressed]', 'No FC'); await k.click(q[0], q[1], 800); k.mark('fc'); await k.wait(1700); const r = await k.find('button[aria-pressed]', 'No insurance'); await k.click(r[0], r[1], 600); await k.wait(2200)
  },
  crash: async (k) => {
    await k.go('/app/crash', 'Van hits'); await k.g.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.textContent.includes('Calm road')).click()); await k.wait(7000)
    const s = await k.top('button', 'Van hits'); await k.g.evaluate((y) => scrollTo(0, y), s - 110); await k.wait(600)
    await k.begin(); await k.wait(200); const q = await k.find('button', 'Van hits'); await k.click(q[0], q[1], 600); k.mark('click')
    await k.seen('Crash found'); k.mark('found'); await k.seen('is on the way'); k.mark('call'); await k.wait(1200)
    const y = await k.g.evaluate(() => { const r = [...document.querySelectorAll('[role=status]')].find((x) => /on the way/.test(x.textContent)); return r.getBoundingClientRect().top + scrollY }); await k.scroll(y - 110, 800); k.mark('map'); await k.wait(6500)
  },
}
await Promise.all(process.argv.slice(2).map((n) => record(n, S[n]).catch((e) => console.log(n, 'FAILED', e.message))))
