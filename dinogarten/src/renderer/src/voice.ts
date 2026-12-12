// The dinosaurs' spoken lines. Each line is a short sound file at
// content/dinos/<dinosaur>/voice/<line>.ogg, made from text by the tool in tools/voices.
// The sounds of the letters are recordings at content/sounds/<letter>.ogg.

const files = import.meta.glob<string>('@content/dinos/*/voice/*.ogg', {
  eager: true,
  query: '?url',
  import: 'default'
})

/** "triceratops/hello" -> the address of that sound file. */
const clips = new Map<string, string>()
for (const [path, url] of Object.entries(files)) {
  const [dinosaur, , file] = path.split('/').slice(-3)
  clips.set(`${dinosaur}/${file!.replace(/\.ogg$/, '')}`, url)
}

const soundFiles = import.meta.glob<string>('@content/sounds/*.ogg', {
  eager: true,
  query: '?url',
  import: 'default'
})

/** "c" -> the address of the sound that letter makes. */
const sounds = new Map<string, string>()
for (const [path, url] of Object.entries(soundFiles)) {
  sounds.set(path.split('/').pop()!.replace(/\.ogg$/, ''), url)
}

/** How long a dinosaur with no recording for a line stays quiet in its place, in milliseconds. */
const SILENT_LINE_MS = 900

/** The missing recordings already reported, so each is reported once. */
const reported = new Set<string>()

/**
 * A line with no recording is only a short pause for the player, so a typo in a clip name or a level added
 * without running the voice tool would go unnoticed. While developing, the console says which one it is.
 * A finished game says nothing: the bundler drops this check.
 */
function warnMissing(what: string): void {
  if (!import.meta.env.DEV || reported.has(what)) return
  reported.add(what)
  console.warn(`Missing clip: ${what}`)
}

/** Whatever is being said right now, and how to tell whoever is waiting how it ended. */
let speaking: { audio: HTMLAudioElement | null; finish: (heard: boolean) => void } | null = null

/** Stops whatever is being said. Anyone waiting for that line to end is let go at once. */
export function hush(): void {
  const stopped = speaking
  speaking = null
  stopped?.audio?.pause()
  stopped?.finish(false)
}

/**
 * Plays one sound file in the one speaking slot, cutting off anything already playing.
 * With no file it stays quiet for a moment in its place. Gives true when it played to the end.
 */
function play(url: string | undefined): Promise<boolean> {
  hush()
  return new Promise((resolve) => {
    const audio = url ? new Audio(url) : null
    const mine = { audio, finish: resolve }
    speaking = mine
    const done = (): void => {
      if (speaking === mine) speaking = null
      resolve(true)
    }
    if (!audio) {
      // No recording: stay quiet for a moment in its place, so the screen still keeps its pace.
      const timer = window.setTimeout(done, SILENT_LINE_MS)
      mine.finish = (heard) => (window.clearTimeout(timer), resolve(heard))
      return
    }
    audio.addEventListener('ended', done)
    audio.addEventListener('error', done)
    audio.play().catch(done)
  })
}

/**
 * Says one of a dinosaur's lines, cutting off anything already being said.
 * The promise gives true when the line was heard to the end, and false when it was cut short
 * by `hush` or by another line. Whatever was going to be said next should then be left unsaid.
 */
export function say(dinosaur: string, line: string): Promise<boolean> {
  const url = clips.get(`${dinosaur}/${line}`)
  if (!url) warnMissing(`${dinosaur} has no recording for "${line}" (content/dinos/${dinosaur}/voice/${line}.ogg)`)
  return play(url)
}

/** Plays the sound a letter makes ("c" says "k"), in the same slot as the voices, with the same promise as `say`. */
export function sound(letter: string): Promise<boolean> {
  const url = sounds.get(letter)
  if (!url) warnMissing(`no recording of the sound of "${letter}" (content/sounds/${letter}.ogg)`)
  return play(url)
}
