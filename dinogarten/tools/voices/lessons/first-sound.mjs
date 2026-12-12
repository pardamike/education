// Lines for the "first-sound" lesson. See "Add a new kind of lesson" in README.md.
// Returns [clipName, text, speedMultiplier, ipaForTheName] for each clip.
export default function lines({ lesson, name, ipa, letters, numbers, NUMBERS, range, capital }) {
  const lines = [];
  // Every word any level can ask about. The letter is said by name, as in "the letter S".
  const words = [...new Set(lesson.levels.flatMap((level) => level.words ?? []))];
  for (const word of words) {
    lines.push(
      [`ask-${word}`, `${capital(word)}. What letter does ${word} start with?`, 1],
      [`yes-${word}`, `Yes! ${capital(word)} starts with the letter ${word[0].toUpperCase()}.`, 1],
    );
  }
  // A level that sounds words out: one line asks for all of them, and each word has its own "yes".
  const blended = [...new Set(lesson.levels.flatMap((level) => level.blend ?? []))];
  if (blended.length > 0) lines.push(["listen", "Listen to the sounds. What word do they make?", 1]);
  for (const word of blended) lines.push([`word-${word}`, `Yes! The word is ${word}.`, 1]);
  return lines;
}
