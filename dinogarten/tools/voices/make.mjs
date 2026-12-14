// Makes the spoken clips for every dinosaur.
// Reads content/dinos/<id>/dino.json, writes content/dinos/<id>/voice/<clip>.ogg
// and voice/lines.json. Clips whose text, voice and speed did not change are skipped.

import { KokoroTTS } from "kokoro-js";
import { phonemize } from "phonemizer";
import ffmpegPath from "ffmpeg-static";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dinosDir = join(here, "..", "..", "content", "dinos");

const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
const DEFAULT_VOICE = { name: "af_heart", speed: 1 };
const NAME_CLIP_SPEED = 0.8; // the "how to say it" clip is slower than the voice's normal speed

// Bump this when the audio processing below changes, so every clip gets rebuilt.
const PIPELINE_VERSION = "3";

const pronunciations = JSON.parse(readFileSync(join(here, "pronunciations.json"), "utf8"));

// A standalone name can need a different rhythm from the same word in a sentence.
function pronunciation(id) {
  const entry = pronunciations[id];
  return typeof entry === "string" ? { ipa: entry } : entry ?? {};
}

// The numbers as words, so the voice reads them the same way every time. NUMBERS[5] is "five".
const NUMBERS = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty",
];

// Every whole number from `from` to `to`, both included.
function range(from, to) {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

function capital(word) {
  return word[0].toUpperCase() + word.slice(1);
}

// "a" or "an" in front of the name
function article(name) {
  return /^[aeiou]/i.test(name) ? "an" : "a";
}

// Every animal, so each one can send the player to all the others.
const everyone = readdirSync(dinosDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(dinosDir, d.name, "dino.json")))
  .map((d) => ({ id: d.name, name: JSON.parse(readFileSync(join(dinosDir, d.name, "dino.json"), "utf8")).name }))
  .sort((a, b) => a.id.localeCompare(b.id));

// The Microraptors are a flock, so they are visited in the plural (and have no hand-written sounds).
const PLURAL = { microraptor: "Microraptors" };

// The list of clips for one dinosaur: [clipName, text, speedMultiplier, ipa, wordInText, recording]
// With IPA and no wordInText, the sounds replace the speaking dinosaur's name.
async function buildLines(id, dino) {
  const name = dino.name;
  const { ipa, nameClip } = pronunciation(id);
  const lines = [
    ["hello", `Hello! I am ${article(name)} ${name}.`, 1, ipa],
    ["name", `${name}.`, nameClip?.speed ?? NAME_CLIP_SPEED, nameClip?.ipa ?? ipa],
    ["eats", `I eat ${dino.eats}.`, 1],
  ];
  // Lines every animal says, lesson or not.
  lines.push(["finished", "You already finished my lesson!", 1]);
  for (const other of everyone) {
    if (other.id === id) continue;
    // Directions use the same pronunciation as the greeting.
    const said = PLURAL[other.id] ?? other.name;
    lines.push([`visit-${other.id}`, `Go and visit the ${said}!`, 1, PLURAL[other.id] ? undefined : pronunciation(other.id).ipa, said]);
  }
  lines.push(["everyone", "You visited everyone! Look at the volcano!", 1]);
  for (const [level, word] of [[2, "two"], [3, "three"], [4, "four"], [5, "five"]]) lines.push([`level-${level}`, `Level ${word}!`, 1]);
  lines.push(["won", "You finished every level! You win!", 1]);
  const lesson = dino.lesson;
  if (!lesson) return lines;
  lines.push(
    ["back", "Hello again!", 1],
    ["again", "Try again!", 1],
    ["show", "Here it is!", 1],
    ["done", "Well done! You did it!", 1],
  );
  // Everything a level can ask for, so every question has its clips.
  const letters = [...new Set(lesson.levels.flatMap((level) => (level.letters ?? "").split("")))].sort();
  const numbers = [...new Set(lesson.levels.flatMap((level) => range(...(level.numbers ?? level.eggs ?? [1, 0]))))].sort((a, b) => a - b);
  const module = join(here, "lessons", `${lesson.type}.mjs`);
  if (!existsSync(module)) {
    console.error(`${id}: there is no lesson file for the type "${lesson.type}". Add tools/voices/lessons/${lesson.type}.mjs (see README.md).`);
    process.exit(1);
  }
  const { default: lessonLines } = await import(pathToFileURL(module).href);
  lines.push(...lessonLines({ lesson, dino, id, name, ipa, letters, numbers, NUMBERS, range, capital }));
  return lines;
}

function hashOf(text, ipa, voice, speed, recording) {
  const settings = [PIPELINE_VERSION, text, ipa, voice, speed];
  if (recording) settings.push(recording);
  return createHash("sha1").update(JSON.stringify(settings)).digest("hex").slice(0, 12);
}

// Turn text into phonemes the same way kokoro-js does: punctuation is kept,
// the words between it are phonemized by espeak (the same engine kokoro-js uses).
async function phonemes(text) {
  const parts = text.split(/(\s*[;:,.!?\u2014\u2026"()]+\s*)/);
  const out = [];
  for (const part of parts) {
    if (part === "") continue;
    const isPunctuation = /^\s*[;:,.!?\u2014\u2026"()]+\s*$/.test(part);
    out.push(isPunctuation ? part : (await phonemize(part, "en-us")).join(" "));
  }
  return out.join("");
}

// Say a line with hand-written phonemes for a word and espeak for the surrounding text.
async function speak(tts, text, word, ipa, voice, speed) {
  if (!ipa) return tts.generate(text, { voice, speed });
  const at = text.indexOf(word);
  const before = text.slice(0, at);
  const after = text.slice(at + word.length);
  // espeak drops space at either edge of a phrase.
  const beforeSpace = before.endsWith(" ") ? " " : "";
  const afterSpace = after.startsWith(" ") ? " " : "";
  const phonemeString = ((await phonemes(before)) + beforeSpace + ipa + afterSpace + (await phonemes(after))).trim();
  const { input_ids } = tts.tokenizer(phonemeString, { truncation: true });
  return tts.generate_from_ids(input_ids, { voice, speed });
}

function ffmpeg(args) {
  return execFileSync(ffmpegPath, ["-hide_banner", "-loglevel", "error", "-y", ...args], { encoding: "utf8" });
}

// Cut silence at both ends (the end is cut by reversing, cutting the start, reversing back).
const TRIM = "silenceremove=start_periods=1:start_threshold=-45dB:detection=peak";
const TRIM_BOTH = `${TRIM},areverse,${TRIM},areverse`;
const LOUD = "I=-18:TP=-1.5:LRA=11";

// First pass: measure loudness (ffmpeg prints the numbers to stderr).
// A single word ("One!") is too short for ffmpeg to measure, so it is measured played several times over.
function measure(wavPath, repeated = false) {
  const again = repeated ? ",aloop=loop=5:size=240000" : "";
  const r = spawnSync(
    ffmpegPath,
    ["-hide_banner", "-nostats", "-i", wavPath, "-af", `${TRIM_BOTH}${again},loudnorm=${LOUD}:print_format=json`, "-f", "null", "-"],
    { encoding: "utf8" },
  );
  const json = r.stderr.slice(r.stderr.lastIndexOf("{"), r.stderr.lastIndexOf("}") + 1);
  const measured = JSON.parse(json);
  if (!repeated && !Number.isFinite(Number(measured.input_i))) return measure(wavPath, true);
  return measured;
}

// Turn a raw wav into a mono Ogg Opus file at a steady loudness.
function encodeClip(wavPath, oggPath) {
  const m = measure(wavPath);
  const loud =
    `loudnorm=${LOUD}:measured_I=${m.input_i}:measured_TP=${m.input_tp}` +
    `:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
  // trim silence, even out loudness, then add 60 ms of lead and 150 ms of tail silence
  const filters = `${TRIM_BOTH},${loud},aresample=24000,aformat=channel_layouts=mono,adelay=60,apad=pad_dur=0.15`;
  ffmpeg(["-i", wavPath, "-af", filters, "-ac", "1", "-ar", "24000", "-c:a", "libopus", "-b:a", "32k", "-application", "voip", oggPath]);
}

// ---- main ----

// Optional: `pnpm make triceratops velociraptor` only handles those dinosaurs.
const only = process.argv.slice(2);
const ids = readdirSync(dinosDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && (only.length === 0 || only.includes(d.name)) && existsSync(join(dinosDir, d.name, "dino.json")))
  .map((d) => d.name)
  .sort();

// Work out what needs making first, so a no-change run does not even load the model.
const todo = [];
const linesToWrite = []; // written only after the clips exist
for (const id of ids) {
  const dino = JSON.parse(readFileSync(join(dinosDir, id, "dino.json"), "utf8"));
  const voice = { ...DEFAULT_VOICE, ...(dino.voice ?? {}) };
  const voiceDir = join(dinosDir, id, "voice");
  const linesPath = join(voiceDir, "lines.json");
  const old = existsSync(linesPath) ? JSON.parse(readFileSync(linesPath, "utf8")) : {};
  const next = {};
  for (const [clip, text, mult, ipa, wordInText, recording] of await buildLines(id, dino)) {
    const { voice: clipVoice = voice.name, ...source } = recording ?? {};
    const crop = source.trim ? source : undefined;
    const speed = Math.round(voice.speed * mult * 1000) / 1000;
    const hash = hashOf(text, ipa, clipVoice, speed, crop);
    next[clip] = { text, ...(ipa ? { ipa } : {}), ...(crop ? { recording: crop } : {}), voice: clipVoice, speed, hash };
    const upToDate = old[clip]?.hash === hash && existsSync(join(voiceDir, `${clip}.ogg`));
    if (!upToDate) todo.push({ id, word: wordInText ?? dino.name, ipa, clip, text, recording: crop, voice: clipVoice, speed, voiceDir });
  }
  // Remove clips that are no longer wanted (e.g. a lesson was taken away).
  for (const clip of Object.keys(old)) {
    if (!next[clip]) rmSync(join(voiceDir, `${clip}.ogg`), { force: true });
  }
  mkdirSync(voiceDir, { recursive: true });
  linesToWrite.push([linesPath, next]);
}

function writeLines() {
  for (const [path, lines] of linesToWrite) writeFileSync(path, JSON.stringify(lines, null, 2) + "\n");
}

if (todo.length === 0) {
  writeLines();
  console.log("All clips are up to date.");
  process.exit(0);
}

console.log(`Making ${todo.length} clip(s). Loading the model (first run downloads it)...`);
const tts = await KokoroTTS.from_pretrained(MODEL, { dtype: "q8", device: "cpu" });
const tmp = mkdtempSync(join(tmpdir(), "dino-voice-"));

for (const { id, word, ipa, clip, text, recording, voice, speed, voiceDir } of todo) {
  const audio = await speak(tts, recording?.prompt ?? text, word, ipa, voice, speed);
  const wav = join(tmp, "clip.wav");
  await audio.save(wav);
  let source = wav;
  if (recording) {
    const [start, end] = recording.trim;
    source = join(tmp, "trimmed.wav");
    ffmpeg(["-i", wav, "-af", `atrim=start=${start}:end=${end},asetpts=PTS-STARTPTS`, source]);
  }
  encodeClip(source, join(voiceDir, `${clip}.ogg`));
  console.log(`  ${id}/${clip}  (${voice} x${speed})  "${text}"`);
}

rmSync(tmp, { recursive: true, force: true });
writeLines();
console.log("Done.");
