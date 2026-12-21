# Develop Dinogarten

Use Node.js 24 or newer and the pnpm version pinned in [package.json](../package.json). Run these commands from `dinogarten/`.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

`pnpm dev` builds the site and serves it at http://127.0.0.1:8794/. Open `/app/` to play. Run `pnpm build` to assemble `out/site/` without starting the server. After changing app code or content, restart `pnpm dev`, then close and reopen the game to activate the new service worker.

## Tests

With Google Chrome installed, run `pnpm test` for the same checks used in CI. It checks types and lesson rounds, builds the release, tests the public pages, and plays through a lesson in Chrome. Run `pnpm test:rounds` on its own when editing lesson generators. After a fresh build, `pnpm test:site` and `pnpm test:web` run the browser checks individually.

- The round checks exercise every card lesson at all five levels with 500 seeds. They check question order, answer variety, recorded prompts, both resume points, and the hunt’s A–Z coverage.
- The public-page check covers links, metadata, phone layouts, and install controls.
- The game check uses a temporary Chrome profile and silenced audio. It checks installability, touch input, fullscreen, and audio decoding, then shuts down the server and opens the saved profile in a fresh browser process to resume the lesson offline.

## Project layout

| Path from `dinogarten/` | Contents |
| --- | --- |
| `../docs/` | Static homepage, learning guide, privacy page, and shared site assets |
| `src/` | React game screens and lessons, with the Three.js world in `src/world/` |
| `web/` | Browser entry point, install manifest, and offline status |
| `content/` | Animal definitions, models, voice recordings, and lesson pictures |
| `tools/web/` | Game build, audio packaging, and service worker |
| `tests/` | Lesson generator and Chrome checks |

The build includes both Opus and MP3 audio packs. Each browser downloads the format it supports. The service worker verifies the game assets and caches them under `/app/`. Keep the app URL and the storage key in `src/players.ts` stable so existing installs can reopen and find their progress. See the [deployment guide](DEPLOYMENT.md) for release commands.

## Animals and models

Add a folder under `content/dinos/` with a `dino.json`. Set `model` to a filename in `content/models/` such as `stegosaurus.glb`. Several animals can share a model. The game discovers the animal from its definition. Use the existing animals as examples of where to place it, which model to reuse, and how to set up a lesson. See the [cast and lessons](../DINOSAURS.md#lessons) and [asset credits](../CREDITS.md).

- `look.height`, `colors`, and `eyes` set scale, materials, and expression. Set a color slot to `"hidden"` to hide it.
- `boneScales` and `pose` adapt the skeleton. `stretch`, `lengthen`, and `slim` reshape the model. `parts` adds details pinned to bones, such as a sail, studs, horns, or a tail club.
- `flies` defines a flight area. `swims` defines a patrol for a procedural animal identified by `madeInCode`. `flock` scatters a group of the same animal.
- `personalSpace` sets how close the player can get, and `turnsToPlayer` lets a large animal hold its position. The player's model settings live in `content/player/player.json`.

## Lessons

Each animal’s `dino.json` names a `lesson.type` and provides exactly five `levels`. Game level N uses entry N–1 of that array. Each card lesson has three questions. The ABC hunt lives in `src/world/Hunt.ts` and saves one turn per hidden letter.

1. Add `src/lessons/<type>/index.tsx` with a default export from `defineLesson({ type, questions, Question })`. The registry discovers it by folder name.
2. Have `questions(level, count, context)` return the requested number of questions. Each question names its praise clip in `yes`. Use the helpers in `src/lessons/random.ts` for variation. The registry generates the full round from the player’s seed, animal, and level before skipping completed turns.
3. Build the UI with `PickTile`, `Tiles`, or `Keyboard` where they fit. `feedback.ts` and `useTries.ts` handle spoken prompts and hints. The question calls `onRight` once and ignores input while `locked`. `Round.tsx` plays the praise, saves the turn, and moves on. Set `keyboard: true` for a typing lesson.
4. Write prompts children can follow by listening and looking. After a wrong answer the dinosaur asks again, and after two wrong answers it points out the answer. Check both touch and desktop layouts.
5. Add `tools/voices/lessons/<type>.mjs` for the lesson’s spoken lines, regenerate the clips, and add an assertion for the lesson’s skill target in the round checks. Lesson pictures live in `content/pictures/`, and recorded letter sounds live in `content/sounds/`.

## Saved progress

`src/players.ts` stores the player list in browser local storage. Each player retains a nickname, egg color, level, completed turns by animal, win state, and round seed. A visit resumes at the first unanswered question. The last finished lesson advances the level and clears its turn counts. Finishing level five sets the win state, and Play Again starts a new round seed. Older saves without a round seed use the player ID to preserve a stable round.

## Voice recordings

The repository includes the recordings needed to build and play. If you change a name, a lesson, or a voice, regenerate the affected recordings using the separate voice tools.

```sh
pnpm --dir tools/voices install --frozen-lockfile
pnpm --dir tools/voices make triceratops
```

Run `pnpm --dir tools/voices make` for all animals. The tool uses Kokoro on your computer and writes clips and their line manifest to `content/dinos/<id>/voice/`. Review the changed clips before committing them. See the [voice tools guide](voices/README.md) for pronunciation, listening, and recording checks.
