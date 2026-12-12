// Lines for the "find-key" lesson. See "Add a new kind of lesson" in README.md.
// Returns [clipName, text, speedMultiplier, ipaForTheName] for each clip.
export default function lines({ lesson, name, ipa, letters, numbers, NUMBERS, range, capital }) {
  const lines = [];
  // Every key any level can ask for, as letters and digits.
  const keys = [...new Set(lesson.levels.flatMap((level) => level.keys.split("")))];
  const what = (key) => (/\d/.test(key) ? `number ${NUMBERS[Number(key)]}` : `letter ${key}`);
  for (const key of keys) {
    lines.push(
      [`ask-${key}`, `Can you press the ${what(key)}?`, 1],
      [`yes-${key}`, `Yes! That is the ${what(key)}.`, 1],
    );
  }
  // Any key can be pressed by mistake, so the dinosaur can name all of them.
  for (const key of [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"]) lines.push([`is-${key}`, `That is the ${what(key)}.`, 1]);
  return lines;
}
