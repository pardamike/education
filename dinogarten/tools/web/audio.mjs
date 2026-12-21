import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { globSync, readFileSync } from 'node:fs'
import { sep } from 'node:path'
import { promisify } from 'node:util'
import ffmpeg from 'ffmpeg-static'

const encode = promisify(execFile)
const hash = data => createHash('sha256').update(data).digest('hex')

// One download per browser. Each clip stays independently decodable, so only the
// current line needs to be uncompressed in memory. Identical recordings share bytes.
function pack(format, keys, clips) {
  let length = 0
  const offsets = clips.map(clip => {
    const range = [length, clip.length]
    length += clip.length
    return range
  })
  const index = Buffer.from(JSON.stringify(Object.fromEntries(keys.map(([key, id]) => [key, offsets[id]]))))
  const prefix = Buffer.alloc(4)
  prefix.writeUInt32LE(index.length)
  const data = Buffer.concat([prefix, index, ...clips])
  return { file: `voices-${format}-${hash(data).slice(0, 16)}.bin`, data }
}

export async function audioPacks() {
  const sources = globSync(['content/dinos/*/voice/*.ogg', 'content/sounds/*.ogg']).sort()
  if (!sources.length) throw new Error('No recordings found in content/')
  const unique = new Map()
  const keys = sources.map(path => {
    const key = path.split(sep).join('/').replace(/^content\/(dinos\/)?/, '').replace('/voice/', '/').slice(0, -4)
    const bytes = readFileSync(path)
    const digest = hash(bytes)
    if (!unique.has(digest)) unique.set(digest, { id: unique.size, path, bytes })
    return [key, unique.get(digest).id]
  })

  // Number the clips before encoding to keep the same order however the jobs finish.
  const mp3 = []
  const jobs = unique.values()
  async function worker() {
    for (const { path, id } of jobs) {
      const { stdout } = await encode(ffmpeg, [
        '-loglevel', 'error', '-i', path, '-codec:a', 'libmp3lame', '-ar', '24000',
        '-b:a', '56k', '-map_metadata', '-1', '-f', 'mp3', 'pipe:1'
      ], { encoding: 'buffer' })
      mp3[id] = stdout
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker))
  console.log(`Packed ${keys.length} sounds (${unique.size} distinct recordings)`)
  return {
    opus: pack('opus', keys, Array.from(unique.values(), sound => sound.bytes)),
    mp3: pack('mp3', keys, mp3)
  }
}
