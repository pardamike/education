# Testing Dinogarten

## Browser smoke test

Install Google Chrome and run these commands from the `dinogarten/` folder.

```sh
pnpm install --frozen-lockfile
pnpm --dir tools/drive install --frozen-lockfile
pnpm build
pnpm test:site
pnpm test:web
pnpm --dir tools/drive run check:rounds
```

The browser smoke test serves the production build from `out/site/` on localhost and starts Chrome with a temporary profile. It checks touch controls, audio playback, player saves, and the return to offline play. The round checks run the lesson generators directly. Rebuild the site after changing the source before rerunning the browser smoke test.

The local browser test walks all the way to Quetzalcoatlus. On GitHub’s CPU-only runners it checks that a tap starts movement, then skips the remaining travel with the built-in meeting hook. Both paths play the same lesson and relaunch offline from disk.
## Legacy Electron driver

From `dinogarten/`, run `pnpm build:driver` after source changes, then `pnpm --dir tools/drive smoke` for the full play-through check. The Electron driver opens a hidden window using a throwaway save folder. Run the examples below from `tools/drive/`.

## Rules

- It only ever uses a throwaway folder, `tools/drive/.data/<name>` (`--data <name>`, default `default`),
  emptied at every start. It checks the app agrees and aborts otherwise. Never use a real child's name:
  made-up players only ("Pip").
- Screenshots go to `tools/drive/.shots/`. Both folders are ignored by git.

## Options

`--keep` (do not empty the save folder first: use it on a second run to check what the first one saved),
`--data <name>`, `--player Pip --level 3 --turns triceratops=2,stegosaurus=3 --won` (seeds a save and
picks that player; with no `--player` the game starts empty and shows the name picker).

## Driver steps

The driver runs steps in order and prints `ok <step>` after each one.

`shot:<name>` `wait:<ms>` `waitfor:<selector>` `click:<selector>` `type:<text>` `press:<key>`
`tap:<selector>` (a click made by the page itself, for tiles that glow or bob and never hold still)
`walk:<x>,<z>` `arrive` (wait until the walk ends) `meet:<id>` (any animal: land, sea or sky)
`eval:<js>` (prints JSON) `text:<selector>` `count:<selector>` `size:<W>x<H>` (content area)
`played` (audio file names played so far). Page and console errors print as they happen.

## Examples

    node drive.mjs --player Pip --level 3 --turns triceratops=2 meet:triceratops wait:3000 played shot:meet
    node drive.mjs --data picker shot:picker count:.colour

Several can run at once if each has its own `--data` name.

## Round variety (`pnpm check:rounds`)

Run `pnpm check:rounds` here after installing the game and driver dependencies. It uses Vite to run the actual generators with 500 seeds for every card lesson at every level. It checks the targets, recorded prompts, stage order and both resume points. It also checks that the five hunts cover A through Z once. Add a check for the skill target when adding a lesson type.

## Play-through test (`pnpm smoke`)

`smoke.mjs` plays the whole game through the page, the way a player does (clicks and key presses), and prints one line per check, PASS or FAIL with the reason. It exits 1 if anything failed, and any page or console error fails the check it happened in. Run `pnpm build:driver` in `dinogarten/` first. It shares its launching and seeding with `drive.mjs` (`game.mjs`) and uses folders `.data/smoke-*`.

    pnpm smoke                                   # all 16 animals at levels 1 and 5, plus the other checks
    pnpm smoke --levels 1,2,3,4,5                # every level
    pnpm smoke --only triceratops,plesiosaurus   # just those animals
    pnpm smoke --speed 1                         # sounds at real speed (default 4)
    pnpm smoke --data smoke2                     # another folder prefix, to run two at once

The right answer is read from the page: `data-right` on the element to click or pop, `data-type` on the question for what to type. The table at the top of `smoke.mjs` says how each kind of lesson is answered; a new kind of lesson needs a line there.

## Lesson feedback and layout (`pnpm check:lessons`)

This optional check opens six lessons at level 4. It checks that the selected answers fill the sequence gaps, the matching picture joins the word, and the final egg hatches with the counts still visible after resuming a round. It follows the next portrait to the suggested animal and verifies that the round stayed complete. It also checks the speaker, prompt, and keyboard bounds at 1024×768 and 960×600, including a 44 px minimum target size.

Run `pnpm build:driver` in `dinogarten/`, then run `pnpm check:lessons` in `tools/drive`. The check uses a fresh made-up player in `.data/lesson-checks-<pid>` and removes that folder when it finishes.

## Underwater lessons (`pnpm check:swimmers`)

After building, run `pnpm check:swimmers` here to visit both sea reptiles and follow Plesiosaurus's portrait from the meadow. The check projects each swimmer's face, chest, tail and the player's eyes into the lesson view and checks the sight lines against the boulder meshes. It removes its temporary save when done.
