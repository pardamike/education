const messages = { saves: '', audio: '' }

export function warn(kind: keyof typeof messages, message: string): void {
  const warning = document.getElementById('warn')!
  messages[kind] = message
  warning.textContent = Object.values(messages).filter(Boolean).join(' ')
  warning.hidden = !warning.textContent
}

declare const __VOICE_FILES__: { opus: string; mp3: string }
export let offline: Promise<void>
export let voiceFile: string

function confirmCache(worker: ServiceWorker): Promise<void> {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel()
    channel.port1.onmessage = ({ data }) => {
      channel.port1.close()
      if (data.ready && data.pack === voiceFile) resolve()
      else reject(new Error('Offline game files unavailable'))
    }
    worker.postMessage('offline-status', [channel.port2])
  })
}

async function prepare(badge: HTMLElement, codec: string): Promise<void> {
  const service = navigator.serviceWorker
  if (!service) throw new Error('Offline storage unavailable')
  const registration = await service.register(`./sw.js?audio=${codec}`, { scope: './', updateViaCache: 'none' })
  if (!registration.active && registration.installing) {
    const worker = registration.installing
    await new Promise<void>((resolve, reject) => {
      const check = () => {
        if (worker.state === 'redundant') reject(new Error('Offline download failed'))
        if (worker.state === 'activated') resolve()
      }
      worker.addEventListener('statechange', check)
      check()
    })
  }
  const active = (await service.ready).active
  if (!active) throw new Error('No active service worker')
  await confirmCache(active)
  badge.dataset.ready = 'true'
  const showStatus = () => {
    badge.textContent = registration.waiting ? 'Ready offline · Reopen for update' : '✓ Ready offline'
  }
  const watchInstall = () => registration.installing?.addEventListener('statechange', showStatus)
  registration.addEventListener('updatefound', watchInstall)
  watchInstall()
  showStatus()
}

export function startOffline(): void {
  const badge = document.getElementById('offline')!
  const codec = new Audio().canPlayType('audio/ogg; codecs="opus"') ? 'opus' : 'mp3'
  voiceFile = __VOICE_FILES__[codec]
  // A stalled install must not keep lessons waiting indefinitely.
  const slow = window.setTimeout(() => { badge.textContent = 'Online play only' }, 45000)
  offline = prepare(badge, codec).catch(error => {
    console.warn('Offline setup', error)
    badge.textContent = 'Online play only'
  }).finally(() => window.clearTimeout(slow))
}
