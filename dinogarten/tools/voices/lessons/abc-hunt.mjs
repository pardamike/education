// Lines for the "abc-hunt" lesson. See "Add a new kind of lesson" in README.md.
export default function lines({ letters }) {
  const lines = [];
  // The call to follow, the thanks at the end, and a pair of lines for every letter any level hides.
  lines.push(["follow", "Let's go on an ABC hunt! Follow us!", 1], ["thanks", "Thank you! We found them all!", 1]);
  for (const L of letters) {
    lines.push(
      [`seek-${L}`, `The letter ${L} is hiding near here! Can you find it?`, 1],
      [`found-${L}`, `You found the letter ${L}!`, 1],
    );
  }
  return lines;
}
