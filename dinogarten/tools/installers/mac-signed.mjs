import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Arch, build, Platform } from 'electron-builder'

if (process.platform !== 'darwin') throw new Error('Build the signed Mac installer on macOS.')

const { APPLE_TEAM_ID: teamId, APPLE_KEYCHAIN_PROFILE, APPLE_ID, APPLE_APP_SPECIFIC_PASSWORD } = process.env
if (!/^[A-Z0-9]{10}$/.test(teamId ?? '')) {
  throw new Error('Set APPLE_TEAM_ID to the ten-character team ID for both Developer ID certificates.')
}
if (!APPLE_KEYCHAIN_PROFILE && !(APPLE_ID && APPLE_APP_SPECIFIC_PASSWORD)) {
  throw new Error('Set APPLE_KEYCHAIN_PROFILE or both APPLE_ID and APPLE_APP_SPECIFIC_PASSWORD for notarization.')
}

const projectDir = fileURLToPath(new URL('../../', import.meta.url))
const output = join(projectDir, 'release')
await mkdir(output, { recursive: true })
// Keep the downloadable file intact until both tickets and signatures pass verification.
const staging = await mkdtemp(join(output, '.mac-signed-'))
try {
  const identity = `(${teamId})`
  const entitlements = join(projectDir, 'build/mac/entitlements.plist')
  await build({
    projectDir,
    targets: Platform.MAC.createTarget('pkg', Arch.universal),
    publish: 'never',
    config: {
      directories: { output: staging },
      forceCodeSigning: true,
      mac: {
        identity,
        type: 'distribution',
        hardenedRuntime: true,
        entitlements,
        entitlementsInherit: entitlements,
        notarize: true,
      },
      pkg: { identity },
    },
  })

  const app = join(staging, 'mac-universal/Dinogarten.app')
  const filename = 'Dinogarten-mac.pkg'
  const pkg = join(staging, filename)
  const verify = (tool, args) => execFileSync(tool, args, { stdio: 'inherit' })
  verify('codesign', ['--verify', '--deep', '--strict', '--verbose=2', app])
  verify('xcrun', ['stapler', 'validate', app])
  verify('spctl', ['--assess', '--type', 'execute', '--verbose', app])
  verify('pkgutil', ['--check-signature', pkg])
  verify('xcrun', ['stapler', 'validate', pkg])
  verify('spctl', ['--assess', '--type', 'install', '--verbose', pkg])
  await rename(pkg, join(output, filename))
  console.log(`Verified release/${filename}`)
} finally {
  await rm(staging, { recursive: true, force: true })
}
