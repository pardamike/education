import { offline, voiceFile, warn } from '../web/status'

// Keep one context alive. Mobile browsers require resume() inside a gesture,
// including after a phone call or switching away from the game.
let context: AudioContext | undefined
function unlock(): AudioContext {
  context ??= new AudioContext()
  if (context.state !== 'running') void context.resume().catch(() => {})
  return context
}

export function enableAudio(): void {
  for (const kind of ['pointerdown', 'touchend', 'keydown', 'click']) {
    document.addEventListener(kind, () => {
      try {
        unlock()
      } catch {
        warn('audio', 'This browser could not start audio.')
      }
    }, { capture: true, passive: true })
  }

  document.addEventListener('visibilitychange', () => {
    if (!context) return
    if (document.hidden) void context.suspend().catch(() => {})
    else unlock()
  })
}

const delay = (ms: number) => new Promise<void>(resolve => window.setTimeout(resolve, ms))

async function getPack() {
  await Promise.race([offline, delay(8000)])
  const url = new URL(voiceFile, location.href)
  let cached: Response | undefined
  try {
    cached = await window.caches?.match(url)
  } catch {
    // Storage can be blocked while ordinary online audio is still available.
  }
  const response = cached ?? await fetch(url, { signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw new Error('Missing voice pack')
  const bytes = await response.arrayBuffer()
  const size = new DataView(bytes).getUint32(0, true)
  const index: Record<string, [number, number]> = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, size)))
  return (key: string) => {
    if (!index[key]) throw new Error(`Missing recording for ${key}`)
    const [offset, length] = index[key]
    const start = 4 + size + offset
    return bytes.slice(start, start + length)
  }
}

let pack: ReturnType<typeof getPack> | undefined
interface Line {
  finish: (heard: boolean) => void
  source?: AudioBufferSourceNode
}
let current: Line | null = null

export function hush(): void {
  const line = current
  current = null
  if (line?.source) {
    line.source.onended = null
    line.source.stop()
    line.source.disconnect()
  }
  line?.finish(false)
}

async function speak(key: string, line: Line): Promise<void> {
  const done = () => {
    if (current !== line) return
    current = null
    line.source?.disconnect()
    line.finish(true)
  }
  try {
    const audio = unlock()
    const read = await (pack ??= getPack().catch(error => {
      pack = undefined
      throw error
    }))
    if (current !== line) return
    const clip = await audio.decodeAudioData(read(key))
    if (current !== line) return
    // A suspended audio source would never emit "ended" to advance the lesson.
    if (!document.hidden && audio.state !== 'running') {
      const resumed = await Promise.race([audio.resume().then(() => true), delay(1500)])
      if (current !== line) return
      if (!resumed) throw new Error('Playback is blocked')
    }
    const source = audio.createBufferSource()
    source.buffer = clip
    source.connect(audio.destination)
    source.onended = done
    source.start()
    line.source = source
    warn('audio', '')
  } catch (error) {
    if (current !== line) return
    console.warn('Audio', error)
    warn('audio', 'Couldn’t play a sound. Tap the speaker to try again.')
    window.setTimeout(done, 900)
  }
}

function play(key: string): Promise<boolean> {
  hush()
  return new Promise(finish => {
    current = { finish }
    void speak(key, current)
  })
}

export function say(dinosaur: string, line: string): Promise<boolean> {
  return play(`${dinosaur}/${line}`)
}

export function sound(letter: string): Promise<boolean> {
  return play(`sounds/${letter}`)
}
