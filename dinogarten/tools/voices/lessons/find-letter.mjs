// Lines for the "find-letter" lesson. See "Add a new kind of lesson" in README.md.
// Returns [clipName, text, speedMultiplier, ipaForTheName] for each clip.
export default function lines({ lesson, name, ipa, letters, numbers, NUMBERS, range, capital }) {
  const lines = [];
  for (const L of letters) {
    // The letter the dinosaur's name starts with also says so.
    const isFirst = name[0].toUpperCase() === L;
    lines.push(
      [`ask-${L}`, `Can you find the letter ${L}?`, 1],
      [`yes-${L}`, `Yes! That is the letter ${L}.${isFirst ? ` ${L} is for ${name}!` : ""}`, 1, isFirst ? ipa : undefined],
    );
  }
  return lines;
}
