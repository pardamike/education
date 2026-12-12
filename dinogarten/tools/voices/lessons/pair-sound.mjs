// Lines for the "pair-sound" lesson. See "Add a new kind of lesson" in README.md.
// Returns [clipName, text, speedMultiplier, ipaForTheName] for each clip.
// The sound itself is never spoken: the recordings sh, ch and wh in content/sounds/ carry it.
export default function lines({ lesson, name, ipa, letters, numbers, NUMBERS, range, capital }) {
  const lines = [];
  const pairs = [...new Set(lesson.levels.flatMap((level) => level.pairs ?? []))];
  if (pairs.length > 0) lines.push(["ask", "What letters make this sound?", 1]);
  // The pair's letters are said by name: "S and H".
  for (const pair of pairs) {
    const [a, b] = [...pair.toUpperCase()];
    lines.push([`yes-${pair}`, `Yes! ${a} and ${b} make that sound.`, 1]);
  }
  // A level of pictures: every word, right or wrong, is said as its picture lights up, and a right word has a "yes".
  const words = [...new Set(lesson.levels.flatMap((level) => [...(level.words ?? []), ...(level.others ?? [])]))];
  const right = new Set(lesson.levels.flatMap((level) => level.words ?? []));
  if (words.length > 0) lines.push(["ask-picture", "Which one starts with this sound?", 1]);
  for (const word of words) lines.push([`say-${word}`, `The ${word}.`, 1]);
  for (const word of right) lines.push([`yes-${word}`, `Yes! ${capital(word)} starts with that sound.`, 1]);
  return lines;
}
