// Plays the BUILT Dinogarten the way a player does (clicks and key presses on the page) and says whether
// the game still plays. Run `pnpm build:driver` in dinogarten first, then `pnpm smoke` here. See README.md.
// Each check prints one line, PASS or FAIL with the reason. Any page error or console error during a
// check fails it. The exit code is 1 if anything failed.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { dataDirFor, gameRoot, launch, prepare, requireBuild, seed } from "./game.mjs";

// ---------------------------------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------------------------------

const options = { levels: "1,5", speed: "4", data: "smoke" };
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i += 2) {
  if (!args[i].startsWith("--") || args[i + 1] === undefined) {
    console.error("usage: node smoke.mjs [--levels 1,2,3,4,5] [--only triceratops,plesiosaurus] [--speed 4] [--data smoke]");
    process.exit(2);
  }
  options[args[i].slice(2)] = args[i + 1];
}
const levels = options.levels.split(",").map(Number);
const speed = Number(options.speed);
requireBuild();

// ---------------------------------------------------------------------------------------------------
// What the game has: every animal in content/dinos, and what its lesson is
// ---------------------------------------------------------------------------------------------------

const dinosDir = join(gameRoot, "content/dinos");
const animals = readdirSync(dinosDir)
  .filter((id) => !id.startsWith("."))
  .map((id) => ({ id, ...JSON.parse(readFileSync(join(dinosDir, id, "dino.json"), "utf8")) }))
  .filter((animal) => animal.lesson);
const only = options.only?.split(",");
const chosen = animals.filter((animal) => !only || only.includes(animal.id));
if (only && chosen.length !== only.length) {
  console.error(`--only names an animal that has no lesson: ${only.join(",")}`);
  process.exit(2);
}

const TURNS = 3;
const needed = (animal, level) => (animal.lesson.type === "abc-hunt" ? animal.lesson.levels[level - 1].letters.length : TURNS);

// ---------------------------------------------------------------------------------------------------
// How to answer each kind of lesson. A new kind of lesson must be added here (the test says so).
// The page marks what is right in ONE way (see "How to add a game" in README.md):
//   data-right   on the tile, bubble or plate to pick
//   data-type    on the question, holding the characters to type (a word, a number, a key, a name)
//   data-egg     touchable eggs to count before selecting a number
// ---------------------------------------------------------------------------------------------------

const HOW = {
  "find-letter": "pick",
  "find-number": "pick",
  "what-next": "pick",
  "letter-sound": "pick",
  "first-sound": "pick",
  "how-many": "pick", // its tiles come out after the story; the fish need not be counted
  bigger: "pick",
  pattern: "pick",
  rhyme: "pick",
  "pair-sound": "pick",
  bubbles: "pick",
  "count-eggs": "eggs", // count touchable eggs if present, then pick a number or nest
  "find-key": "type",
  "type-it": "type",
  "type-name": "name", // letter tiles, missing letter (or a count), then the full name
  "abc-hunt": "hunt" // played in the world, not on a card
};

const ANSWER = {
  pick: {
    right: ".lesson [data-right]",
    wrong: ".lesson .tile:not([data-right]), .lesson .bubble:not([data-right])"
  },
  eggs: {
    eggs: ".lesson [data-egg]",
    right: ".lesson [data-right]",
    wrong: ".lesson .tile:not([data-right])"
  },
  type: {
    target: ".lesson [data-type]"
  }
};

/** Anything on screen that is a question to answer, whichever kind. */
const QUESTION = ".lesson :is([data-right], [data-type], [data-egg])";

/** The first lines of each lesson's questions: what the dinosaur says to ask. */
const ASKS = /^(ask|listen|had-|seek-)/;
/** What the dinosaur may say once the lesson is done: where to go next, or the level party. */
const NEXT = /^(visit-|everyone|level-|won)/;

// ---------------------------------------------------------------------------------------------------
// Running checks and reporting
// ---------------------------------------------------------------------------------------------------

let passed = 0;
let failed = 0;
const started = Date.now();
const seconds = (since) => `${Math.round((Date.now() - since) / 1000)}s`;

function fail(reason) {
  throw new Error(reason);
}

/** Runs one check, prints its line. A page or console error while it ran fails it. */
async function check(name, s, body) {
  const begun = Date.now();
  const errorsBefore = s.errors.length;
  let problem = null;
  try {
    await body();
  } catch (error) {
    problem = String(error.message).split("\n")[0];
  }
  const errors = s.errors.slice(errorsBefore);
  if (!problem && errors.length > 0) problem = `${errors.length} error(s) in the page, first: ${errors[0]}`;
  if (problem) failed++;
  else passed++;
  console.log(`${problem ? "FAIL" : "PASS"}  ${name} (${seconds(begun)})${problem ? `: ${problem}` : ""}`);
}

/** A group of checks that need a game running: a failure to even start counts as one failed check. */
async function group(name, label, seedOptions, body, { keep = false } = {}) {
  let s;
  try {
    s = await open(label, seedOptions, keep);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}: the game did not start: ${String(error.message).split("\n")[0]}`);
    return;
  }
  try {
    await body(s);
  } finally {
    await s.app.close().catch(() => {});
  }
}

/** Starts the game on its own throwaway folder. With `keep` the folder is left as it was. */
async function open(label, seedOptions, keep = false) {
  const dataDir = dataDirFor(`${options.data}-${label}`);
  prepare(dataDir, keep);
  if (!keep) seed(dataDir, { player: "Pip", ...seedOptions });
  const errors = [];
  const { app, page } = await launch({ dataDir, player: "Pip", speed, onError: (text) => errors.push(text) });
  return { app, page, dataDir, errors };
}

// ---------------------------------------------------------------------------------------------------
// Small helpers for looking at the game and acting on it
// ---------------------------------------------------------------------------------------------------

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Waits (in the page) until `test(arg)` is true. */
async function until(s, what, test, arg, timeoutSeconds = 60) {
  try {
    await s.page.waitForFunction(test, arg, { timeout: timeoutSeconds * 1000, polling: 100 });
  } catch {
    fail(`waited ${timeoutSeconds}s for ${what}`);
  }
}

/** The clips played so far, in order, as the lines' names ("ask-T", not "ask-T-CywK8EgM.ogg"). */
async function clips(s) {
  const files = await s.page.evaluate(() => window.__played);
  return files.map((file) => file.replace(/-[\w-]{8}\.ogg$/, "").replace(/\.ogg$/, ""));
}

const progress = (s) => s.page.evaluate(() => window.dinogarten.progress());
const state = (s) => s.page.evaluate(() => window.dinogarten.state());
const count = (s, selector) => s.page.locator(selector).count();

/** What the save file on disk says about the player. */
function onDisk(s) {
  try {
    return JSON.parse(readFileSync(join(s.dataDir, "players.json"), "utf8")).players[0];
  } catch {
    return null;
  }
}

/** Waits until the save file on disk satisfies `test`. */
async function untilSaved(s, what, test, timeoutSeconds = 30) {
  const limit = Date.now() + timeoutSeconds * 1000;
  while (Date.now() < limit) {
    const player = onDisk(s);
    if (player && test(player)) return;
    await sleep(200);
  }
  fail(`waited ${timeoutSeconds}s for the save file to show ${what}; it has ${JSON.stringify(onDisk(s))}`);
}

/** Clicks through the page itself, for tiles and bubbles that bob and never hold still. Waits until it can be pressed. */
async function tap(s, selector, what) {
  await until(s, what, (sel) => {
    const element = document.querySelector(sel);
    return Boolean(element) && !element.disabled;
  }, selector);
  await s.page.evaluate((sel) => document.querySelector(sel).click(), selector);
}

/** Puts the player beside the animal and waits for its meeting card. */
async function meet(s, id) {
  if (!(await s.page.evaluate((who) => window.dinogarten.meet(who), id))) fail(`the game cannot put the player with ${id}`);
  await until(s, `${id} to meet the player`, (who) => window.dinogarten.state().meeting === who, id);
  await s.page.waitForSelector(".meeting .card", { timeout: 15000 });
}

/** Walks the player to a spot and waits until he stops. */
async function walk(s, x, z, seconds = 120) {
  await s.page.evaluate(([a, b]) => window.dinogarten.walkTo(a, b), [x, z]);
  await until(s, "the walk to end", () => !window.dinogarten.state().walking, null, seconds);
}

/** Waits for the first question to be on screen, and for the dinosaur to have asked it. Gives the clips since `from`. */
async function waitForAsk(s, from, id) {
  await s.page.waitForSelector(QUESTION, { state: "attached", timeout: 90000 }).catch(() => fail(`no question appeared for ${id}`));
  const limit = Date.now() + 30000;
  while (Date.now() < limit) {
    const heard = (await clips(s)).slice(from);
    if (heard.some((line) => ASKS.test(line))) return;
    await sleep(100);
  }
  fail(`${id} never asked its question (it said: ${(await clips(s)).slice(from).join(", ")})`);
}

// ---------------------------------------------------------------------------------------------------
// Playing one card lesson
// ---------------------------------------------------------------------------------------------------

/** A key that is certainly not the one wanted. */
const wrongKey = (wanted) => (wanted[0] === "Z" ? "Q" : "Z");

/** Touches every egg not touched yet: the tiles only come out once all are counted. */
async function touchEggs(s) {
  const eggs = await s.page.$$eval(`${ANSWER.eggs.eggs}:not([disabled])`, (found) => found.map((egg) => egg.dataset.egg));
  for (const egg of eggs) await tap(s, `.lesson [data-egg="${egg}"]`, `egg ${egg} to be touchable`);
}

/** Gives one wrong answer to the question on screen. */
async function answerWrong(s, kind) {
  if (kind === "eggs") await touchEggs(s);
  if (kind === "type") {
    const target = await s.page.getAttribute(ANSWER.type.target, "data-type");
    await s.page.keyboard.press(wrongKey(target));
  } else {
    await tap(s, ANSWER[kind].wrong, "a wrong tile to press");
  }
}

/** Answers the question on screen rightly. */
async function answerRight(s, kind) {
  if (kind === "type") {
    const target = await s.page.getAttribute(ANSWER.type.target, "data-type");
    for (const key of target) {
      await s.page.keyboard.press(key);
      await sleep(120);
    }
    return;
  }
  if (kind === "eggs") await touchEggs(s);
  await tap(s, ANSWER[kind].right, "the right tile to press");
}

/**
 * Meets the animal and plays `turns` turns of its card lesson (all that are left by default), the first with
 * one wrong answer first. Checks what it should along the way. `startTurn` is how many turns were saved before.
 */
async function playLesson(s, animal, level, { startTurn = 0, turns, wrongFirst = true } = {}) {
  const mode = HOW[animal.lesson.type] ?? fail(`the smoke test does not know how to answer lessons of type "${animal.lesson.type}": add it to HOW`);
  const total = needed(animal, level);
  const toPlay = turns ?? total - startTurn;
  const from = (await clips(s)).length;
  await meet(s, animal.id);

  for (let turn = 0; turn < toPlay; turn++) {
    const saved = startTurn + turn;
    await s.page.waitForSelector(QUESTION, { state: "attached", timeout: 90000 }).catch(() => fail(`no question appeared for turn ${saved + 1}`));
    const question = await s.page.$(".lesson .choices");
    const kind = mode === "name" ? (await count(s, ANSWER.type.target) ? "type" : "pick") : mode;
    if (turn === 0) {
      await waitForAsk(s, from, animal.id);
      if (wrongFirst) {
        await answerWrong(s, kind);
        await sleep(300);
        // The lesson carries on: the same question is still there, nothing was counted.
        if ((await count(s, QUESTION)) === 0) fail("the question went away after a wrong answer");
        if (((await progress(s)).turns[animal.id] ?? 0) !== saved) fail("a wrong answer changed the saved turns");
      }
    }
    await answerRight(s, kind);
    await until(s, `turn ${saved + 1} to be saved`, ([id, wanted]) => (window.dinogarten.progress().turns[id] ?? 0) >= wanted, [animal.id, saved + 1], 30);
    if (saved + 1 < total && turn + 1 < toPlay) {
      // The next question is a new one: the old one has left the page first.
      await until(s, "the next question", (old) => !old.isConnected, question, 30);
    }
  }
  if (startTurn + toPlay < total) return;

  // The lesson is over: the dinosaur says done, and then (at the end of the list) where to go next.
  await until(s, "the lesson to finish", () => document.querySelector(".lesson .big-star") !== null, null, 30);
  const limit = Date.now() + 30000;
  let heard = [];
  while (Date.now() < limit) {
    heard = (await clips(s)).slice(from);
    if (heard.includes("done")) break;
    await sleep(100);
  }
  const done = heard.lastIndexOf("done");
  if (done < 0) fail(`the lesson never said done (it said: ${heard.join(", ")})`);
  if (heard.filter((line) => line === "done").length !== 1) fail("the lesson said done more than once");
  const after = heard.slice(done + 1).filter((line) => !NEXT.test(line));
  if (after.length > 0) fail(`after done it said: ${after.join(", ")}`);
  const turnsSaved = (await progress(s)).turns[animal.id] ?? 0;
  if (turnsSaved !== total) fail(`the saved turns are ${turnsSaved}, the lesson needs ${total}`);
}

// ---------------------------------------------------------------------------------------------------
// Playing the ABC hunt
// ---------------------------------------------------------------------------------------------------

/** Waits for the next letter to be hiding and clicks it. With `wrongFirst`, a click far from it comes first. */
async function findLetter(s, wrongFirst) {
  await until(s, "a letter to be waiting to be found", () => window.dinogarten.state().hunt?.waiting === true, null, 120);
  let { letterScreen, found } = (await state(s)).hunt;
  if (wrongFirst) {
    const { width, height } = await s.page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    await s.page.mouse.click(letterScreen.x < width / 2 ? width - 100 : 100, height / 2);
    await sleep(300);
    const now = (await state(s)).hunt;
    if (now.found !== found) fail("a click away from the letter found it");
    letterScreen = now.letterScreen;
  }
  await s.page.mouse.click(letterScreen.x, letterScreen.y);
  await until(s, "the letter to be found", (before) => (window.dinogarten.state().hunt?.found ?? "").length > before.length, found, 15);
}

/** Waits until the flock is back home and the hunt can be forgotten (nothing can start another before that). */
const untilHuntOver = (s) => until(s, "the flock to be home again", () => !window.dinogarten.world.hunt, null, 120);

/** Finds `howMany` letters one by one, checking each is saved at once. `saved` is how many were saved before. */
async function huntLetters(s, id, howMany, saved, wrongFirst) {
  for (let n = 0; n < howMany; n++) {
    await findLetter(s, wrongFirst && n === 0);
    await until(s, "the letter to be saved", ([who, wanted]) => (window.dinogarten.progress().turns[who] ?? 0) === wanted, [id, saved + n + 1], 10);
    await untilSaved(s, `${saved + n + 1} turns of ${id}`, (player) => (player.turns[id] ?? 0) === saved + n + 1);
  }
}

/** Meets the flock, which calls the player to the hunt, and waits for the hunt to start. Gives the clips since. */
async function startHunt(s, animal, from) {
  await meet(s, animal.id);
  await until(s, "the hunt to start", () => window.dinogarten.state().hunt !== null, null, 90);
  const heard = (await clips(s)).slice(from);
  if (!heard.includes("follow")) fail(`the flock never called the player to follow (it said: ${heard.join(", ")})`);
}

async function playHunt(s, animal, level) {
  const letters = animal.lesson.levels[level - 1].letters;
  const from = (await clips(s)).length;
  await startHunt(s, animal, from);
  const strip = (await s.page.locator(".hunt span").allInnerTexts()).join("");
  if (strip !== letters) fail(`the strip shows "${strip}", the level has "${letters}"`);
  await huntLetters(s, animal.id, letters.length, 0, true);
  await until(s, "the hunt to end", () => window.dinogarten.state().hunt === null, null, 120);
  const heard = (await clips(s)).slice(from);
  const firstFound = heard.findIndex((line) => line.startsWith("found-"));
  if (!heard.slice(0, firstFound).some((line) => line.startsWith("seek-"))) fail("a letter was found before it was asked for");
}

// ---------------------------------------------------------------------------------------------------
// The checks
// ---------------------------------------------------------------------------------------------------

/** What the save should hold for everyone finished at a level, with `except` left out. */
function allFinished(level, except = []) {
  const turns = {};
  for (const animal of animals) if (!except.includes(animal.id)) turns[animal.id] = needed(animal, level);
  return turns;
}

console.log(`Dinogarten smoke test: levels ${levels.join(",")}, ${chosen.length} animals, sounds at ${speed}x`);

// 1. Every lesson, at each level, with a wrong answer first. One game per level, the animals one after another.
for (const level of levels) {
  await group(`lessons at level ${level}`, `lessons${level}`, { level }, async (s) => {
    for (const animal of chosen) {
      await check(`lesson ${animal.id} level ${level}`, s, () => (HOW[animal.lesson.type] === "hunt" ? playHunt(s, animal, level) : playLesson(s, animal, level)));
    }
  });
}

// 2. The ABC hunt: letters are saved one by one, the cross keeps them, the flock carries on with the rest.
const hunter = animals.find((animal) => animal.lesson.type === "abc-hunt");
if (hunter && (!only || only.includes(hunter.id))) {
  await group("the ABC hunt", "hunt", { level: 1 }, async (s) => {
    const letters = hunter.lesson.levels[0].letters;
    await check("hunt: letters are saved one by one, the cross stops it and keeps them", s, async () => {
      await startHunt(s, hunter, 0);
      await huntLetters(s, hunter.id, 2, 0, false);
      await s.page.click(".hunt-stop", { timeout: 10000 });
      await until(s, "the hunt to stop", () => window.dinogarten.state().hunt === null, null, 10);
      if ((await count(s, ".hunt")) !== 0) fail("the letter strip is still up after the cross");
      if ((await progress(s)).turns[hunter.id] !== 2) fail("stopping early lost the found letters");
      await untilSaved(s, "2 letters", (player) => player.turns[hunter.id] === 2);
    });
    await check("hunt: meeting the flock again continues with the remaining letters", s, async () => {
      await untilHuntOver(s);
      await startHunt(s, hunter, (await clips(s)).length);
      const strip = (await s.page.locator(".hunt span").allInnerTexts()).join("");
      if (strip !== letters.slice(2)) fail(`the strip shows "${strip}", the remaining letters are "${letters.slice(2)}"`);
      await huntLetters(s, hunter.id, letters.length - 2, 2, false);
      await until(s, "the hunt to end", () => window.dinogarten.state().hunt === null, null, 120);
      if ((await progress(s)).turns[hunter.id] !== letters.length) fail("the hunt did not end with every letter saved");
    });
  });
}

// 3. Leaving and coming back.
if (!only || only.includes("triceratops")) {
  const animal = animals.find((a) => a.id === "triceratops");
  await group("leaving and coming back", "return", { level: 1 }, async (s) => {
    await check("leaving: one turn, walk away, meet again: it resumes at the second turn", s, async () => {
      await playLesson(s, animal, 1, { turns: 1 });
      await walk(s, 0, 0);
      if ((await state(s)).meeting === animal.id) fail("the meeting did not end when the player walked away");
      await meet(s, animal.id);
      await s.page.waitForSelector(QUESTION, { state: "attached", timeout: 90000 });
      const dots = await count(s, ".lesson .dot.filled");
      if (dots !== 1) fail(`the lesson shows ${dots} filled dots, it should show 1`);
      await playLesson(s, animal, 1, { startTurn: 1, wrongFirst: false });
    });
  });
  await group("quitting and coming back", "quit", { level: 1 }, async (s) => {
    await check("quitting: one turn, quit, relaunch on the same save: it is still there", s, async () => {
      await playLesson(s, animal, 1, { turns: 1 });
      await untilSaved(s, "1 turn", (player) => player.turns.triceratops === 1);
      await s.app.close();
      const again = await launch({ dataDir: s.dataDir, player: "Pip", speed, onError: (text) => s.errors.push(text) });
      s.app = again.app;
      s.page = again.page;
      if ((await progress(s)).turns.triceratops !== 1) fail("the relaunched game does not have the turn");
      await meet(s, animal.id);
      await s.page.waitForSelector(QUESTION, { state: "attached", timeout: 90000 });
      if ((await count(s, ".lesson .dot.filled")) !== 1) fail("the relaunched lesson does not resume at the second turn");
      await playLesson(s, animal, 1, { startTurn: 1, wrongFirst: false });
    });
  });
}

// 4. A finished animal, and the scoreboard.
if (!only || only.includes("triceratops")) {
  await group("a finished animal", "finished", { level: 1, turns: { triceratops: TURNS } }, async (s) => {
    await check("finished animal: no lesson, sends the player on, the suggestion pulses on the scoreboard", s, async () => {
      if ((await count(s, ".score-chip[data-animal='triceratops'].done")) !== 1) fail("the scoreboard does not show triceratops as finished");
      await meet(s, "triceratops");
      await until(s, "the animal to send the player on", () => window.__played.some((file) => /^visit-/.test(file)), null, 60);
      if ((await count(s, ".lesson")) !== 0) fail("a finished animal offered a lesson");
      const heard = await clips(s);
      if (!heard.includes("finished")) fail(`it never said it was finished (it said: ${heard.join(", ")})`);
      const next = heard.find((line) => line.startsWith("visit-")).slice("visit-".length);
      if ((await progress(s)).turns[next] !== undefined) fail(`it sent the player to ${next}, which is finished`);
      const chips = s.page.locator(".score-chip.suggested");
      if ((await chips.count()) !== 1) fail(`${await chips.count()} animals pulse on the scoreboard, there should be 1`);
      if ((await chips.getAttribute("data-animal")) !== next) fail(`it said to visit ${next}, but the scoreboard pulses ${await chips.getAttribute("data-animal")}`);
      if ((await chips.getAttribute("class")).includes("done")) fail("the suggested animal is shown as finished");
      if ((await chips.evaluate((chip) => getComputedStyle(chip).animationName)) === "none") fail("the suggested animal does not pulse");
    });
    await check("scoreboard: hidden while a question is on screen, shown otherwise", s, async () => {
      await walk(s, 0, 0);
      if ((await count(s, ".scoreboard")) !== 1) fail("the scoreboard is not shown while walking");
      await meet(s, "stegosaurus");
      await s.page.waitForSelector(QUESTION, { state: "attached", timeout: 90000 });
      if ((await count(s, ".scoreboard")) !== 0) fail("the scoreboard is shown over a question");
      await walk(s, 0, 0);
      if ((await count(s, ".scoreboard")) !== 1) fail("the scoreboard did not come back after the question");
    });
  });
}

// 5 and 6. The last animal of a level finishes it: the show runs and the level goes up, or the player wins.
const LAST = "triceratops";
const last = animals.find((a) => a.id === LAST);
if (!only || only.includes(LAST)) {
  await group("a level change", "levelup", { level: 1, turns: allFinished(1, [LAST]) }, async (s) => {
    await check("level change: finishing the last animal runs the show and goes to level 2 with no turns", s, async () => {
      await playLesson(s, last, 1);
      await until(s, "the level show to start", () => window.dinogarten.state().celebrating, null, 60);
      await until(s, "the level to go up", () => window.dinogarten.progress().level === 2, null, 180);
      const now = await progress(s);
      if (Object.keys(now.turns).length !== 0) fail(`the turns were not emptied: ${JSON.stringify(now.turns)}`);
      await untilSaved(s, "level 2 and no turns", (player) => player.level === 2 && Object.keys(player.turns).length === 0);
    });
  });
  await group("winning", "win", { level: 5, turns: allFinished(5, [LAST]) }, async (s) => {
    await check("winning: finishing level 5 saves won and shows the win screen", s, async () => {
      await playLesson(s, last, 5);
      await until(s, "the win party to start", () => window.dinogarten.state().celebrating, null, 60);
      await until(s, "the win to be recorded", () => window.dinogarten.progress().won === true, null, 180);
      // The win is saved as the party starts, so the screen only comes once the party is over.
      await until(s, "the win party to end", () => !window.dinogarten.state().celebrating, null, 60);
      await s.page.waitForSelector(".win", { timeout: 15000 });
      await untilSaved(s, "won", (player) => player.won === true);
    });
  });
  await group("a won save", "win", {}, async (s) => {
    await check("winning: a won save reopens on the win screen, and play again starts over at level 1", s, async () => {
      await s.page.waitForSelector(".win", { timeout: 15000 }).catch(() => fail("the win screen did not show on reopening"));
      await s.page.click(".play-again", { timeout: 10000 });
      await until(s, "the player to start over", () => { const p = window.dinogarten.progress(); return p.level === 1 && !p.won && Object.keys(p.turns).length === 0; }, null, 10);
      if ((await count(s, ".win")) !== 0) fail("the win screen is still up after play again");
      await untilSaved(s, "level 1, no turns, not won", (player) => player.level === 1 && !player.won && Object.keys(player.turns).length === 0);
    });
  }, { keep: true });
}

// 7. Sea and sky.
const seaAndSky = ["pterodactyl", "quetzalcoatlus", "mosasaurus", "plesiosaurus"].filter((id) => !only || only.includes(id));
if (seaAndSky.length > 0) await group("sea and sky", "sea", { level: 1 }, async (s) => {
  for (const id of seaAndSky) {
    await check(`sea and sky: meet ${id}`, s, async () => {
      await meet(s, id);
      const name = await s.page.locator(".meeting .name").innerText();
      if (name.replace(/\s+/g, "").toLowerCase() !== animals.find((a) => a.id === id).name.toLowerCase()) fail(`the card shows "${name}"`);
    });
  }
});
// A game of its own, so no meeting is still going on beside the water.
if (!only || only.includes("plesiosaurus")) {
  await group("walking into the sea", "seawalk", { level: 1 }, async (s) => {
    await check("sea and sky: walk into the sea and stop, and a swimmer comes to meet the player", s, async () => {
      await walk(s, -20, -95);
      await until(s, "a swimmer to meet the player", () => ["plesiosaurus", "mosasaurus"].includes(window.dinogarten.state().meeting), null, 60);
    });
  });
}

// ---------------------------------------------------------------------------------------------------
// The end
// ---------------------------------------------------------------------------------------------------

console.log(`\n${passed} passed, ${failed} failed, in ${seconds(started)}`);
process.exit(failed > 0 ? 1 : 0);
