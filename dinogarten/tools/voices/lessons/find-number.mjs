// Lines for the "find-number" lesson. See "Add a new kind of lesson" in README.md.
export default function lines({ numbers, NUMBERS }) {
  const lines = [["ask-spots", "How many spots do you see? Pick that number.", 1]];
  for (const n of numbers) {
    lines.push(
      [`ask-${n}`, `Can you find the number ${NUMBERS[n]}?`, 1],
      [`yes-${n}`, `Yes! That is the number ${NUMBERS[n]}.`, 1],
    );
  }
  return lines;
}
