// Build a portable listening copy from the exact files shipped with the game.
// No server, model, network request, or running game required.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const content = join(here, "../../content");
const clips = [];
for (const id of readdirSync(join(content, "dinos")).sort()) {
  const folder = join(content, "dinos", id);
  if (!existsSync(join(folder, "dino.json"))) continue;
  const { name, sayIt } = JSON.parse(readFileSync(join(folder, "dino.json"), "utf8"));
  const lines = JSON.parse(readFileSync(join(folder, "voice/lines.json"), "utf8"));
  for (const [key, { text, voice }] of Object.entries(lines)) {
    const audio = readFileSync(join(folder, "voice", key + ".ogg"), "base64");
    clips.push({ name, key, text, voice, guide: key === "name" ? sayIt : "", audio });
  }
}
for (const file of readdirSync(join(content, "sounds")).sort()) {
  if (!file.endsWith(".ogg")) continue;
  const key = file.slice(0, -4);
  const audio = readFileSync(join(content, "sounds", file), "base64");
  clips.push({ name: "Phonics", key, text: "Sound of " + key, voice: "Human recording", audio });
}

const template = readFileSync(join(here, "player.html"), "utf8");
const html = template.replace("/* recordings */[]", () => JSON.stringify(clips).replaceAll("<", "\\u003c"));
const out = resolve(process.argv[2] ?? "Dinogarten-voices.html");
writeFileSync(out, html, { flag: "wx" });
console.log(`Wrote ${clips.length} clips to ${out}`);
