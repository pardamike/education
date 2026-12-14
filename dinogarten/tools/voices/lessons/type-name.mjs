// Lines for the "type-name" lesson. See "Add a new kind of lesson" in README.md.
// The player's name cannot be spoken (clips are made ahead of time), so the lines never say it.
const KEY_SPEED = 7 / 6;

export default function lines() {
  const lines = [
    ["ask", "Can you write your name?", 1],
    ["yes", "Yes! You wrote your name!", 1],
  ];
  for (const L of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") lines.push([L, `Letter ${L}.`, KEY_SPEED]);
  return lines;
}
