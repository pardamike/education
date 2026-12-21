# Dinogarten

Dinogarten is a free, open-source 3D dinosaur learning game in US English for kids around age five. A little T. rex can walk through a fern meadow, visit the beach, and swim down to the sea floor. Triceratops helps players find letters, Parasaurolophus counts eggs with them, and Ankylosaurus shows them patterns. Visit all sixteen prehistoric animals to make the volcano erupt and unlock the next level. Finish level five for a party. [Play in your browser](https://dinogarten.com/app/) · [Meet the animals and see all lessons](DINOSAURS.md)

## Play online or offline

Open the game online. To use a Home Screen icon, install or add the game to your Home Screen **before creating a player**. Open it from the icon while online. A browser tab and an installed app can use separate storage. If you prefer to play in a tab, bookmark the game.

On the player screen, wait for **Ready offline** before disconnecting. To play again, open the same bookmark or Home Screen icon. If the browser clears the saved game files, reconnect and wait for **Ready offline** again.

A grown-up adds a player by choosing a nickname and an egg color. The child can then pick their egg to continue. Tap or click the ground to move, or use the arrow keys. Select an animal in the world or from the animal pictures to walk to it. The pulsing picture suggests who to meet next. Tap the on-screen keys or use a physical keyboard for typing lessons.

When you meet an animal for the first time, it says its name out loud and tells you what it eats. Each lesson saves after a correct answer. Tap the ground or hold an arrow key to leave, then return to pick up where you left off.

## Privacy and saved progress

The game has no accounts, ads, purchases, or telemetry. The browser makes ordinary HTTP requests to the web host for static files such as the game, models, and recordings. Player nicknames, egg colors, and progress stay in local storage on the device.

Use the same browser profile or installed app each time. Other devices and browser profiles have their own players. Clearing site data or closing a private browsing session can erase progress and the saved offline copy.

## Build and test

Use Node.js 24 or newer and the pnpm version in `package.json`. Run the following commands from the `dinogarten/` folder.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm preview
```

The build combines the website from `../docs/` and the playable game into `out/site/`. The game is in `out/site/app/`. Open the local address printed by Wrangler to preview the homepage, or visit `/app/` there to play. The [deployment guide](../DEPLOYMENT.md) covers publishing to Cloudflare Pages.

With Google Chrome installed, run these checks against a fresh build.

```sh
pnpm typecheck
pnpm --dir tools/drive install --frozen-lockfile
pnpm test:web
pnpm --dir tools/drive run check:rounds
```

The browser smoke test uses a temporary Chrome profile. The round checks exercise the lesson generators. For the legacy Electron play-through harness, run `pnpm build:driver` followed by `pnpm --dir tools/drive smoke`. The [driver guide](tools/drive/README.md) covers individual checks and scripting.

## Add a dinosaur

Every folder in `content/dinos/` is a dinosaur. Add a folder and it appears in the world; no code changes.

```
content/dinos/triceratops/
  dino.json     its name, how to say it, what it eats, where it stands, how it looks
  model.glb     the 3D model
```

The `look` section of `dino.json` is where a model is made friendly:

- `height`: how tall it stands. The little T. rex is 1.7.
- `colors`: a color for each of the model's color slots, or `"hidden"` to leave a part out (the T. rex's teeth, for example).
- `eyes`: where the cartoon eyes sit, measured from the base of the head as fractions of the dinosaur's height. Every head is a different shape, so expect to nudge these while looking at the game. Add `lid`, `frown`, `brow` and a smaller `pupil` for a grumpy or angry face.
- `boneScales`: resize parts of the skeleton. A bigger `Head` and a shorter `Tail1` make a youngster. Three numbers instead of one stretch a bone along its own axes, which is how a head becomes a long snout.
- `pose`: turns a bone on top of every animation, to change how the animal stands. The Brachiosaurus is the Apatosaurus with its body tipped back and its neck raised.
- `stretch`: makes the whole animal wider or longer for its height. The Ankylosaurus is a Stegosaurus stretched wide and low.
- `lengthen`: makes every separate piece in a color slot longer, such as a row of teeth, or shorter with a number below 1.
- `slim`: pulls the body's surface in around the bones you list, for a leaner animal.
- `parts`: extra body parts built in code and pinned to the skeleton. A `sail` runs along the back, `studs` are rows of bumps or spikes that wrap round the body, and a `cone` or a `ball` makes a horn, a crest or a tail club.

An animal built in code has no `model.glb`; its `dino.json` names it with `madeInCode`, and `swims` gives the stretch of water it patrols. The Mosasaurus and the Plesiosaurus are made this way.

A flier has `flies` in its `dino.json`: the patch of sky it circles. The fliers all use the pterosaur model, whose colors are `Body`, `Wings`, `Crest` and `Beak`, and whose wingspan comes out at about four and a half times its `height`.

`flock` makes a whole group of one animal, scattered around its position, each a little different in size.

Outside `look`, two settings help with giants: `"turnsToPlayer": false` makes an animal stand still instead of swinging round to watch the player, and `personalSpace` sets how close the player can get.

A new animal does not need a new model. The Spinosaurus is the T. rex model with different colors, a stretched head, bigger arms and a sail. Seven of the animals are made this way; see [DINOSAURS.md](DINOSAURS.md).

The player's own settings are in `content/player/player.json`.

## Players and levels

The browser stores the player list and lesson progress together. A player entry looks like this.

```json
{ "players": [ { "id": "abc", "name": "Pip", "colour": "green", "level": 1, "turns": { "triceratops": 2 }, "won": false } ] }
```

Each playthrough saves a `roundSeed`. Older saves use the player ID until the next playthrough. The seed, animal and level determine the three questions, so leaving and returning preserves the remaining challenges. Play Again starts a fresh shuffle. Lesson generators use the shared helpers in `lessons/random.ts` and always build the full round before skipping completed turns.

The game has 5 levels. At each level the player visits all sixteen animals and finishes each one's lesson. `turns` says how many turns of each animal's lesson are done at the current level, and it is saved at every right answer, so leaving in the middle (or quitting) and coming back carries on at the next turn. When the last animal is finished, the level goes up and `turns` is emptied. Finishing level 5 sets `won`, and a win screen stays up until the player starts over or changes player. Meeting an animal that is finished makes it say so and name the nearest one that is not (that one pulses on the scoreboard on the right, which shows a picture of every animal, with a tick on each one that is finished). Finishing a level sets off a volcano whose smoke spells out the next level, and finishing level 5 sets off a party across the whole world. Older saves, which had `stars`, load at level 1.

## Lessons

A dinosaur gives a lesson when its `dino.json` has a `lesson`: a `type` and exactly five `levels` (the game logs an error for any other number). Game level N plays `levels[N - 1]`. A card lesson is `TURNS = 3` turns (questions); the ABC hunt has one turn for each of its letters. Every lesson keeps the no-fail rule: a wrong answer is never punished, it fades or wobbles and the dinosaur says `again`, and after two wrong answers the right one glows and the dinosaur says `show`. The player cannot read yet, so a game must work by listening and looking alone.

```json
"lesson": { "type": "find-letter", "levels": [ { "letters": "SATP" }, { "letters": "SATPINMD" }, { "letters": "ABCDEFGHIJKLMNOPQRSTUVWXYZ" }, { "letters": "SATPINMD", "small": true }, { "letters": "ABCDEFGHIJKLMNOPQRSTUVWXYZ", "small": true } ] }
```

### Where the code is

Each kind of lesson is one folder in `src/renderer/src/lessons/`, found automatically by `lessons/index.ts`:

```
lessons/
  find-letter/index.tsx     one folder per kind: index.tsx is the kind (and may bring style.css and more files)
  first-sound/SoundItOut.tsx   an example of a kind with more than index.tsx
  ...
  index.ts                  the registry: finds every <type>/index.tsx
  Round.tsx                 plays a run of turns for any kind (dots, "yes!", saving, "done")
  types.ts                  LessonKind, QuestionProps, LEVELS, TURNS (names no particular lesson)
  Tiles.tsx PickTile.tsx    shared building blocks: big tiles to pick from, and a whole "pick the tile" question
  Keyboard.tsx              a picture of the keyboard that also reads the real one
  feedback.ts useTries.ts SpeakerButton.tsx StarBurst.tsx    the lesson kit (below)
  questions.ts random.ts pictures.ts sameSound.ts    shared question shape and helpers
```

The lesson kit is four small, separate pieces, and a lesson takes only the ones it needs; there is no base component, so each lesson still reads top to bottom in its own file. `feedback.ts` has `useHere()` (a ref that says whether the player is still here, and hushes the dinosaur when he leaves), `useAsk(dinosaur, line, after?)` (says the ask line when the question appears, then runs `after` if it was heard to the end) and `answerWrong({ dinosaur, last, here, reask })` (the no-fail rule: `show` when `last`, otherwise `again` and then `reask`). `useTries(pointOutAfter)` remembers the wrong picks and whether the right one was found, and gives each tile its `tried`, `found` or `pointed-out` class. `SpeakerButton` is the 🔊 button and `StarBurst` the stars that fly off what was found. A kind that has the player press keys sets `keyboard: true` in `defineLesson`. `random.ts` also has `pickVaried` (a different first letter or sound each turn) and `pickNear` (wrong numbers close to the right one). `Tiles`, `PickTile` and `Keyboard` are built on the kit, so read `PickTile.tsx` first.

`index.tsx` has one default export, made with `defineLesson` from `types.ts`:

```ts
interface LessonKind<Level, Question extends { yes: string }> {
  /** The `type` written in dino.json, and the folder's name. */
  type: string
  /** Makes `count` different questions for one level (one entry of `levels`). */
  questions(level: Level, count: number, context: { playerName: string, roundSeed: string }): Question[]
  /** Plays one question. A new `key` is given for each, so it starts afresh. */
  Question: ComponentType<{ dinosaur: string; question: Question; locked: boolean; onRight: () => void }>
}
```

`Level` is the shape of one entry of `levels`, and each kind declares its own. `Question` is whatever the kind needs to describe one question, and always has `yes`, the name of the clip that says "yes!". `Question` (the component) says its own ask line when it appears, tells the round about a right answer with `onRight()` once, and ignores input while `locked`. `Round` does the "yes!", the three dots, saving each turn and the "done" line. Nothing in `Round.tsx` or `types.ts` names a particular lesson.

### The kinds so far

| `type` | Level options | What the player does |
| --- | --- | --- |
| `find-letter` | `letters`, `small?` | finds a letter among two others (small letters beside a big capital with `small`) |
| `find-number` | `numbers: [from, to]` with at least four numbers | finds a spoken number, counts spots and finds a number among closer choices |
| `count-eggs` | `eggs: [from, to]` within 1–14 | counts together, picks a matching nest, then counts independently with optional taps |
| `find-key` | `keys` | presses a letter or digit on the on-screen or physical keyboard |
| `type-it` | `words` or `numbers: [from, to]` | types a short word (with its picture) or a number |
| `how-many` | `takeAway` and `add` limits | mixes catching and eating fish, with three different answers |
| `what-next` | `letters` | finds the next letter of the alphabet |
| `first-sound` | `words` or `blend` | finds the first letter of a pictured word, or hears sounds and picks the picture of the word |
| `letter-sound` | `letters` | hears a letter's sound and finds the letter |
| `abc-hunt` | `letters` | not a card: a hunt in the world (`world/Hunt.ts`); the flock leads, and each hidden letter is found by clicking it |
| `bigger` | `compare: "size"` with `sizes` or `"count"` with `max` and `gap`, plus `asks` | compares picture sizes or counts in both directions |
| `pattern` | `by: "colour"`, `"shape"` or `"both"`, `patterns` (such as `"AB"`, `"AAB"`, `"ABC"`), `tiles` | sees a row of armor plates in a pattern with the last place empty, and taps the plate that comes next |
| `bubbles` | `colours`, `shapes`, `bubbles` | pops the floating bubble that matches the spoken color, shape, or combination of both |
| `pair-sound` | `words`, `others` and optional `pairs` | matches a sound to its letter pair and to two pictured words |
| `rhyme` | `families`, `extra?`, `choices: 2 \| 3`, `sameStart?` | sees and hears a word, hears each choice, and taps the picture that rhymes |
| `type-name` | `glowAfter`, `show: "full" \| "faint" \| "hidden"` | finds an initial, fills a missing letter or counts a single letter, then types the name |

The pictures on cards are `content/pictures/<word>.svg` (see [CREDITS.md](CREDITS.md)). The letter sounds are recordings in `content/sounds/`.

### How to add a game

1. Make the folder `src/renderer/src/lessons/<type>/` with an `index.tsx` that default-exports `defineLesson<Level, Question>({ type, questions, Question })`. Reuse `PickTile` (as `Question`, with `PickQuestion` from `lessons/questions.ts`), `Tiles` or `Keyboard` where they fit. A game that draws its own things builds its question from the kit pieces above (`useAsk`, `useTries`, `answerWrong`, `SpeakerButton`, `StarBurst`) and keeps its own layout. Put its styles in `<type>/style.css` and import it from `index.tsx`. Check the layout on both touch screens and desktop displays.
2. Give the animal a `lesson` in its `dino.json`: the same `type` and five `levels`, in the shape `Level` describes.
3. Make its spoken lines (see [Voices](#voices)): `tools/voices/lessons/<type>.mjs` lists the lines the kind needs, given the lesson's levels. Every question's `yes` and the lines its `Question` says must be clips of the animal.

4. Mark the right answer in the page, so the play-through test (`pnpm smoke` in `tools/drive`) can play the game: `data-right` on the element to click or pop (`Tiles` already does it), and `data-type="CAT"` on the question's `.choices` for anything typed on the keyboard (a word, a number, a key, a name). A game that needs several actions first, like touching each egg (`data-egg`) before the tiles come out, says so in a comment, and gets a line in the `HOW` table at the top of `tools/drive/smoke.mjs`.

No shared game file needs an edit. The animal then shows up on the scoreboard by itself.

## Voices

Every line a dinosaur says is a small sound file in its own folder, `content/dinos/<id>/voice/`. The files are made from text by Kokoro, a free speech model that runs on your own computer, and they are committed, so the game itself needs nothing extra to play them.

After changing a dinosaur's name, lesson or voice, make its lines again:

```sh
cd tools/voices
pnpm install    # once. It is big: about 450 MB of tools, plus a 92 MB model on the first run
pnpm make
```

Each dinosaur's `dino.json` picks its voice and how fast it talks, under `voice`. The lines each kind of lesson needs are listed in `tools/voices/lessons/<type>.mjs`, and `pnpm check` listens to the clips to catch misheard ones. How to change a line, add a kind, or fix how a name is said, is in [tools/voices/README.md](tools/voices/README.md).

## How it is built

- Three.js draws the 3D world in `src/renderer/src/world/`. React renders the player picker, dinosaur cards, and lessons in `src/renderer/src/`.
- The browser entry point and local storage adapter live in `src/renderer/web/`. The manifest, cached game files, and service worker support Home Screen installation and offline play.
- The legacy Electron test harness uses `src/main/` and `src/preload/` to give the driver an isolated save file.

## Credits

See [CREDITS.md](CREDITS.md).
