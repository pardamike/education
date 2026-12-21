import { createReadStream } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join } from 'node:path'

const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.webmanifest': 'application/manifest+json', '.json': 'application/json',
  '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon', '.glb': 'model/gltf-binary', '.txt': 'text/plain'
}

// Only serve files present in the build. Keep the HTTP cache empty so a successful cold
// navigation after shutdown proves that the service worker can serve the app on its own.
export async function serveSite(directory, port = 0) {
  const files = new Map()
  for (const name of await readdir(directory, { recursive: true })) {
    const file = join(directory, name)
    const info = await stat(file)
    if (info.isFile()) files.set('/' + name, { file, size: info.size })
  }
  if (!files.has('/app/index.html')) throw new Error(`Missing built app in ${directory}/app/`)
  const requests = []
  const server = createServer((req, res) => {
    if (!port) requests.push({ method: req.method, path: req.url })
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname
    const entry = files.get(pathname.endsWith('/') ? pathname + 'index.html' : pathname)
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end()
    // Pages serves the directory URL as canonical. A worker that insists on caching
    // index.html with redirect: 'error' will fail installation under these conditions.
    if (pathname === '/app/index.html' || ['/guide', '/privacy', '/app'].includes(pathname)) {
      return res.writeHead(308, { Location: pathname.replace(/\/index\.html$/, '') + '/' }).end()
    }
    if (!entry) return res.writeHead(404).end()
    res.writeHead(200, {
      'Content-Type': mime[extname(entry.file)] ?? 'application/octet-stream',
      'Content-Length': entry.size,
      'Cache-Control': 'no-store'
    })
    if (req.method === 'HEAD') return res.end()
    createReadStream(entry.file).on('error', () => res.destroy()).pipe(res)
  })
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve))
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    requests,
    hasFile(pathname) { return files.has(pathname.endsWith('/') ? pathname + 'index.html' : pathname) },
    async stop() {
      if (!server.listening) return
      await new Promise(resolve => { server.close(resolve); server.closeAllConnections() })
    }
  }
}

if (import.meta.main) {
  const site = await serveSite('out/site', 8794)
  console.log(`Preview Dinogarten at ${site.origin}/ or play at ${site.origin}/app/`)
}
