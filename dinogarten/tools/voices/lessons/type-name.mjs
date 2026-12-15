// Lines for the "type-name" lesson. See "Add a new kind of lesson" in README.md.
// The player's name cannot be spoken (clips are made ahead of time), so the lines never say it.
const KEY_SPEED = 7 / 6;

export default function lines() {
  const lines = [
    ["ask-first", "Which letter comes first in your name? Pick its tile.", 1],
    ["ask-first-word", "Let's play with the word dino! Which letter comes first?", 1],
    ["yes-first", "You found the first letter!", 1],
    ["ask-missing", "One letter is missing. Can you type it in the empty spot?", 1],
    ["yes-missing", "That's it! You filled in the blank!", 1],
    ["ask-count", "How many letters are in your name? Pick the number.", 1],
    ["yes-count", "One! Your name has one letter!", 1],
    ["ask", "Can you write your name?", 1],
    ["yes", "Yes! You wrote your name!", 1],
    ["ask-word", "Can you type the word dino?", 1],
    ["yes-word", "You spelled dino!", 1],
  ];
  for (const L of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") lines.push([L, `Letter ${L}.`, KEY_SPEED]);
  return lines;
}
