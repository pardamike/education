// Use electron-builder's signing hook so the installed app and NSIS uninstaller
// are signed before the outer installer is assembled. Authentication stays in Azure.
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Arch, build, Platform } from 'electron-builder'

function required(name) {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`Set ${name} before requesting a signed Windows build.`)
  return value
}

const azureSignOptions = {
  endpoint: required('AZURE_SIGNING_ENDPOINT'),
  codeSigningAccountName: required('AZURE_SIGNING_ACCOUNT'),
  certificateProfileName: required('AZURE_SIGNING_PROFILE'),
  publisherName: required('AZURE_SIGNING_PUBLISHER'),
}
if (process.platform !== 'win32') throw new Error('Build the signed Windows installer on Windows.')

const projectDir = fileURLToPath(new URL('../../', import.meta.url))
const output = join(projectDir, 'release')
await mkdir(output, { recursive: true })
const staging = await mkdtemp(join(output, '.windows-signed-'))
try {
  await build({
    projectDir,
    targets: Platform.WINDOWS.createTarget('nsis', Arch.x64),
    publish: 'never',
    config: {
      directories: { output: staging },
      forceCodeSigning: true,
      win: { azureSignOptions },
    },
  })
  const filename = 'Dinogarten-windows.exe'
  const installer = join(staging, filename)
  const app = join(staging, 'win-unpacked', 'Dinogarten.exe')
  execFileSync('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-Command', `
      $ErrorActionPreference = 'Stop'
      foreach ($file in $env:INSTALLER_PATH, $env:APP_PATH) {
        $sig = Get-AuthenticodeSignature -LiteralPath $file
        if ($sig.Status -ne 'Valid' -or -not $sig.TimeStamperCertificate) {
          throw "Missing valid timestamped signature on $file"
        }
        $publisher = $sig.SignerCertificate.GetNameInfo('SimpleName', $false)
        if ($publisher -ne $env:AZURE_SIGNING_PUBLISHER) { throw "Unexpected publisher on $file" }
      }
    `,
  ], { stdio: 'inherit', env: { ...process.env, INSTALLER_PATH: installer, APP_PATH: app } })
  await rename(installer, join(output, filename))
  console.log(`Verified release/${filename}`)
} finally {
  await rm(staging, { recursive: true, force: true })
}
