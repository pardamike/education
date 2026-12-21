// Make the entire page fullscreen so the controls and dialogs travel with the canvas.
const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?(): void }
const doc = document as Document & {
  webkitFullscreenEnabled?: boolean
  webkitFullscreenElement?: Element | null
  webkitExitFullscreen?(): void
}
const button = document.querySelector<HTMLButtonElement>('#fullscreen')!
const help = document.querySelector<HTMLDialogElement>('#fullscreen-help')!
const browserFullscreen = matchMedia('(display-mode: fullscreen)')
const standalone = matchMedia('(display-mode: standalone)')
const appleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

function active(): boolean {
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement)
}

function available(): boolean {
  return (doc.fullscreenEnabled && typeof root.requestFullscreen === 'function') ||
    Boolean(doc.webkitFullscreenEnabled && root.webkitRequestFullscreen && doc.webkitExitFullscreen)
}

let orientationLocked = false
function syncButton(): void {
  const on = active()
  if (!on && orientationLocked) {
    screen.orientation.unlock()
    orientationLocked = false
  }
  const installed = standalone.matches || (navigator as Navigator & { standalone?: boolean }).standalone
  // The browser owns F11 and some installed windows have no further mode to enter.
  button.hidden = !on && (browserFullscreen.matches || Boolean(installed && !available()))
  const label = on ? 'Exit fullscreen' : available() ? 'Enter fullscreen' : 'Fullscreen options'
  button.title = label
  button.setAttribute('aria-label', label)
  button.setAttribute('aria-pressed', String(on))
}

function showHelp(): void {
  document.getElementById('fullscreen-tip')!.textContent = active()
    ? 'Use your browser’s exit control or press Escape to leave fullscreen.'
    : appleMobile
      ? 'In Safari, tap Share, then Add to Home Screen. Turn on Open as Web App if shown, then tap Add. Open Dinogarten from the new icon. It may have separate saved players.'
      : 'Open this page directly in a browser that allows fullscreen, or use the fullscreen option in your browser menu.'
  if (!help.open) help.showModal()
}

button.addEventListener('click', async () => {
  try {
    if (doc.fullscreenElement) await doc.exitFullscreen()
    else if (doc.webkitFullscreenElement) doc.webkitExitFullscreen?.()
    else if (!available()) showHelp()
    else if (doc.fullscreenEnabled && root.requestFullscreen) {
      await root.requestFullscreen({ navigationUI: 'hide' })
      // A phone may decline this request. The rotate prompt still covers portrait.
      if (matchMedia('(pointer: coarse)').matches && screen.orientation?.lock) {
        try {
          await screen.orientation.lock('landscape')
          orientationLocked = true
        } catch {
          // Fullscreen remains usable without an orientation lock.
        }
      }
    } else root.webkitRequestFullscreen?.()
  } catch {
    showHelp()
  }
  syncButton()
})

// Listen for browser-initiated changes too, including Escape and mobile Back.
for (const name of ['fullscreenchange', 'webkitfullscreenchange']) {
  document.addEventListener(name, syncButton)
}
doc.addEventListener('webkitfullscreenerror', showHelp)
browserFullscreen.addEventListener('change', syncButton)
standalone.addEventListener('change', syncButton)
syncButton()

export {}
