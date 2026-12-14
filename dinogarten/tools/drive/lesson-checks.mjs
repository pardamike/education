import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { dataDirFor, launch, prepare, requireBuild, seed } from "./game.mjs";

requireBuild();
const dataDir = dataDirFor(`lesson-checks-${process.pid}`);
const errors = [];
let app;
let page;

async function openLesson(dinosaur, selector) {
  assert(await page.evaluate((id) => window.dinogarten.meet(id), dinosaur), `Could not meet ${dinosaur}`);
  const question = page.locator(`.lesson ${selector}`);
  // Let entry animations settle before measuring where an answer starts.
  await question.evaluate((element) => Promise.all(
    element.getAnimations({ subtree: true })
      .filter((animation) => animation.animationName === "pop-in")
      .map((animation) => animation.finished)
  ));
  return question;
}

async function resize(width, height) {
  await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setContentSize(...size), [width, height]);
  await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height]);
}

async function checkFlight(source, destination) {
  assert(source, "The selected answer must be visible");
  const { origin, end } = await destination.evaluate(async (element) => {
    const animation = element.getAnimations().find((entry) => entry.animationName === "answer-flight");
    if (!animation) throw new Error("The selected answer did not animate into place");
    const matrix = new DOMMatrix(animation.effect.getKeyframes()[0].transform);
    await animation.finished;
    const { x, y, width, height } = element.getBoundingClientRect();
    return { origin: { x: matrix.e, y: matrix.f }, end: { x, y, width, height } };
  });
  const center = (rect, axis) => rect[axis] + rect[axis === "x" ? "width" : "height"] / 2;
  const delta = { x: center(source, "x") - center(end, "x"), y: center(source, "y") - center(end, "y") };
  assert(Math.hypot(delta.x, delta.y) > 15, "The answer must move between the tile and its destination");
  assert(Math.hypot(delta.x - origin.x, delta.y - origin.y) < 2, "The animation must start at the selected answer");
}

async function checkSequence(dinosaur, selector, destination, shape = false) {
  const question = await openLesson(dinosaur, selector);
  const tile = question.locator("[data-right]");
  const answer = await tile.getAttribute("data-choice");
  const source = await (shape ? tile.locator("svg") : tile).boundingBox();
  const arriving = question.locator(destination);
  await tile.evaluate((button) => button.click());
  await checkFlight(source, arriving);
  assert.equal(await arriving.evaluate((element) => element.dataset.plate ?? element.textContent.trim()), answer);
  await question.locator(".answer-placeholder").waitFor({ state: "hidden" });
  console.log(`PASS ${dinosaur} completes the sequence with the selected answer`);
}

async function checkBlend() {
  const question = await openLesson("allosaurus", ".blend");
  const tile = question.locator("[data-right]");
  const image = tile.locator("img");
  const source = await image.getAttribute("src");
  const bounds = await image.boundingBox();
  await tile.evaluate((button) => button.click());
  const card = question.locator(".blend-card");
  const picture = card.locator(".blend-match-picture");
  await checkFlight(bounds, picture);
  assert(source && await picture.getAttribute("src") === source, "The selected picture must appear with the word");
  const letters = card.locator(".blend-letter");
  assert.equal((await letters.allTextContents()).join(""), await card.getAttribute("data-word"));
  const pictureBox = await picture.boundingBox();
  const letterBox = await letters.first().boundingBox();
  assert(pictureBox && letterBox, "The picture and word must both be visible");
  const sameRow = pictureBox.y < letterBox.y + letterBox.height && letterBox.y < pictureBox.y + pictureBox.height;
  assert(sameRow && pictureBox.x + pictureBox.width <= letterBox.x, "The picture must sit beside the word");
  console.log("PASS Sound It Out displays the selected picture with its word");
}

async function checkHatch() {
  const question = await openLesson("parasaurolophus", ".choices:has(.nest)");
  const eggs = question.locator("[data-egg]");
  for (const egg of await eggs.all()) await egg.evaluate((button) => button.click());
  const tile = question.locator("[data-right]");
  await tile.waitFor();
  const hatch = question.locator(".egg-hatch");
  assert.equal(await hatch.count(), 0, "Hatching starts after choosing the right number");
  const expected = Array.from({ length: await eggs.count() }, (_, i) => String(i + 1));
  assert.equal(await tile.getAttribute("data-choice"), expected.at(-1));
  await tile.evaluate((button) => button.click());
  await hatch.waitFor();
  const labels = question.locator(".egg-number");
  assert.deepEqual(await labels.allTextContents(), expected);
  assert.equal(await labels.filter({ visible: true }).count(), expected.length);
  console.log("PASS Count the Eggs hatches after the resumed final answer and keeps the counts visible");
}

async function checkNextVisit() {
  const next = page.locator(".next-visit");
  await next.waitFor();
  const target = await page.locator(".score-chip.suggested").getAttribute("data-animal");
  assert(target && target !== "parasaurolophus", "Expected a different suggested animal");
  assert.equal(await next.getAttribute("aria-label"), "Visit " + await page.locator(".score-chip.suggested").getAttribute("aria-label"));
  await next.click();
  await page.waitForFunction((id) => window.dinogarten.state().meeting === id, target, { timeout: 60000 });
  assert.equal((await page.evaluate(() => window.dinogarten.progress())).turns.parasaurolophus, 3);
  console.log("PASS The next portrait takes the player to the suggested animal and keeps the completed round");
}

async function checkKeyboard(dinosaur, prompt) {
  const question = await openLesson(dinosaur, ".keyboard-choices");
  for (const [width, height] of [[1024, 768], [960, 600]]) {
    await resize(width, height);
    const controls = question.locator(`.again, ${prompt}, [data-key]`);
    assert.equal(await controls.count(), 38, "Expected 36 keys, a speaker, and a prompt");
    const clipped = await controls.evaluateAll((elements) => elements.flatMap((element) => {
      const { left, top, right, bottom, width, height } = element.getBoundingClientRect();
      const tooSmall = element.matches("button") && (width < 44 || height < 44);
      return left < 0 || right > innerWidth || top < innerHeight / 2 || bottom > innerHeight || tooSmall
        ? [element.dataset.key ?? element.className]
        : [];
    }));
    assert.deepEqual(clipped, [], `${dinosaur} has clipped or undersized controls at ${width}×${height}`);
  }
  console.log(`PASS ${dinosaur} keeps its speaker, prompt, and keyboard in bounds at both sizes`);
}

try {
  prepare(dataDir);
  seed(dataDir, { player: "Pip", level: 4, turns: { parasaurolophus: 2 } });
  ({ app, page } = await launch({ dataDir, player: "Pip", speed: 2, onError: (error) => errors.push(error) }));
  page.setDefaultTimeout(15000);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await resize(1024, 768);
  await checkSequence("ankylosaurus", ".pattern", ".answer-slot [data-plate]", true);
  await checkSequence("apatosaurus", ".sequence-pick", ".seq-answer");
  await checkBlend();
  await checkHatch();
  await checkNextVisit();
  await checkKeyboard("dilophosaurus", ".type-card");
  await checkKeyboard("velociraptor", ".key-card");
  assert.deepEqual(errors, [], "The game reported browser errors");
} finally {
  await app?.close();
  await rm(dataDir, { recursive: true, force: true });
}
