// Lines for the "find-number" lesson. See "Add a new kind of lesson" in README.md.
// Returns [clipName, text, speedMultiplier, ipaForTheName] for each clip.
export default function lines({ lesson, name, ipa, letters, numbers, NUMBERS, range, capital }) {
  const lines = [];
  for (const n of numbers) {
    lines.push(
      [`ask-${n}`, `Can you find the number ${NUMBERS[n]}?`, 1],
      [`yes-${n}`, `Yes! That is the number ${NUMBERS[n]}.`, 1],
    );
  }
  return lines;
}
