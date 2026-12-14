# Dinosaur voices

Turns each dinosaur's lines into spoken clips with Kokoro, a free text-to-speech
model that runs on this computer. No account, no internet needed after the first run.

## Run it

    cd dinogarten/tools/voices
    pnpm install
    pnpm make

Clips are written to `content/dinos/<id>/voice/<clip>.ogg` (mono Ogg Opus, about
32 kbps, all at a similar loudness) together with `voice/lines.json`, which records
each clip's text, voice, speed and a hash. A second run skips every clip whose text,
voice and speed did not change, so it finishes in a fraction of a second.

`pnpm make triceratops velociraptor` only handles the dinosaurs you name.

## Listen to the game

Run `pnpm listen ~/Downloads/Dinogarten-voices.html` to build a self-contained listening page with
the current dinosaur lines and human letter sounds. Use a fresh output filename each time.
Open it in Chrome or Firefox, choose the speaker and line type, then use the arrow keys to step
through the clips. Press F to flag a line. **Save notes** downloads a text file with the filenames
and any comments. Save before closing the tab. Nothing is sent anywhere.

## The clips

| clip | says |
| --- | --- |
| `hello` | Hello! I am a {name}. ("an" before a vowel) |
| `name` | {name}. (slower, the "how to say it" clip) |
| `eats` | I eat {eats}. |
| `back`, `again`, `show`, `done` | only for dinosaurs with a lesson: "Hello again!" (said on later meetings), "Try again!", "Here it is!" (pointing out the answer), and "Well done! You did it!" |
| `ask-T`, `yes-T`, ... | `find-letter`: one pair for each letter any level can ask. "Can you find the letter T?" and "Yes! That is the letter T." The letter the dinosaur's name starts with adds " T is for Triceratops!" |
| `ask-7`, `yes-7`, ... | `find-number`: one pair for each number any level can ask, said as words ("Can you find the number seven?"), zero included |
| `ask-T`, `yes-T`, `ask-7`, `yes-7`, ... | `find-key`: one pair for each letter or number any level can ask. "Can you press the letter T?" and "Yes! That is the letter T.", or "Can you press the number seven?" and "Yes! That is the number seven." |
| `is-G`, `is-7`, ... | `find-key`: one for every letter and number, whatever the levels, for a key pressed by mistake: "That is the letter G." |
| `1`, `2`, `3`, ... | `count-eggs`: each number said while counting, up to the biggest nest |
| `had-5`, `ate-3`, `more-2`, `now`, `yes-2`, `1`, ... | `how-many`: the story and its answer. "I had five fish.", "I ate three.", "Then I caught two more." and "How many do I have now?", then "Yes! Now I have two fish." Only the numbers the levels can make are made. `1` to `10` ("One!") are said as the fish are counted |
| `ask-D`, `yes-D`, ... | `what-next`: one pair for each letter any level can ask, never A. "A, B, C. What comes next?" and "Yes! A, B, C, D." (the letters just before it, up to three) |
| `ask`, `find-5`, `yes-5`, ... | `count-eggs`: "Can you count my eggs? Tap them, one by one.", then for each count any level can use, "Five eggs! Can you find the number five?" and "Yes! That is the number five. I have five eggs!" |
| `ask-cat`, `yes-cat`, `ask-12`, `yes-12`, ... | `type-it`: a pair for each word and each number any level can ask. "Let's write cat. C, A, T." and "Yes! C, A, T. That spells cat!", or "Let's write twelve. One, two." and "Yes! One, two. That makes twelve!" |
| `ask-sun`, `yes-sun`, ... | `first-sound`: a pair for each word any level can ask. "Sun. What letter does sun start with?" and "Yes! Sun starts with the letter S." |
| `listen`, `word-cat`, ... | `first-sound`, for a level with `blend` words: "Listen to the sounds. What word do they make?", then for each such word "Yes! The word is cat." |
| `ask`, `yes-S`, ... | `letter-sound`: "What letter makes this sound?", then a "yes" for each letter any level can ask: "Yes! The letter S makes that sound." The sound itself is a recording from `content/sounds/` |
| `follow`, `thanks`, `seek-B`, `found-B`, ... | `abc-hunt`: "Let's go on an ABC hunt! Follow us!" and "Thank you! We found them all!", then for each letter any level hides "The letter B is hiding near here! Can you find it?" and "You found the letter B!" |
| `A`, `B`, ..., `0`, `1`, ..., `9` | `type-it`: the name of each letter used by any word ("Letter A.") and of each digit ("Number seven."), said as the key is typed |
| `ask-bigger`, `yes-bigger`, ... | `bigger`: a pair for each wording any level asks (`bigger`, `smaller`, `biggest`, `smallest`, `more`, `fewer`): "Which one is bigger?" and "Yes! That one is bigger!" |
| `pop`, `ask-red-circle`, `ask-red`, `ask-circle`, ... | `bubbles`: "Pop! You got it!", then one ask for each question any level can make. "Can you pop the red circle?" when a level mixes colours and shapes, "Can you pop the red bubble?" for colours alone, "Can you pop the circle?" for shapes alone |
| `ask`, `yes` | `pattern`: "Look at my pattern. What comes next?" and "Yes! That is what comes next!", the same for every question |
| `ask`, `yes-sh`, `ask-picture`, `say-ship`, `yes-ship`, ... | `pair-sound`: "What letters make this sound?" and "Yes! S and H make that sound." for each pair any level asks. For a level of pictures: "Which one starts with this sound?", "The ship." as each picture lights up, and "Yes! Ship starts with that sound." for each right word. The sound itself is a recording from `content/sounds/` |
| `word-cat`, `ask-cat`, `yes-cat-hat`, ... | `rhyme`: each word said by name ("Cat."), "What rhymes with cat?" for each word in a family, and "Yes! Cat, hat. They rhyme!" for each ordered pair within a family |
| `ask`, `yes`, `A`, `B`, ..., `Z` | `type-name`: "Can you write your name?", "Yes! You wrote your name!", and each letter said as it is typed ("Letter A."). The player's name is never spoken |
| `finished` | every animal: "You already finished my lesson!" |
| `visit-<id>` | every animal, one for each other animal: "Go and visit the Triceratops!" (the Microraptors are a flock: "Go and visit the Microraptors!"). The pronunciation matches the greeting. |
| `everyone` | every animal: "You visited everyone! Look at the volcano!" |
| `level-2` to `level-5` | every animal: "Level two!" and so on |
| `won` | every animal: "You finished every level! You win!" |

`{name}` and `{eats}` come from `dino.json`. The lines every animal gets live in `buildLines` in `make.mjs`;
the lines of each kind of lesson live in `lessons/<type>.mjs` (next section).

## Add a new kind of lesson

Make one file, `tools/voices/lessons/<type>.mjs`, where `<type>` is the lesson's `type` in `dino.json`. Do not
edit `make.mjs`: it loads the file whose name matches the lesson's `type`, and stops with a message naming the
missing file if there is none. The file has one default export:

    export default function lines({ lesson, dino, id, name, ipa, letters, numbers, NUMBERS, range, capital }) {
      const lines = [];
      lines.push(["ask", "What letter makes this sound?", 1]);
      return lines;
    }

It returns an array of clips, each `[clip, text, speed, ipa?, wordInText?, recording?]`:

- `clip` is the file name without `.ogg`. It must not clash with the clips every animal gets, nor with the others in the file.
- `text` is exactly what is said.
- `speed` is a multiplier on the animal's own speed in `dino.json` (use `1`).
- `ipa` supplies hand-written sounds for the first occurrence of `wordInText`.
  When `wordInText` is omitted, it defaults to the speaking dinosaur's name. Use the
  entry from `pronunciations.json` for a name, or `"ˈeɪ"` with `"A"` to say the letter A.
- `recording` can supply an approved US `voice` for one clip. Pterodactyl uses `af_bella` for isolated picture names and keeps `af_alloy` for the rest of the dialogue.
  Use `{ prompt, trim: [start, end] }` when a word sounds clearer within a phrase.
  The time range selects the word from the raw reading of `prompt`, in seconds. Audition the result
  after changing the voice or speed, as either change can move the word within the phrase.

What the function is given:

- `lesson`: the `lesson` object from `dino.json` (`lesson.type`, `lesson.levels`). Read every level, so every
  question any level can ask has its clip. `dino`, `id` and `name` are the whole `dino.json`, the folder name and the animal's name.
- `ipa`: this animal's hand-written sounds for its name, or `undefined`.
- `letters`: every letter any level's `letters` holds, sorted and without repeats. `numbers`: every number any level's
  `numbers` (or `eggs`) range covers, sorted.
- `NUMBERS`: the numbers as words (`NUMBERS[5]` is `"five"`, up to twenty). `range(from, to)`: every whole number from `from` to `to`.
  `capital(word)`: first letter in capitals.

The file only builds the list. Making, skipping unchanged clips and writing `lines.json` stay in `make.mjs`.
Then run `pnpm make <id>` for that animal.

## The letter sounds

`pnpm sounds` is separate from `pnpm make`: the letter sounds are human recordings, not computer speech.
It downloads 29 recordings (a to z, with Q taken from `qu.mp3`, plus `sh`, `ch` and `wh`) from the Feed the Monster game, pinned to
one commit (see [CREDITS.md](../../CREDITS.md)), and writes `content/sounds/<letter>.ogg` as mono Ogg Opus
at the same settings as the spoken clips. Nothing is trimmed. One gain is applied to all of them (worked out from the 26 letters alone, so the pairs never change a letter's file), so the
speaker's own balance between sounds is kept (a "t" stays quieter than an "a"): it makes the five vowels,
on average, as loud as the spoken lines, and is lowered if any clip would peak above -1 dBFS. The one exception: a few sounds (f, s, z, h) were recorded far
quieter than the rest, so a clip whose loudest moment is still below -24 dB is raised to that. It prints the
gain and each clip's peak before and after. The files are in the repo, so this only needs running to redo them.

## Change a voice

Each `dino.json` can have `"voice": { "name": "af_heart", "speed": 1 }`. Run `pnpm make`
and only that dinosaur's clips are redone. American English voices in use or approved:
`af_heart af_alloy af_bella af_kore af_nova af_river af_sarah af_sky`,
`am_echo am_fenrir am_liam am_michael am_puck am_santa`.
Not to be used: `am_adam af_nicole af_jessica af_aoede am_eric am_onyx` (the owner rejected them), and the
British voices (`bf_*`, `bm_*`), because the game is American English only.
(`a` = American, `f`/`m` = female/male.)

## Change a line

Edit `lessons/<type>.mjs` (or `buildLines` in `make.mjs` for a line every animal gets), then run `pnpm make`.

## Fix how a name is said

Kokoro only takes plain text and works out the sounds itself, which can go wrong for
dinosaur names. To override one, add the sounds (IPA, the same symbols Kokoro uses)
for that dinosaur to `pronunciations.json`, for example
`"mosasaurus": "mˌoʊzəsˈɔːɹəs"`. `ˈ` marks the main stressed syllable and `ˌ` a lighter
one.
Dinosaurs not listed use Kokoro's own guess.

The standalone `name` clip normally plays at 80% of the speaking speed. If that
draws out a syllable, use an object like the Ankylosaurus entry. Its `ipa` applies
to the greeting and directions. The optional `nameClip.ipa` and `nameClip.speed`
override only the standalone name. Speed is a multiplier on the animal's voice speed.

## Check the clips

`pnpm check` listens to every `name` and `hello` clip with a small local Whisper model
and prints what it heard next to the real name. `pnpm check triceratops` only does that
dinosaur. It then listens to all that dinosaur's lesson clips and prints any whose words
do not loosely match the text. This is a rough aid: Whisper spells unusual words in odd
ways, writes numbers as digits and is poor at single letters, so judge the result with a
pinch of salt.

## Downloads

On the first run the Kokoro model (`Kokoro-82M-v1.0-ONNX`, 8-bit, about 92 MB) is
downloaded. `pnpm check` also downloads Whisper (`whisper-base.en`, about 290 MB).
Both are stored inside `node_modules`, which git ignores, so nothing large lands in the repo.
The Opus encoder comes from the `ffmpeg-static` package, so nothing needs installing on the system.
