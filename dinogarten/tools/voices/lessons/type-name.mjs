// Lines for the "type-name" lesson. See "Add a new kind of lesson" in README.md.
// The player's name cannot be spoken (clips are made ahead of time), so the lines never say it.
export default function lines() {
  const lines = [
    ["ask", "Can you write your name?", 1],
    ["yes", "Yes! You wrote your name!", 1],
  ];
  // Each letter is said as it is typed: A.ogg says "A!".
  for (const L of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") lines.push([L, `${L}!`, 1]);
  return lines;
}
