// Makes the letter sounds for "sounding out": content/sounds/<letter>.ogg, one for each letter a to z.
// They are human recordings, not computer speech, from the open-source game Feed the Monster
// (see CREDITS.md). Run it once; it downloads them again each time it is run.

import ffmpegPath from "ffmpeg-static";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "..", "..", "content", "sounds");

// The recordings are fetched from this exact commit of the repository (its head when this was written),
// so they cannot change under us.
const COMMIT = "0402066372c3968c1775cb66a91465890d98693e";
const BASE = `https://raw.githubusercontent.com/curiouslearning/FeedTheMonsterJS/${COMMIT}/lang/english/audios`;

// Phonics teaches Q as "qu", so its recording is the "qu" one.
const FILES = Object.fromEntries([..."abcdefghijklmnopqrstuvwxyz"].map((letter) => [letter, letter === "q" ? "qu" : letter]));

// Pairs of letters that make one sound, from the same folder. They get the same treatment, but the shared
// gain below is worked out from the 26 letters alone, so adding these never changes a letter's file.
const PAIRS = ["sh", "ch", "wh"];
for (const pair of PAIRS) FILES[pair] = pair;

// The loudness of the game's spoken lines (see LOUD in make.mjs) and the highest a peak may go.
const TARGET_LUFS = -18;
const MAX_PEAK_DB = -1;
const VOWELS = [..."aeiou"];

// A few sounds (f, s, z, h) were recorded far quieter than the rest: beside a vowel, "fff" could not be heard at all.
// A clip whose loudest moment is below this, in dB, is raised to it. Still well under a vowel, so the balance stays natural.
const QUIET_FLOOR_DB = -24;

function run(args) {
  return spawnSync(ffmpegPath, ["-hide_banner", "-nostats", ...args], { encoding: "utf8" }).stderr;
}

// Integrated loudness in LUFS. The clips are shorter than ffmpeg can measure, so each is measured played several times over.
function loudness(path) {
  const err = run(["-i", path, "-af", "aloop=loop=9:size=2000000,loudnorm=I=-18:print_format=json", "-f", "null", "-"]);
  return Number(JSON.parse(err.slice(err.lastIndexOf("{"), err.lastIndexOf("}") + 1)).input_i);
}

function peak(path) {
  return Number(/max_volume: (-?[\d.]+) dB/.exec(run(["-i", path, "-af", "volumedetect", "-f", "null", "-"]))[1]);
}

// The loudest 30 milliseconds of a clip, in dB. A peak alone says little about a hiss like "sss".
function loudestMoment(path) {
  const err = run(["-i", path, "-af", "astats=length=0.03", "-f", "null", "-"]);
  return Number(/RMS peak dB: (-?[\d.]+)/.exec(err.slice(err.lastIndexOf("Overall")))[1]);
}

const tmp = mkdtempSync(join(tmpdir(), "dino-sounds-"));
mkdirSync(outDir, { recursive: true });
try {
  const sources = {};
  for (const [letter, name] of Object.entries(FILES)) {
    const response = await fetch(`${BASE}/${name}.mp3`, { headers: { "user-agent": "curl/8" } });
    if (!response.ok) throw new Error(`${name}.mp3: ${response.status}`);
    sources[letter] = join(tmp, `${letter}.mp3`);
    writeFileSync(sources[letter], Buffer.from(await response.arrayBuffer()));
  }

  // One gain for every clip keeps the speaker's own balance (a "t" stays quieter than an "a").
  // The vowels, on average, end up as loud as the spoken lines, unless a clip would then peak too high.
  // Only the few clips below the quiet floor get more.
  const average = VOWELS.reduce((sum, v) => sum + loudness(sources[v]), 0) / VOWELS.length;
  const peaksBefore = Object.fromEntries(Object.entries(sources).map(([letter, path]) => [letter, peak(path)]));
  const letterPeaks = Object.entries(peaksBefore).filter(([key]) => !PAIRS.includes(key)).map(([, db]) => db);
  const wanted = TARGET_LUFS - average;
  const gain = Math.min(wanted, MAX_PEAK_DB - Math.max(...letterPeaks));
  console.log(`vowels average ${average.toFixed(1)} LUFS; wanted gain ${wanted.toFixed(2)} dB; applied ${gain.toFixed(2)} dB`);

  for (const [letter, path] of Object.entries(sources)) {
    const ogg = join(outDir, `${letter}.ogg`);
    const lift = Math.max(0, QUIET_FLOOR_DB - (loudestMoment(path) + gain));
    const own = Math.min(gain + lift, MAX_PEAK_DB - peaksBefore[letter]);
    execFileSync(ffmpegPath, ["-hide_banner", "-loglevel", "error", "-y", "-i", path, "-af", `volume=${own}dB,aresample=24000,aformat=channel_layouts=mono`,
      "-ac", "1", "-ar", "24000", "-c:a", "libopus", "-b:a", "32k", "-application", "voip", ogg]);
    console.log(`  ${letter}  peak ${peaksBefore[letter].toFixed(1)} -> ${peak(ogg).toFixed(1)} dB${lift ? `  (raised ${lift.toFixed(1)} dB)` : ""}`);
  }
  const vowelsAfter = VOWELS.reduce((sum, v) => sum + loudness(join(outDir, `${v}.ogg`)), 0) / VOWELS.length;
  console.log(`vowels now average ${vowelsAfter.toFixed(1)} LUFS`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
