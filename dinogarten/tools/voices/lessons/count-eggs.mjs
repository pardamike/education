// Lines for the "count-eggs" lesson. See "Add a new kind of lesson" in README.md.
export default function lines({ numbers, NUMBERS, capital }) {
  const lines = [];
  // One clip for each number said while counting: 1.ogg says "One!", 2.ogg says "Two!", and so on.
  for (let n = 1; n <= numbers[numbers.length - 1]; n++) lines.push([String(n), `${capital(NUMBERS[n])}!`, 1]);
  lines.push(["ask", "Can you count my eggs? Tap them, one by one.", 1]);
  lines.push(["ask-total", "How many eggs do you see? You can tap them to count.", 1]);
  lines.push(["yes-nest", "You found the right nest!", 1]);
  for (const n of numbers) {
    const eggs = n === 1 ? "egg" : "eggs";
    lines.push(
      [`ask-nest-${n}`, `Can you find the nest with ${NUMBERS[n]} ${eggs}?`, 1],
      [`find-${n}`, `${capital(NUMBERS[n])} ${eggs}! Can you find the number ${NUMBERS[n]}?`, 1],
      [`yes-${n}`, `Yes! That is the number ${NUMBERS[n]}. I have ${NUMBERS[n]} ${eggs}!`, 1],
    );
  }
  return lines;
}
