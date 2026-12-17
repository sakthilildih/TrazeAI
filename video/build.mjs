// Bundles the film. It reuses the website's own 3D street code and road signs.
import { build } from 'esbuild'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const web = path.resolve('../web')
// a few helpers in the website's files are private; the film needs them too
const extra = {
  'scene3d/world.ts': 'export { house, streetLight, teaStall, busStop, waterTank }',
  'scene3d/cast.ts': 'export { personTint, paintOf, AUTO, CAR, BUS, HELMET, SCOOTER, pick, carOf }',
}
const open = {
  name: 'open-helpers',
  setup(b) {
    b.onLoad({ filter: /scene3d\/(world|cast)\.ts$/ }, async (a) => {
      const key = Object.keys(extra).find((k) => a.path.endsWith(k))
      return { contents: (await readFile(a.path, 'utf8')) + '\n' + extra[key], loader: 'ts' }
    })
  },
}
await build({ entryPoints: ['src/film.ts'], bundle: true, format: 'iife', outfile: 'assets/film.js', plugins: [open], target: 'es2022', minify: true, logLevel: 'info' })

// the nine road signs of the website, as plain SVG files
await mkdir('.tmp', { recursive: true })
await build({
  stdin: {
    contents: `import {renderToStaticMarkup as r} from 'react-dom/server'; import {createElement as h} from 'react'; import {RoadSign} from '${web}/src/components/signs/RoadSign.tsx';
    export const signs=(n)=>r(h(RoadSign,{name:n}))`,
    resolveDir: web, loader: 'js',
  },
  bundle: true, format: 'cjs', platform: 'node', jsx: 'automatic', outfile: '.tmp/signs.cjs', logLevel: 'error',
})
const { default: m } = await import(pathToFileURL(path.resolve('.tmp/signs.cjs')))
const names = ['helmet', 'triple', 'speed', 'wrong-side', 'phone', 'crossing', 'crash', 'documents', 'board']
for (const n of names) {
  const svg = m.signs(n).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" ').replaceAll('var(--font-display)', 'Arial Narrow, Arial')
  await writeFile(`assets/sign-${n}.svg`, svg)
}
