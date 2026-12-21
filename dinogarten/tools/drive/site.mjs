import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { serveSite } from './web-server.mjs'

const root = process.argv[2] ?? fileURLToPath(new URL('../../out/site/', import.meta.url))
const publicOrigin = 'https://dinogarten.com'
const routes = ['/', '/guide/', '/privacy/']
const site = await serveSite(root)
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] })
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  const problems = new Set()
  page.on('pageerror', error => problems.add(error.message))
  page.on('response', response => { if (!response.ok()) problems.add(response.url()) })
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin === site.origin) return route.continue()
    problems.add('Unexpected request ' + url.href)
    return route.abort()
  })
  const sitemap = await readFile(join(root, 'sitemap.xml'), 'utf8')
  const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1])
  assert.deepEqual(locations.sort(), routes.map(path => publicOrigin + path).sort())
  assert.ok((await readFile(join(root, 'robots.txt'), 'utf8')).includes(publicOrigin + '/sitemap.xml'))
  assert.ok(site.hasFile('/404.html'))
  // Keep automatic proxy script injection off the parent pages as well as the offline game.
  const headers = await readFile(join(root, '_headers'), 'utf8')
  assert.match(headers, /^\/\*\n(?:[ \t].*\n)*?\s+Cache-Control: .*\bno-transform\b/m)
  assert.match(await readFile(join(root, 'app/index.html'), 'utf8'), /name="robots" content="noindex"/)
  const titles = new Set()
  const ids = new Map()
  const references = []
  for (const path of routes) {
    await page.goto(site.origin + path)
    titles.add(await page.title())
    assert.equal(await page.locator('h1').count(), 1, path)
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), publicOrigin + path)
    assert.ok(await page.locator('meta[name=description]').getAttribute('content'))
    const social = new URL(await page.locator('meta[property="og:image"]').getAttribute('content'))
    assert.equal(social.origin, publicOrigin)
    assert.ok(site.hasFile(social.pathname))
    assert.ok(await page.locator('a[href="/app/"]').count() > 0)
    ids.set(path, await page.locator('[id]').evaluateAll(elements => elements.map(e => e.id)))
    references.push(...await page.locator('[href],[src]').evaluateAll(elements =>
      elements.map(el => el.getAttribute('href') ?? el.getAttribute('src'))))
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 820 })
      await page.evaluate(() => document.fonts.ready)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, path + ' overflows at ' + width)
    }
  }
  assert.equal(titles.size, routes.length)
  for (const ref of references) {
    const url = new URL(ref, site.origin)
    if (url.origin !== site.origin && url.origin !== publicOrigin) continue
    assert.ok(site.hasFile(url.pathname), ref)
    if (url.hash) assert.ok(ids.get(url.pathname)?.includes(url.hash.slice(1)), ref)
  }
  await page.goto(site.origin)
  assert.equal(await page.locator('link[rel=manifest]').getAttribute('href'), '/app/app.webmanifest')
  assert.match(await page.locator('.promises').innerText(), /No tracking/)
  assert.match(await page.locator('#parents').textContent(), /Cloudflare Pages.*hosting the game for free/)
  const schema = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent())
  assert.equal(schema['@graph'].find(item => item['@type'] === 'WebSite').url, publicOrigin + '/')
  for (const button of await page.locator('[data-shot]').all()) {
    await button.click()
    assert.equal(await button.getAttribute('aria-pressed'), 'true')
    await page.locator('#lesson').evaluate(image => image.decode())
  }
  await page.locator('[data-step="1"]').click()
  assert.equal(await page.locator('#lesson').getAttribute('src'), '/img/letters.webp')
  await page.setViewportSize({ width: 375, height: 812 })
  await page.locator('.menu').click()
  await page.locator('#nav a[href="#offline"]').click()
  assert.equal(await page.locator('.menu').getAttribute('aria-expanded'), 'false')
  for (const item of await page.locator('.instructions details').all()) {
    if (!await item.evaluate(el => el.open)) await item.locator('summary').click()
    assert.ok(await item.locator('a[href="/app/"]').isVisible())
    assert.match(await item.innerText(), /Ready offline/)
  }
  // Exercise both install buttons without installing an app on the test machine.
  const install = page.locator('[data-install]')
  const dialog = page.locator('#install-dialog')
  assert.equal(await install.count(), 2)
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'install', { configurable: true, value: undefined })
    const event = new Event('beforeinstallprompt', { cancelable: true })
    window.promptCalls = 0
    event.prompt = async () => { window.promptCalls++ }
    event.userChoice = Promise.resolve({ outcome: 'dismissed' })
    window.dispatchEvent(event)
  })
  await install.first().click()
  assert.equal(await page.evaluate(() => window.promptCalls), 1)
  assert.equal(await dialog.isVisible(), false)
  await install.last().click()
  await dialog.waitFor()
  assert.match(await dialog.innerText(), /Computer or Chromebook/)
  assert.match(await dialog.innerText(), /Ready offline/)
  assert.equal(await dialog.locator('.play').getAttribute('href'), '/app/')
  await dialog.locator('button').click()
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'install', { value: async () => ({}) })
  })
  await install.last().click()
  await dialog.waitFor()
  assert.match(await dialog.innerText(), /new icon/)
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  assert.deepEqual([...problems], [])
  console.log('PASS public pages, screenshots, search metadata, internal links, install buttons and device instructions')
} finally {
  await browser.close()
  await site.stop()
}
