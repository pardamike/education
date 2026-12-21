import './fullscreen'
import '../src/main'
import './web.css'
import { startOffline } from './status'
import { enableAudio } from '../src/voice'

startOffline()
enableAudio()

const guide = document.querySelector<HTMLDialogElement>('#help')!
document.getElementById('guide')!.addEventListener('click', () => guide.showModal())
