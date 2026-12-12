// Drives the BUILT Dinogarten (run `pnpm build` first) with no visible window, on a throwaway save folder.
// See README.md for the steps. It never touches the real save folder: it always passes --user-data-dir and
// aborts if the app reports any other folder.
import { mkdirSync, rmSync, writeFileSync, realpathSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright-core";

const here = dirname(fileURLToPath(import.meta.url));
const gameRoot = resolve(here, "../..");
const require = createRequire(join(gameRoot, "package.json"));

// Command line: --flag value pairs, then the steps.
const options = { data: "default" };
const steps = [];
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === "--won") options.won = true;
  else if (arg === "--keep") options.keep = true;
  else if (arg.startsWith("--")) options[arg.slice(2)] = args[++i];
  else steps.push(arg);
}

if (!/^[A-Za-z0-9_-]+$/.test(options.data)) {
  console.error("--data must be a plain name (letters, digits, - and _)");
  process.exit(2);
}
const dataDir = join(here, ".data", options.data);
const shotsDir = join(here, ".shots");
const mainFile = join(gameRoot, "out/main/index.js");
if (!existsSync(mainFile)) {
  console.error("No build found. Run `pnpm build` in dinogarten first.");
  process.exit(2);
}

// Seed: a fresh folder every run, with one made-up player if asked. --keep leaves the folder as the
// last run left it, to check that something was saved (the same --player is picked again).
if (!options.keep) rmSync(dataDir, { recursive: true, force: true });
mkdirSync(dataDir, { recursive: true });
mkdirSync(shotsDir, { recursive: true });
if (options.player && !options.keep) {
  const turns = {};
  for (const pair of (options.turns ?? "").split(",").filter(Boolean)) {
    const [id, count] = pair.split("=");
    turns[id] = Number(count);
  }
  const player = {
    id: "drive-" + options.player.toLowerCase(),
    name: options.player,
    colour: "green",
    // Before wave 1: stars is what the game reads (one per finished turn). After: level, turns and won.
    stars: { ...turns },
    level: Number(options.level ?? 1),
    turns,
    won: Boolean(options.won)
  };
  writeFileSync(join(dataDir, "players.json"), JSON.stringify({ players: [player] }, null, 2));
}

const app = await electron.launch({
  executablePath: require("electron"),
  args: [mainFile, `--user-data-dir=${dataDir}`, "--mute-audio"],
  env: { ...process.env, DINOGARTEN_HIDDEN: "1" }
});
let failed = false;
try {
  // It must be impossible to run against the real save folder.
  const actual = await app.evaluate(({ app }) => app.getPath("userData"));
  if (realpathSync(actual) !== realpathSync(dataDir)) throw new Error(`userData is ${actual}, not ${dataDir}. Aborting.`);

  const page = await app.firstWindow();
  page.on("pageerror", (error) => console.log(`PAGE ERROR ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") console.log(`CONSOLE ERROR ${message.text()}`);
  });
  // Remember every audio clip the game plays, in order.
  await page.addInitScript(() => {
    window.__played = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      window.__played.push((this.currentSrc || this.src).split("/").pop().split("?")[0]);
      return play.apply(this, arguments);
    };
  });
  await page.reload();
  await page.waitForSelector("#root *", { timeout: 30000 });
  if (options.player) {
    await page.click(`[data-player="${options.player}"]`, { timeout: 30000 });
    await page.waitForFunction(() => window.dinogarten?.state().loaded, null, { timeout: 90000 });
  }

  for (const step of steps) {
    const cut = step.indexOf(":");
    const name = cut < 0 ? step : step.slice(0, cut);
    const value = cut < 0 ? "" : step.slice(cut + 1);
    switch (name) {
      case "shot":
        await page.screenshot({ path: join(shotsDir, `${value}.png`) });
        break;
      case "wait":
        await page.waitForTimeout(Number(value));
        break;
      case "waitfor":
        await page.waitForSelector(value, { timeout: 30000 });
        break;
      case "click":
        await page.click(value, { timeout: 15000 });
        break;
      case "tap":
        // Clicks through the page itself. Use it for a tile that glows or bobs: Playwright's own click
        // waits for the element to hold still, which an animated one never does.
        await page.evaluate((selector) => {
          const target = document.querySelector(selector);
          if (!target) throw new Error(`nothing matches ${selector}`);
          target.click();
        }, value);
        break;
      case "type":
        await page.keyboard.type(value);
        break;
      case "press":
        await page.keyboard.press(value);
        break;
      case "walk": {
        const [x, z] = value.split(",").map(Number);
        await page.evaluate(([x, z]) => window.dinogarten.walkTo(x, z), [x, z]);
        break;
      }
      case "arrive":
        await page.waitForFunction(() => !window.dinogarten.state().walking, null, { timeout: 120000 });
        break;
      case "meet": {
        const found = await page.evaluate((id) => window.dinogarten.meet(id), value);
        if (!found) throw new Error(`cannot meet ${value} (unknown, or not a land animal yet)`);
        await page.waitForFunction((id) => window.dinogarten.state().meeting === id, value, { timeout: 15000 });
        break;
      }
      case "eval":
        console.log(JSON.stringify(await page.evaluate(value)));
        break;
      case "text":
        console.log(JSON.stringify(await page.locator(value).allInnerTexts()));
        break;
      case "count":
        console.log(await page.locator(value).count());
        break;
      case "size": {
        const [w, h] = value.split("x").map(Number);
        await app.evaluate(({ BrowserWindow }, [w, h]) => {
          const win = BrowserWindow.getAllWindows()[0];
          win.setMinimumSize(1, 1);
          win.setContentSize(w, h);
        }, [w, h]);
        await page.waitForTimeout(300);
        break;
      }
      case "played":
        console.log(JSON.stringify(await page.evaluate(() => window.__played)));
        break;
      default:
        throw new Error(`unknown step ${step}`);
    }
    console.log(`ok ${step}`);
  }
} catch (error) {
  failed = true;
  console.error(`FAILED: ${error.message}`);
} finally {
  await app.close().catch(() => {});
}
process.exit(failed ? 1 : 0);
