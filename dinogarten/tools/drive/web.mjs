import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { serveSite } from './web-server.mjs'

// Playwright Core 1.55 can monitor requests issued inside a Chromium service worker.
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1'
const site = await serveSite(process.argv[2] ?? fileURLToPath(new URL('../../out/site/', import.meta.url)))
const profile = await mkdtemp(join(tmpdir(), 'dinogarten-web-'))
const appURL = site.origin + '/app/'
const problems = new Set()
let context

// Record real decoded samples and ended events while silencing the Web Audio destination.
// HTML media gets muted at its source too. Chrome's own output is muted separately at launch.
function installSilentAudioProbe() {
  const probe = window.testAudio = { endedWithSignal: 0 }
  const silent = new WeakMap()
  const connect = AudioNode.prototype.connect
  AudioNode.prototype.connect = function (target, ...ports) {
    if (target === this.context.destination) {
      if (!silent.has(target)) {
        const gain = this.context.createGain()
        gain.gain.value = 0
        connect.call(gain, target)
        silent.set(target, gain)
      }
      connect.call(this, silent.get(target), ...ports)
      return target
    }
    return connect.call(this, target, ...ports)
  }
  const start = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (...args) {
    const samples = this.buffer?.getChannelData(0)
    if (samples?.some(sample => Math.abs(sample) > 0.001)) {
      this.addEventListener('ended', () => probe.endedWithSignal++, { once: true })
    }
    return start.apply(this, args)
  }
  const play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function () {
    this.muted = true
    return play.call(this)
  }
}

function allowedRequest(method, url) {
  if (url.origin !== site.origin || !['GET', 'HEAD'].includes(method)) return false
  if (url.search && !(url.pathname === '/app/sw.js' && /^\?audio=(opus|mp3)$/.test(url.search))) return false
  return site.hasFile(url.pathname) || url.pathname === '/favicon.ico'
}

async function openGame(offline) {
  const args = ['--mute-audio']
  // Hosted Linux runners have no GPU. Chrome can render this local WebGL game with SwiftShader.
  if (process.platform === 'linux') args.push('--enable-unsafe-swiftshader', '--use-angle=swiftshader')
  context = await chromium.launchPersistentContext(profile, {
    channel: 'chrome', headless: true, args, hasTouch: true,
    isMobile: true, viewport: { width: 844, height: 390 }, deviceScaleFactor: 1
  })
  context.setDefaultTimeout(60_000)
  context.on('request', request => {
    const url = new URL(request.url())
    if (['http:', 'https:'].includes(url.protocol) && !allowedRequest(request.method(), url)) {
      problems.add(`Unexpected request ${request.method()} ${url.href}`)
    }
  })
  // Abort unexpected network traffic before it can leave the throwaway browser profile.
  await context.route(/^https?:/, route => {
    const req = route.request()
    return allowedRequest(req.method(), new URL(req.url())) ? route.continue() : route.abort()
  })
  await context.routeWebSocket(/.*/, socket => {
    problems.add(`Unexpected WebSocket ${socket.url()}`)
    return socket.close()
  })
  await context.addInitScript(installSilentAudioProbe)
  if (offline) {
    // Exercise the fallback on the cold launch as if the browser disallowed fullscreen.
    await context.addInitScript(() => {
      for (const key of ['fullscreenEnabled', 'webkitFullscreenEnabled']) {
        Object.defineProperty(document, key, { value: false })
      }
    })
  }
  const page = context.pages()[0]
  page.on('pageerror', error => problems.add(error.message))
  const response = await page.goto(appURL, { waitUntil: 'domcontentloaded' })
  assert.equal(response.status(), 200)
  if (offline) assert.ok(response.fromServiceWorker(), 'offline navigation came from the service worker')
  await page.locator('#offline[data-ready="true"]').waitFor({ state: 'attached' })
  await page.waitForFunction(() => window.dinogarten?.state().loaded)
  assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.ready).scope), appURL)
  return page
}

async function checkManifest(page) {
  const cdp = await context.newCDPSession(page)
  const { url, data, errors } = await cdp.send('Page.getAppManifest')
  assert.deepEqual(errors, [])
  const manifest = JSON.parse(data)
  assert.equal(manifest.name, 'Dinogarten')
  for (const field of ['scope', 'id', 'start_url']) assert.equal(new URL(manifest[field], url).href, appURL, field)
  assert.equal(manifest.display, 'standalone')
  assert.deepEqual((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors, [])
  await cdp.detach()
}

async function checkFullscreenPlacement(page) {
  const conflicts = await page.locator('#fullscreen').evaluate(toggle => {
    const rect = toggle.getBoundingClientRect()
    const hits = []
    if (rect.width === 0 || rect.height === 0 || rect.left < 0 || rect.top < 0 ||
        rect.right > innerWidth || rect.bottom > innerHeight) hits.push('viewport')
    if (!toggle.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))) {
      hits.push('touch target')
    }
    for (const control of document.querySelectorAll('button, input, #offline')) {
      if (control === toggle || !control.checkVisibility()) continue
      const other = control.getBoundingClientRect()
      if (rect.left < other.right && rect.right > other.left && rect.top < other.bottom && rect.bottom > other.top) {
        hits.push(control.id || control.getAttribute('aria-label') || control.className)
      }
    }
    return hits
  })
  assert.deepEqual(conflicts, [], 'Fullscreen control must be reachable and clear of other controls')
}

async function checkFullscreenToggle(page) {
  await checkFullscreenPlacement(page)
  await page.getByRole('button', { name: 'Enter fullscreen', exact: true }).tap()
  await page.waitForFunction(() => document.fullscreenElement === document.documentElement)
  const exit = page.getByRole('button', { name: 'Exit fullscreen', exact: true, pressed: true })
  await exit.tap()
  await page.waitForFunction(() => document.fullscreenElement === null)
  await page.getByRole('button', { name: 'Enter fullscreen', exact: true, pressed: false }).waitFor()
}

// Check the whole control grid before Playwright has a chance to scroll a button into view.
async function checkFits(page, selector, count) {
  await page.waitForFunction(({ selector, count }) => {
    const buttons = Array.from(document.querySelectorAll(selector))
    return buttons.length === count && buttons.every(button => {
      const rect = button.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0 && rect.left >= 0 && rect.top >= 0 &&
        rect.right <= innerWidth && rect.bottom <= innerHeight
    })
  }, { selector, count })
}

async function visitDinosaur(page) {
  await page.locator('.choose-dino').tap()
  const dinosaur = page.locator('.score-chip[data-animal="quetzalcoatlus"]')
  assert.equal(await page.locator('.choose-dino').getAttribute('aria-expanded'), 'true')
  await page.setViewportSize({ width: 568, height: 320 })
  await checkFits(page, '.score-chip', 16)
  await checkFullscreenPlacement(page)
  await page.setViewportSize({ width: 844, height: 390 })
  await dinosaur.tap()
  await page.locator('.choose-dino[aria-expanded="false"]').waitFor({ state: 'attached' })
}

// Hint keys pulse continuously. Tap their actual, unobscured centre without waiting
// for the animation to stop, just as a child tapping the screen would.
async function tapPulsingKey(page, key) {
  // The keyboard itself slides and scales into position when the question first opens.
  await page.locator('.keyboard').evaluate(async node => {
    await Promise.all(node.getAnimations().map(animation => animation.finished))
  })
  const point = await page.locator(`[data-key="${key}"]`).evaluate(button => {
    const rect = button.getBoundingClientRect()
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    return button.contains(document.elementFromPoint(x, y)) ? { x, y } : null
  })
  assert.ok(point, `Key ${key} must be reachable by touch`)
  await page.touchscreen.tap(point.x, point.y)
}

async function play() {
  const online = await openGame(false)
  await checkManifest(online)
  await online.setViewportSize({ width: 390, height: 844 })
  await online.locator('#rotate').waitFor()
  await online.setViewportSize({ width: 844, height: 390 })
  await online.locator('#rotate').waitFor({ state: 'hidden' })
  await checkFullscreenToggle(online)
  await online.getByRole('textbox', { name: 'Name' }).fill('Pip')
  await online.locator('.new-player .go').tap()
  const start = await online.evaluate(() => window.dinogarten.state())
  await visitDinosaur(online)
  // Check that a portrait tap really moves the player before skipping the rest of
  // the crossing on software-rendered CI. Local runs also exercise the full walk.
  await online.waitForFunction(({ x, z }) => {
    const now = window.dinogarten.state()
    return Math.hypot(now.x - x, now.z - z) > 0.25
  }, start)
  if (process.env.GITHUB_ACTIONS === 'true') {
    assert.ok(await online.evaluate(() => window.dinogarten.meet('quetzalcoatlus')))
  }
  await online.locator('.name-tiles [data-right]').tap({ timeout: 150_000 })
  await online.locator('.choices[data-type="I"]').waitFor()
  await online.waitForFunction(() => window.dinogarten.progress().turns.quetzalcoatlus === 1)
  await online.waitForFunction(() => window.testAudio.endedWithSignal > 0)
  assert.equal(await online.locator('#warn').textContent(), '')
  const packs = site.requests.filter(({ path }) => path.endsWith('.bin'))
  assert.equal(packs.length, 1, `Expected one audio pack download, got ${JSON.stringify(packs)}`)
  assert.match(packs[0].path, /\/voices-opus-[^/]+\.bin$/)
  console.log('Online installation, fullscreen entry and exit, touch selection, lesson audio and first turn passed.')

  await context.close()
  context = undefined
  await site.stop()
  console.log('Server stopped. Opening the saved profile in a new Chrome process.')
  const offline = await openGame(true)
  await offline.getByRole('button', { name: 'Fullscreen options' }).tap()
  const help = offline.locator('#fullscreen-help')
  await help.waitFor()
  assert.ok(await offline.locator('#fullscreen-tip').innerText(), 'Fullscreen help explains how to continue')
  await help.getByRole('button').tap()
  await help.waitFor({ state: 'hidden' })
  await offline.locator('button[data-player="Pip"]').tap()
  await offline.locator('.score-chip').first().waitFor({ state: 'attached' })
  assert.equal(await offline.evaluate(() => window.dinogarten.progress().turns.quetzalcoatlus), 1)
  // Skip only the return walk. The player still hears and answers the real lesson.
  assert.ok(await offline.evaluate(() => window.dinogarten.meet('quetzalcoatlus')))
  await offline.locator('.choices[data-type="I"]').waitFor()
  await offline.setViewportSize({ width: 480, height: 320 })
  await checkFits(offline, '.keyboard [data-key]', 36)
  await checkFullscreenPlacement(offline)
  await tapPulsingKey(offline, 'I')
  await offline.locator('.choices[data-type="PIP"]').waitFor()
  await offline.keyboard.type('pip')
  await offline.waitForFunction(() => window.dinogarten.progress().turns.quetzalcoatlus === 3)
  await offline.waitForFunction(() => window.testAudio.endedWithSignal > 0)
  assert.equal(await offline.locator('#warn').textContent(), '')
  console.log('Cold offline launch, fullscreen fallback, saved turn, touch and physical keys, and offline decoded audio passed.')
}

try {
  await play()
} catch (error) {
  const page = context?.pages()[0]
  if (page && !page.isClosed()) {
    const state = await page.evaluate(() => ({
      screen: document.body.innerText.slice(0, 300),
      world: window.dinogarten?.state?.(),
      progress: window.dinogarten?.progress?.(),
      audio: window.testAudio
    })).catch(() => undefined)
    if (state) console.error('Game at failure', state)
  }
  throw error
} finally {
  await context?.close()
  await site.stop()
  await rm(profile, { recursive: true, force: true })
  for (const { method, path } of site.requests) {
    if (!allowedRequest(method, new URL(path, appURL))) problems.add(`Unexpected server request ${method} ${path}`)
  }
  assert.deepEqual([...problems], [], 'Browser errors or unexpected network activity')
}
