// Build one static folder with independent marketing pages and a scoped game.
import { cpSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const site = resolve('out/site')
const pagesOnly = process.argv.includes('--pages-only')
if (!pagesOnly) rmSync(site, { recursive: true, force: true })
mkdirSync(site, { recursive: true })
cpSync('../docs', site, { recursive: true, filter: path => !path.endsWith('.DS_Store') })
for (const font of ['fredoka', 'nunito']) {
  const from = 'node_modules/@fontsource-variable/' + font
  cpSync(join(from, 'files', font + '-latin-wght-normal.woff2'), join(site, 'fonts', font + '.woff2'))
  cpSync(join(from, 'LICENSE'), join(site, 'fonts', font + '-license.txt'))
}
if (!pagesOnly) await import('./web/build.mjs')

const files = readdirSync(site, { recursive: true }).filter(f => statSync(join(site, f)).isFile())
for (const name of files) {
  if (statSync(join(site, name)).size > 25 * 1024 * 1024) throw Error('Exceeds Pages file size limit: ' + name)
}
console.log('Prepared ' + files.length + ' static files in ' + site)
