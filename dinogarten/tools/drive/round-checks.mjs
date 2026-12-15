// Exercise the actual lesson generators through Vite, including import.meta.glob and the content files.
// Play the UI separately with smoke.mjs. No saved players or Electron windows are needed here.
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { gameRoot } from "./game.mjs";

const require = createRequire(join(gameRoot, "package.json"));
const { createServer } = await import(pathToFileURL(require.resolve("vite")).href);
const content = join(gameRoot, "content");
const vite = await createServer({
  root: gameRoot,
  configFile: false,
  resolve: { alias: { "@content": content } },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true }
});

const names = ["Pip", "Alexandra", "Jo", "A", "AAA", "Zoë", "123", "AlexandertheGreat"];
const trials = 500;
const sounds = new Set(readdirSync(join(content, "sounds")));
const unique = (items) => assert.equal(new Set(items).size, items.length, JSON.stringify(items));
const noRun = (values) => {
  const [a, b, c] = values;
  assert(!(Math.abs(b - a) === 1 && c - b === b - a), `straight count ${values}`);
};

// Compare the skill targets, not the random order of the buttons or the wording of praise.
function check(type, options, round) {
  switch (type) {
    case "type-name": {
      const [first, middle, last] = round;
      const { letters } = last;
      assert.equal(first.right, letters[0]);
      if (letters.length === 1) assert.equal(middle.right, 1);
      else {
        assert(middle.gap > 0 && middle.gap < letters.length);
        if (new Set(letters).size > 1) assert.notEqual(letters[middle.gap], first.right);
      }
      assert.equal(last.kind, "type");
      assert.equal(last.gap, undefined);
      unique(round.map((q) => q.ask));
      break;
    }
    case "count-eggs":
      assert.deepEqual(round.map((q) => q.kind), ["guided", "nest", "total"]);
      unique(round.map((q) => q.count));
      noRun(round.map((q) => q.count));
      assert(round[2].count > round[0].count);
      for (const q of round) unique([q.count, ...q.others]);
      break;
    case "how-many":
      unique(round.map((q) => q.left));
      noRun(round.map((q) => q.left));
      assert.equal(new Set(round.map((q) => q.change)).size, 2);
      for (const q of round) {
        unique([q.left, ...q.others]);
        assert.equal(q.left, q.start + (q.change === "ate" ? -q.amount : q.amount));
        assert(q.left > 0 && Math.max(q.start, q.left) <= (q.change === "ate" ? options.takeAway : options.add));
      }
      break;
    case "pair-sound":
      unique(round.map((q) => q.right));
      assert.equal(round.filter((q) => q.kind === "picture").length, 2);
      if (options.pairs?.length === 1) assert(round.every((q) => q.sound === options.pairs[0]));
      else unique(round.map((q) => q.sound));
      for (const q of round) {
        assert(q.right.startsWith(q.sound));
        assert(q.others.every((word) => !word.startsWith(q.sound)));
      }
      break;
    case "bigger":
      assert(new Set(round.map((q) => q.right)).size > 1);
      unique(round.map((q) => q.picture));
      for (const q of round) {
        const values = q.items.map((item) => item[options.compare]);
        const select = /smaller|smallest|fewer/.test(q.ask) ? Math.min : Math.max;
        assert.equal(values[q.right], select(...values));
      }
      unique(round.map((q) => q.items[q.right][options.compare]));
      unique(round.map((q) => q.items.map((item) => item[options.compare]).sort().join()));
      assert(round[0].ask !== round[1].ask && round[1].ask !== round[2].ask);
      break;
    case "pattern":
      assert(new Set(round.map((q) => q.right)).size > 1);
      for (const q of round) {
        const row = q.row.map((p) => JSON.stringify(p));
        const cycle = options.patterns.map((p) => p.length).find((length) =>
          row.length >= length * 2 && row.every((item, i) => item === row[i % length]));
        assert(cycle, "the plate row must show at least two complete repeats");
        assert.equal(JSON.stringify(q.tiles[q.right]), row[row.length % cycle]);
      }
      unique(round.map((q) => JSON.stringify(q.row)));
      for (const property of ["colour", "shape"]) {
        if (options.by === property || options.by === "both") unique(round.map((q) => q.tiles[q.right][property]));
      }
      break;
    case "find-number":
      assert.deepEqual(round.map((q) => q.showSpots), [false, true, false]);
      assert(round[1].right > 0);
      unique(round.map((q) => q.right));
      noRun(round.map((q) => q.right));
      break;
    case "type-it":
    case "find-key": {
      const values = round.map((q) => q.key ?? q.text);
      unique(values);
      if (values.every((v) => /^\d+$/.test(v))) noRun(values.map(Number));
      break;
    }
    case "bubbles":
      if (options.colours.length > 1) unique(round.map((q) => q.right.colour));
      if (options.shapes.length > 1) unique(round.map((q) => q.right.shape));
      break;
    case "first-sound":
    case "rhyme":
    case "find-letter":
    case "letter-sound":
    case "what-next":
      unique(round.map((q) => q.right ?? q.word));
      break;
    default:
      assert.fail(`Missing variety check for ${type}`);
  }
}

try {
  const { roundQuestions } = await vite.ssrLoadModule("/src/renderer/src/lessons/index.ts");
  const { lessonAnimals, huntLetters, HUNT } = await vite.ssrLoadModule("/src/renderer/src/animals.ts");
  const { LEVELS, TURNS } = await vite.ssrLoadModule("/src/renderer/src/lessons/types.ts");
  let total = 0;
  for (const { id, lesson } of lessonAnimals) {
    const clips = new Set(readdirSync(join(content, "dinos", id, "voice")));
    assert.equal(lesson.levels.length, LEVELS);
    const alphabet = [];
    for (let level = 1; level <= LEVELS; level++) {
      if (lesson.type === HUNT) {
        const letters = huntLetters(lesson, level);
        assert(letters.length);
        alphabet.push(...letters);
        continue;
      }
      for (let seed = 0; seed < trials; seed++) {
        try {
          const context = { playerName: names[seed % names.length], roundSeed: String(seed) };
          const round = roundQuestions(id, lesson, level, context);
          assert.equal(round.length, TURNS);
          for (let saved = 1; saved < TURNS; saved++) {
            assert.deepEqual(roundQuestions(id, lesson, level, context, saved), round.slice(saved));
          }
          check(lesson.type, lesson.levels[level - 1], round);
          for (const q of round) {
            for (const line of [q.ask, q.yes, q.had, q.happened].filter(Boolean)) {
              assert(clips.has(line + ".ogg"), `missing clip ${line}`);
            }
            if (q.sound) assert(sounds.has(q.sound + ".ogg"), `missing sound ${q.sound}`);
            if (q.others && q.right !== undefined) unique([q.right, ...q.others].map((item) => JSON.stringify(item)));
          }
          total++;
        } catch (error) {
          throw new Error(`${id} level ${level}, seed ${seed}: ${error.message}`, { cause: error });
        }
      }
    }
    if (lesson.type === HUNT) assert.equal(alphabet.join(""), "ABCDEFGHIJKLMNOPQRSTUVWXYZ");
    console.log(`PASS  ${id} · all ${LEVELS} levels`);
  }
  console.log(`PASS  ${lessonAnimals.length} animals, ${total} rounds and ${total * (TURNS - 1)} resumptions`);
} finally {
  await vite.close();
}
