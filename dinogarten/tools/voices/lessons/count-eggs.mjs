// Lines for the "count-eggs" lesson. See "Add a new kind of lesson" in README.md.
// Returns [clipName, text, speedMultiplier, ipaForTheName] for each clip.
export default function lines({ lesson, name, ipa, letters, numbers, NUMBERS, range, capital }) {
  const lines = [];
  // One clip for each number said while counting: 1.ogg says "One!", 2.ogg says "Two!", and so on.
  for (let n = 1; n <= numbers[numbers.length - 1]; n++) lines.push([String(n), `${capital(NUMBERS[n])}!`, 1]);
  lines.push(["ask", "Can you count my eggs? Tap them, one by one.", 1]);
  for (const n of numbers) {
    const eggs = n === 1 ? "egg" : "eggs";
    lines.push(
      [`find-${n}`, `${capital(NUMBERS[n])} ${eggs}! Can you find the number ${NUMBERS[n]}?`, 1],
      [`yes-${n}`, `Yes! That is the number ${NUMBERS[n]}. I have ${NUMBERS[n]} ${eggs}!`, 1],
    );
  }
  return lines;
}
