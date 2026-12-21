// What drive.mjs and smoke.mjs share: seeding a throwaway save folder and launching the BUILT game on it,
// with no visible window. It never touches the real save folder: it always passes --user-data-dir and
// aborts if the app reports any other folder.
import { mkdirSync, rmSync, writeFileSync, realpathSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

export const here = dirname(fileURLToPath(import.meta.url));
export const gameRoot = resolve(here, "../..");
export const shotsDir = join(here, ".shots");
const require = createRequire(join(gameRoot, "package.json"));

/** The throwaway folder for a name, which must be a plain one. */
export function dataDirFor(name) {
  if (!/^[A-Za-z0-9_-]+$/.test(name)) {
    console.error("--data must be a plain name (letters, digits, - and _)");
    process.exit(2);
  }
  return join(here, ".data", name);
}

/** Ends the run when there is no build to drive. */
export function requireBuild() {
  if (!existsSync(join(gameRoot, "out/main/index.js"))) {
    console.error("No driver build found. Run `pnpm build:driver` in dinogarten first.");
    process.exit(2);
  }
}

/** Makes sure the folder exists, and (unless `keep`) empties it first. */
export function prepare(dataDir, keep = false) {
  if (!keep) rmSync(dataDir, { recursive: true, force: true });
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(shotsDir, { recursive: true });
}

/** Writes a save with one made-up player. `turns` is an object like { triceratops: 2 }. */
export function seed(dataDir, { player, level = 1, turns = {}, won = false }) {
  const saved = {
    id: "drive-" + player.toLowerCase(),
    name: player,
    colour: "green",
    level,
    turns,
    won
  };
  writeFileSync(join(dataDir, "players.json"), JSON.stringify({ players: [saved] }, null, 2));
}

/**
 * Starts the game on a save folder and, with a `player`, picks that player so the world is loaded.
 * `onError(text)` hears every page error and console error. `speed` plays every sound faster than real
 * time (1 is real time): only the waits get shorter, the same sounds are played in the same order.
 * Gives { app, page }.
 */
export async function launch({ dataDir, player, speed = 1, onError = () => {} }) {
  const app = await electron.launch({
    executablePath: require("electron"),
    args: [join(gameRoot, "out/main/index.js"), `--user-data-dir=${dataDir}`, "--mute-audio"],
    env: { ...process.env, DINOGARTEN_HIDDEN: "1" }
  });
  try {
    // It must be impossible to run against the real save folder.
    const actual = await app.evaluate(({ app }) => app.getPath("userData"));
    if (realpathSync(actual) !== realpathSync(dataDir)) throw new Error(`userData is ${actual}, not ${dataDir}. Aborting.`);

    const page = await app.firstWindow();
    page.on("pageerror", (error) => onError(`PAGE ERROR ${error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error") onError(`CONSOLE ERROR ${message.text()}`);
    });
    // Remember every audio clip the game plays, in order.
    await page.addInitScript((rate) => {
      window.__played = [];
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        // Keep the playback events and timing without sending lessons to the tester's speakers.
        this.muted = true;
        window.__played.push((this.currentSrc || this.src).split("/").pop().split("?")[0]);
        if (rate !== 1) this.playbackRate = rate;
        return play.apply(this, arguments);
      };
    }, speed);
    await page.reload();
    await page.waitForSelector("#root *", { timeout: 30000 });
    if (player) {
      await page.click(`[data-player="${player}"]`, { timeout: 30000 });
      await page.waitForFunction(() => window.dinogarten?.state().loaded, null, { timeout: 90000 });
    }
    return { app, page };
  } catch (error) {
    await app.close().catch(() => {});
    throw error;
  }
}
