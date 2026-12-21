// Build on GitHub, deploy that exact successful main artifact from an authenticated machine.
// Neither the CI jobs nor the public repo need any Cloudflare credentials.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { createRequire } from 'node:module'

const repo = 'pardamike/education'
const project = 'dinogarten'
const mode = process.argv[2]
if (!['check', 'preview', 'production'].includes(mode)) throw Error('Choose check, preview or production.')
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' }).trim()
const require = createRequire(import.meta.url)
const wrangler = join(dirname(require.resolve('wrangler/package.json')), require('wrangler/package.json').bin.wrangler)
const pages = (...args) => execFileSync(process.execPath, [wrangler, 'pages', ...args], {
  stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }
})
const main = () => gh('api', 'repos/' + repo + '/commits/main', '--jq', '.sha')
const sha = main()
const runs = JSON.parse(gh('run', 'list', '-R', repo, '--workflow', 'site.yml', '--branch', 'main',
  '--commit', sha, '--json', 'databaseId,headSha,status,conclusion,url,event'))
const run = runs.find(r => r.headSha === sha && ['push', 'workflow_dispatch'].includes(r.event))
if (run?.conclusion !== 'success') {
  throw Error('No successful release for current main ' + sha + '. Check ' +
    (run?.url || 'https://github.com/' + repo + '/actions/workflows/site.yml'))
}
console.log('Using main ' + sha + ' from ' + run.url)
const dir = mkdtempSync(join(tmpdir(), 'dinogarten-release-'))
try {
  gh('run', 'download', String(run.databaseId), '-R', repo, '--name', 'dinogarten-' + sha, '--dir', dir)
  for (const file of ['index.html', '404.html', '_headers', 'sitemap.xml', 'app/index.html', 'app/app.webmanifest', 'app/sw.js']) {
    if (!statSync(join(dir, file)).size) throw Error('Missing ' + file)
  }
  if (JSON.parse(readFileSync(join(dir, 'app/app.webmanifest'))).start_url !== '/app/') throw Error('Unexpected start URL')
  if (mode === 'preview') {
    // Serve the tested artifact on loopback. Never create a public preview or branch alias.
    console.log('Local preview only. Press Ctrl+C to stop.')
    pages('dev', dir, '--ip', '127.0.0.1', '--port', '8794', '--compatibility-date', '2026-12-15')
  } else {
    // A read-only call prevents silently creating a new project under a different account.
    pages('deployment', 'list', '--project-name', project, '--environment', 'production')
    if (mode === 'production') {
      if (main() !== sha) throw Error('Main changed during the download. Check the latest build before deploying.')
      console.log('Publishing to ' + project + ' on branch main')
      pages('deploy', dir, '--project-name', project, '--branch', 'main', '--commit-hash', sha,
        '--commit-message', 'Dinogarten ' + sha.slice(0, 8), '--commit-dirty=false')
    } else {
      console.log('Verified the GitHub release and Cloudflare connection. Nothing was deployed.')
    }
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
