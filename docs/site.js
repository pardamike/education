const menu = document.querySelector('.menu')
const nav = document.querySelector('#nav')
function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open))
  nav.classList.toggle('open', open)
}
menu.addEventListener('click', () => setMenu(!nav.classList.contains('open')))
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) setMenu(false)
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    setMenu(false)
    menu.focus()
  }
})

const examples = [...document.querySelectorAll('[data-shot]')]
const image = document.querySelector('#lesson')
let showing = 0
function show(index) {
  showing = (index + examples.length) % examples.length
  const selected = examples[showing]
  for (const example of examples) example.setAttribute('aria-pressed', String(example === selected))
  image.src = '/img/' + selected.dataset.shot + '.webp'
  image.alt = selected.dataset.alt
  document.querySelector('#caption').textContent = selected.querySelector('strong').textContent + ' · ' + (showing + 1) + ' of ' + examples.length
}
examples.forEach((example, i) => example.addEventListener('click', () => show(i)))
for (const arrow of document.querySelectorAll('[data-step]')) {
  arrow.addEventListener('click', () => show(showing + Number(arrow.dataset.step)))
}

// Suggest the relevant instructions, leaving all platforms available.
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const platform = apple ? 'apple' : /Android/.test(navigator.userAgent) ? 'android' : 'computer'
const section = document.querySelector('.instructions')
const target = [...section.children].find(el => el.id === location.hash.slice(1)) ?? document.getElementById(platform)
target.open = true

// The landing page and the game point to the same manifest and /app/ start URL.
// Keep the browser prompt for a tap. Safari and some managed devices require manual steps.
const installDialog = document.querySelector('#install-dialog')
const installTitle = document.querySelector('#install-title')
const installSteps = document.querySelector('#install-steps')
let promptEvent
let installed = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault()
  promptEvent = event
})
window.addEventListener('appinstalled', () => {
  installed = true
  promptEvent = undefined
})

function explainInstall() {
  const device = document.getElementById(platform)
  installTitle.textContent = 'Install on ' + device.querySelector('summary').textContent
  installSteps.replaceChildren(device.querySelector('ol').cloneNode(true))
  installDialog.showModal()
}

function afterInstall() {
  installTitle.textContent = 'Ready to play?'
  installSteps.textContent = 'Open Dinogarten from its new icon while online. Wait for “Ready offline” before you disconnect or create a player.'
  installDialog.showModal()
}

async function installGame() {
  if (installed) return afterInstall()
  try {
    if (promptEvent) {
      // A browser-provided install prompt is single-use, even when dismissed.
      const event = promptEvent
      promptEvent = undefined
      await event.prompt()
      if ((await event.userChoice).outcome === 'accepted') afterInstall()
      return
    }
    if (typeof navigator.install === 'function') {
      await navigator.install()
      afterInstall()
      return
    }
  } catch (error) {
    // Respect a dismissal. If the browser doesn't support this install, show its steps.
    if (error.name === 'AbortError') return
  }
  explainInstall()
}

for (const button of document.querySelectorAll('[data-install]')) {
  button.addEventListener('click', installGame)
}
