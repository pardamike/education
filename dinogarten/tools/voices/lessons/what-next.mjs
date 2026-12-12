// Lines for the "what-next" lesson. See "Add a new kind of lesson" in README.md.
// Returns [clipName, text, speedMultiplier, ipaForTheName] for each clip.
export default function lines({ lesson, name, ipa, letters, numbers, NUMBERS, range, capital }) {
  const lines = [];
  // Every letter any level can ask for, with the letters before it (up to three) said by name.
  const alphabet = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
  const asked = [...new Set(lesson.levels.flatMap((level) => level.letters.split("")))].filter((L) => L !== "A").sort();
  for (const L of asked) {
    const at = alphabet.indexOf(L);
    const before = alphabet.slice(Math.max(0, at - 3), at).join(", ");
    lines.push(
      [`ask-${L}`, `${before}. What comes next?`, 1],
      [`yes-${L}`, `Yes! ${before}, ${L}.`, 1],
    );
  }
  return lines;
}
