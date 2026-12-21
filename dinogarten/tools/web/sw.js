// build.mjs supplies site.version, site.integrity and site.voices.
const scope = self.registration.scope
const format = new URL(self.location).searchParams.get('audio') === 'mp3' ? 'mp3' : 'opus'
const prefix = 'dinogarten-app-'
const cacheName = prefix + site.version + '-' + format
const files = Object.keys(site.integrity).filter(path => !path.endsWith('.bin') || path === site.voices[format])
// Static hosts can redirect /app/index.html to /app/. Cache the canonical URL.
const address = path => path === 'index.html' ? scope : new URL(path, scope).href
const urls = new Set(files.map(address))

async function fill(cache, paths) {
  const requests = paths.map(path => new Request(address(path), {
    integrity: site.integrity[path],
    cache: 'no-cache',
    redirect: 'error'
  }))
  await cache.addAll(requests)
}

// addAll commits atomically. Never skipWaiting: an active lesson keeps all its
// own assets and the new version takes over only after the old windows close.
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => fill(cache, files)))
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})

// Check the active version's exact cache, including all models and the voice
// pack, and repair missing entries when online after storage pressure.
self.addEventListener('message', event => {
  if (event.data !== 'offline-status' || !event.ports[0]) return
  event.waitUntil((async () => {
    const port = event.ports[0]
    try {
      const cache = await caches.open(cacheName)
      const saved = new Set((await cache.keys()).map(request => request.url))
      const missing = files.filter(path => !saved.has(address(path)))
      if (missing.length) await fill(cache, missing)
      port.postMessage({ ready: true, pack: site.voices[format] })
    } catch {
      port.postMessage({ ready: false })
    }
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return
  const url = new URL(request.url)
  url.search = ''
  if (url.href === scope + 'index.html') url.href = scope
  if (!urls.has(url.href)) return
  event.respondWith((async () => {
    const hit = await caches.match(url.href, { cacheName }).catch(() => undefined)
    return hit || fetch(request)
  })())
})
