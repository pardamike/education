// Run from dinogarten/. The parent site build owns everything outside /app/.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, globSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import react from '@vitejs/plugin-react'
import ffmpeg from 'ffmpeg-static'
import { build } from 'vite'
import { audioPacks } from './audio.mjs'

const outDir = resolve('out/site/app')
const file = name => join(outDir, name)
const packs = await audioPacks()
const voices = { opus: packs.opus.file, mp3: packs.mp3.file }
await build({
  root: resolve('src/renderer/web'),
  base: '/app/',
  configFile: false,
  logLevel: 'error',
  plugins: [react()],
  define: { __VOICE_FILES__: JSON.stringify(voices) },
  resolve: {
    alias: { '@content': resolve('content') },
    // Prefer voice.web.ts here. The Electron test driver still observes individual .ogg files.
    extensions: ['.web.ts', '.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json']
  },
  build: { target: ['es2022', 'safari16.4'], assetsInlineLimit: 0, outDir, emptyOutDir: true }
})

for (const { file: name, data } of Object.values(packs)) writeFileSync(file(name), data)
for (const size of [192, 512]) {
  execFileSync(ffmpeg, [
    '-loglevel', 'error', '-i', 'build/icon.png', '-vf', `scale=${size}:${size}:flags=lanczos`,
    '-frames:v', '1', '-y', file(`dino-${size}.png`)
  ])
}
copyFileSync('CREDITS.md', file('credits.txt'))
copyFileSync('../LICENSE', file('license.txt'))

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
