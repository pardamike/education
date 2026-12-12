# Plan: levels, six new games, sea and sky meetings

A working plan for one phase of work. It is the shared rulebook for everyone building a piece of it, so
that pieces built at the same time fit together. It is deleted when the phase is done; the lasting
description of the game is in `README.md` and `DINOSAURS.md`.

## What we are building

1. **Levels.** The game has 5 levels. In each level the player visits every animal and finishes its
   lesson. When the last one is done, a volcano erupts and its smoke shows "Level 2" (then 3, 4, 5).
   Finishing level 5 wins the game, with a big party. Lessons start very, very easy and get harder in
   baby steps.
2. **A scoreboard** at the side of the screen: a picture of every animal, crossed off as its lesson is
   finished.
3. **Six new games**, so all sixteen animals teach something.
4. **Meetings in the sea and the sky**, so the two swimmers and the two fliers can be met at all.

## Rules of the level system

- A **lesson** is a short run of **turns** (questions). Card lessons have `TURNS = 3`. The ABC hunt has
  one turn for each hidden letter.
- Every lesson has exactly **5 levels** of content in its `dino.json`. Game level N plays `levels[N - 1]`.
- Each finished turn is **saved at once**. Leaving in the middle (walking away or quitting) and coming
  back picks up at the next turn. The questions themselves are made fresh each time.
- An animal whose turns are all done is **finished** for this level and is crossed off.
- Meeting a finished animal: it says `finished` ("You already finished my lesson!") and then
  `visit-<id>` ("Go and visit the Triceratops!") naming the **nearest unfinished** animal. That animal's
  picture pulses on the scoreboard. No lesson and no "play again".
- When every animal is finished: the meeting ends, the level celebration plays, the level goes up by one
  and every animal is unfinished again.
- After level 5: the win party, then `won` is saved and a win screen stays up with two big picture
  buttons: play again (this player starts over at level 1) or change player (a grown-up can add a new
  one). There is no free play: nobody walks or meets anyone while the win screen is up, and picking a
  player who has already won shows it again.
- Old saves: `stars` is ignored. Everyone starts at level 1.

### Saved shape (`players.json`)

```json
{ "players": [ { "id": "abc", "name": "Pip", "colour": "green", "level": 1, "turns": { "triceratops": 2 }, "won": false } ] }
```

`turns[id]` is how many turns of that animal's lesson are done at the current level. It is emptied when
the level goes up.

## How a lesson is built (after wave 1)

Each kind of lesson is one folder, found automatically. Adding a game must not need an edit to any shared
file.

- `src/renderer/src/lessons/<type>/index.tsx` exports the lesson kind: its `type`, a function that makes
  the questions for some turns at one level, and the screen component that plays one question. Its own
  styles sit beside it in `style.css` and are imported by `index.tsx`.
- `tools/voices/lessons/<type>.mjs` exports the lines that kind of lesson needs spoken, given the
  lesson's levels.
- `content/dinos/<id>/dino.json` names the lesson `type` and its five `levels`.
- Pictures are `content/pictures/<word>.svg` (Twemoji, CC BY 4.0). Pictures on a card may show anything;
  only the world itself has to be true to the dinosaur era.

Every lesson keeps the game's no-fail rule: a wrong answer is never punished. It fades or wobbles and the
animal says `again`; after two wrong answers the right one glows and the animal says `show`.
Everything is spoken, because the player cannot read yet.

## The sixteen lessons and their five levels

Existing lessons, re-cut into five gentler steps (data only):

| Lesson (teacher) | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 |
| --- | --- | --- | --- | --- | --- |
| find-letter (Triceratops) | `SATP` | `SATPINMD` | all 26 capitals | `SATPINMD`, small letters | all 26, small letters |
| find-number (Stegosaurus) | 1 to 3 | 1 to 5 | 0 to 10 | 11 to 15 | 11 to 20 |
| count-eggs (Parasaurolophus) | 1 to 3 | 2 to 5 | 4 to 7 | 6 to 10 | 9 to 14 |
| what-next (Apatosaurus) | `BCDE` | `BCDEFGH` | `IJKLMNOP` | `QRSTUVWXYZ` | B to Z |
| find-key (Velociraptor) | `SATP` | `SATPINMD` | `SATPINMDGOCKEURH` | all 26 letters | digits 0 to 9 |
| type-it (Dilophosaurus) | cat dog sun hat | the first eight words | the second eight words | all sixteen words | numbers 10 to 20 |
| how-many (Spinosaurus) | take away within 3 | take away within 5 | add up to 5 | take away within 10 | add up to 10 |
| first-sound (Allosaurus) | words starting s a t p | words starting s a t p n m d | the g o c k e u r h b f l words | sound out 7 words | sound out all 14 words |
| letter-sound (Brachiosaurus) | `SATP` | `SATPINMD` | `GOCKEURH` | `BFLJQVWXYZ` | all 26 |
| abc-hunt (Microraptors) | A to E | F to J | K to O | P to T | U to Z |

New lessons (one builder each in wave 2; the level ideas are the brief, the builder settles the details):

| Lesson (teacher) | What the player does | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 |
| --- | --- | --- | --- | --- | --- | --- |
| `bigger` (Giganotosaurus) | Taps the bigger or smaller of the pictures, or the group with more | which is bigger, 2 very different sizes | which is smaller, 2 very different sizes | biggest or smallest of 3 | which group has more, up to 5, clearly different | more or fewer, up to 10, close counts |
| `pattern` (Ankylosaurus) | Sees a row of armour plates in a pattern with the last one missing, and picks what comes next | red blue red blue (two colours) | two shapes | AAB and ABB in colours | three colours (ABC) | three shapes in colours, or AABB |
| `bubbles` (Plesiosaurus) | Bubbles float up, each with a coloured shape inside; pops the one asked for | red, blue, yellow; 2 bubbles | six colours; 3 bubbles | circle, square, triangle | six shapes | colour and shape together ("the blue square") |
| `pair-sound` (Mosasaurus) | Hears a recorded sound made by two letters and picks the pair | sh | ch | wh | sh, ch and wh together | which picture starts with the sound |
| `rhyme` (Pterodactyl) | Sees and hears a word, hears each choice, and picks the picture that rhymes | 2 choices, easy families | 2 choices, more families | 3 choices | 3 choices, one starts with the same sound | 3 choices, longer words |
| `type-name` (Quetzalcoatlus) | Types their own name on the real keyboard | every next key glows | a key glows after one wrong press | glows after two wrong presses | the name on the card is faint | the name is hidden until typed |

Notes for those six:
- `pair-sound` uses the human recordings `sh`, `ch`, `wh` from the Feed the Monster set already used for
  letter sounds (extend `tools/voices/sounds.mjs`). Never offer `w` beside `wh`: they sound the same.
- `rhyme` and `pair-sound` need clear pictures; choose words whose Twemoji picture cannot be mistaken.
- `type-name` uses the letters A to Z of the player's saved name and skips anything else in it.
- `bubbles` are drawn over the 3D view with plain page elements and CSS; no 3D work.

## Meeting swimmers and fliers

- A swimmer is met under water: when the player stops near it, it swims up, settles facing him, and the
  usual meeting starts (hello, name, what it eats, lesson).
- A flier is met from below: when the player stops under it, it comes down and hovers in front of him,
  flapping, for the meeting. (The model has no standing pose, so it never lands.)
- The meeting card and lessons are the same as on land. Moving away ends the meeting.

## Spoken lines every animal gets

Besides its lesson's own lines: `finished`, one `visit-<id>` for every other animal, `everyone`
("You visited everyone! Look at the volcano!"), `level-2` to `level-5` ("Level two!"), and `won`.
Voices must be American and from the approved list in `tools/voices/README.md`.

## Rules for everyone working on this

- No AI or assistant credit anywhere: not in commits, comments, or files.
- Code style in `src/`: no semicolons, single quotes, 2 spaces, plain-English "why" comments, CSS sizes in `vh`.
  `tools/voices/*.mjs` keeps its own style (double quotes, semicolons).
- Never run the game against the real save folder. Use the shared driver in `tools/drive/` (wave 0),
  which always uses a throwaway folder and keeps the window hidden. Made-up player names only.
- The game makes no network requests, ever. Add nothing that fetches from the internet at run time.
- Animals and plants in the 3D world stay true to the dinosaur era.
- Work only in the files your brief gives you. If you need a change in a shared file, say so instead of making it.
- Do not push. Commit on your own branch only if your brief says to.

## Waves

| Wave | Pieces (each a separate builder; pieces in a wave run side by side) |
| --- | --- |
| 0 Groundwork | **A** Website: privacy and open-source emphasis. **B** Main process: hidden test mode, shared driver in `tools/drive/`, and a lock that blocks all network requests. |
| 1 Foundations | **A** Lessons as folders, five levels, saved turns, the new meeting flow, a plain scoreboard. **B** Sea and sky meetings. **C** Voice tool: per-lesson line files, the shared lines above, the sh/ch/wh recordings. |
| 2 Build-out | Six games (**A** bigger, **B** pattern, **C** bubbles, **D** pair-sound, **E** rhyme, **F** type-name). **G** Scoreboard with animal pictures. **H** Level-up eruption and the win party. |
| 3 Voices and words | **A** Make and check every new clip. **B** README, DINOSAURS.md and the website's lesson list. |
| 4 Test and polish | Play every lesson at every level and every level change at two window sizes; fix what turns up. Then the owner plays it. |

Each wave is reviewed, merged, committed and pushed before the next starts.
