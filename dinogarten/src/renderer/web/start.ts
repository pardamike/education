import './saves'
import './fullscreen'
import '../src/main'
import './web.css'

const guide = document.querySelector<HTMLDialogElement>('#help')!
document.getElementById('guide')!.addEventListener('click', () => guide.showModal())
