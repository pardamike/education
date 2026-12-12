# Driver for testing the built game

Runs the built game (`out/`) with no visible window, no focus and no Dock icon, does some steps, and quits.
Run `pnpm build` in `dinogarten` first, and again after every change to `src/`.

Install once: `pnpm install` inside `tools/drive`.

## Rules

- It only ever uses a throwaway folder, `tools/drive/.data/<name>` (`--data <name>`, default `default`),
  emptied at every start. It checks the app agrees and aborts otherwise. Never use a real child's name:
  made-up players only ("Pip").
- Screenshots go to `tools/drive/.shots/`. Both folders are ignored by git.

## Options

`--keep` (do not empty the save folder first: use it on a second run to check what the first one saved),
`--data <name>`, `--player Pip --level 3 --turns triceratops=2,stegosaurus=3 --won` (seeds a save and
picks that player; with no `--player` the game starts empty and shows the name picker).

## Steps (run in order; each prints `ok <step>` or fails loudly)

`shot:<name>` `wait:<ms>` `waitfor:<selector>` `click:<selector>` `type:<text>` `press:<key>`
`tap:<selector>` (a click made by the page itself, for tiles that glow or bob and never hold still)
`walk:<x>,<z>` `arrive` (wait until the walk ends) `meet:<id>` (any animal: land, sea or sky)
`eval:<js>` (prints JSON) `text:<selector>` `count:<selector>` `size:<W>x<H>` (content area)
`played` (audio file names played so far). Page and console errors print as they happen.

## Examples

    node drive.mjs --player Pip --level 3 --turns triceratops=2 meet:triceratops wait:3000 played shot:meet
    node drive.mjs --data picker shot:picker count:.colour

Several can run at once if each has its own `--data` name.
