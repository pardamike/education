// Run from dinogarten/. The parent site build owns everything outside /app/.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, globSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve, sep } from 'node:path'
import ffmpeg from 'ffmpeg-static'
import { build } from 'vite'
import { audioPacks } from './audio.mjs'

const outDir = resolve('out/site/app')
const file = name => join(outDir, name)
const packs = await audioPacks()
const voices = { opus: packs.opus.file, mp3: packs.mp3.file }
await build({
  root: resolve('web'),
  base: '/app/',
  configFile: false,
  logLevel: 'error',
  define: { __VOICE_FILES__: JSON.stringify(voices) },
  resolve: { alias: { '@content': resolve('content') } },
  build: { target: ['es2022', 'safari16.4'], assetsInlineLimit: 0, outDir, emptyOutDir: true }
})

for (const { file: name, data } of Object.values(packs)) writeFileSync(file(name), data)
for (const size of [192, 512]) {
  execFileSync(ffmpeg, [
    '-loglevel', 'error', '-i', 'web/icon.png', '-vf', `scale=${size}:${size}:flags=lanczos`,
    '-frames:v', '1', '-y', file(`dino-${size}.png`)
  ])
}
copyFileSync('CREDITS.md', file('credits.txt'))
// Include the notices for the libraries bundled into the game, including React DOM's scheduler.
const require = createRequire(import.meta.url)
const notices = ['react', 'react-dom', 'scheduler', 'three'].map(name => {
  const from = name === 'scheduler' ? createRequire(require.resolve('react-dom')) : require
  const dir = name === 'three' ? resolve('node_modules/three') : dirname(from.resolve(name + '/package.json'))
  return name + '\n' + readFileSync(join(dir, 'LICENSE'), 'utf8').trim()
})
writeFileSync(file('license.txt'), [readFileSync('../LICENSE', 'utf8').trim(), ...notices].join('\n\n') + '\n')

// Build the worker last. Its URL stays put, its contents change with any asset,
// and a partial deployment can't mix old and new files in the offline copy.
const worker = readFileSync('tools/web/sw.js', 'utf8')
const integrity = {}
for (const path of globSync('**/*', { cwd: outDir }).sort()) {
  if (!statSync(file(path)).isFile()) continue
  integrity[path.split(sep).join('/')] = 'sha256-' + createHash('sha256').update(readFileSync(file(path))).digest('base64')
}
const version = createHash('sha256').update(worker).update(JSON.stringify(integrity)).digest('hex').slice(0, 16)
const manifest = { version, integrity, voices }
writeFileSync(file('sw.js'), `const site = ${JSON.stringify(manifest)}\n${worker}`)
console.log(`Built /app/ version ${version} in ${outDir}`)
