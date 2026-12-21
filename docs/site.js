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
