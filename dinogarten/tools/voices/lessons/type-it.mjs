// Lines for the "type-it" lesson. See "Add a new kind of lesson" in README.md.
// Give the key labels some context and say them a little faster than the lesson lines.
const KEY_SPEED = 8 / 7;

export default function lines({ lesson, numbers, NUMBERS, capital }) {
  const lines = [];
  // The words and the numbers any level can ask for. The letters and digits are spelled out by name.
  const words = [...new Set(lesson.levels.flatMap((level) => level.words ?? []))];
  const spelled = (text) => [...text].map((c) => (/\d/.test(c) ? NUMBERS[Number(c)] : c.toUpperCase())).join(", ");
  for (const word of words) {
    lines.push(
      [`ask-${word}`, `Let's write ${word}. ${spelled(word)}.`, 1],
      [`yes-${word}`, `Yes! ${spelled(word)}. That spells ${word}!`, 1],
    );
  }
  for (const n of numbers) {
    if (n > 20) throw new Error(`NUMBERS only goes up to twenty, so ${n} has no words`);
    lines.push(
      [`ask-${n}`, `Let's write ${NUMBERS[n]}. ${capital(spelled(String(n)))}.`, 1],
      [`yes-${n}`, `Yes! ${capital(spelled(String(n)))}. That makes ${NUMBERS[n]}!`, 1],
    );
  }
  // These three labels sound clearer when synthesized without a final period.
  for (const L of new Set(words.join("").toUpperCase())) lines.push([L, `Letter ${L}${L === "N" ? "" : "."}`, KEY_SPEED]);
  if (numbers.length > 0) {
    for (let d = 0; d <= 9; d++) lines.push([String(d), `Number ${NUMBERS[d]}${d === 3 || d === 8 ? "" : "."}`, KEY_SPEED]);
  }
  return lines;
}
