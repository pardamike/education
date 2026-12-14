// Check an installed copy against a disposable profile. Use the test driver's pinned Playwright, not a second install.
import assert from 'node:assert/strict'
import { realpathSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(new URL('../drive/package.json', import.meta.url))
const { _electron: electron } = require('playwright-core')
const [, , executablePath, profile, phase, screenshot] = process.argv
assert.ok(executablePath && profile && ['create', 'resume'].includes(phase))
const expectedProfile = realpathSync(profile)
// Hosted test VMs can lack a GPU. The installed game itself uses the default graphics settings.
const hosted = process.env.RUNNER_ENVIRONMENT === 'github-hosted'
const graphics = hosted && process.platform === 'win32' ? ['--enable-unsafe-swiftshader'] : []
const app = await electron.launch({
  executablePath,
  args: [`--user-data-dir=${expectedProfile}`, '--mute-audio', ...graphics],
  env: { ...process.env, DINOGARTEN_HIDDEN: '1', ELECTRON_RENDERER_URL: '' },
  timeout: 60000
})

try {
  const installed = await app.evaluate(({ app }) => ({
    packaged: app.isPackaged,
    version: app.getVersion(),
    profile: app.getPath('userData')
  }))
  assert.equal(installed.packaged, true)
  assert.equal(installed.version, require('../../package.json').version)
  assert.equal(realpathSync(installed.profile), expectedProfile)

  const page = await app.firstWindow({ timeout: 60000 })
  page.setDefaultTimeout(90000)
  page.on('pageerror', error => console.error(error.message))
  await page.waitForLoadState('load')
  const noGraphics = hosted && process.platform === 'darwin' &&
    !await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2')))
  if (noGraphics) {
    console.log('::warning::No WebGL 2 on this hosted Mac. Checking the installed save API only. Verify gameplay on a Mac with graphics before release.')
    const save = { players: [{ id: 'setup-rex', name: 'Rex', colour: 'green', level: 1, turns: {}, won: false }] }
    if (phase === 'create') await page.evaluate(data => window.saves.write(data), save)
    assert.deepEqual(await page.evaluate(() => window.saves.read()), save)
    console.log(`Dinogarten ${installed.version} verified the saved player via the preload API (${phase}).`)
  } else {
    await checkGame(page)
  }
} finally {
  await app.close()
}

async function checkGame(page) {
  if (phase === 'create') {
    await page.getByRole('textbox', { name: 'Name' }).fill('Rex')
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    await page.waitForFunction(async () => (await window.saves.read())?.players[0]?.name === 'Rex')
  } else {
    const player = page.locator('[data-player="Rex"]')
    await player.waitFor()
    await page.screenshot({ path: screenshot, animations: 'disabled' })
    await player.click()
  }
  await page.waitForFunction(() => window.dinogarten?.state().loaded)
  assert.equal(await page.evaluate(() => window.dinogarten.progress().level), 1)
  console.log(`Dinogarten loaded the game for Rex (${phase}).`)
}
