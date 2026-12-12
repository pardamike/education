// Lines for the "how-many" lesson. See "Add a new kind of lesson" in README.md.
// Returns [clipName, text, speedMultiplier, ipaForTheName] for each clip.
export default function lines({ lesson, name, ipa, letters, numbers, NUMBERS, range, capital }) {
  const lines = [];
  // Every sum any level can make: what he had, what he ate or caught, and what he has in the end.
  const had = new Set(), ate = new Set(), more = new Set(), now = new Set();
  for (const level of lesson.levels) {
    if (level.takeAway) {
      for (const start of range(2, level.takeAway)) {
        for (const eaten of range(1, start - 1)) [had.add(start), ate.add(eaten), now.add(start - eaten)];
      }
    } else {
      for (const start of range(1, level.add - 1)) {
        for (const caught of range(1, level.add - start)) [had.add(start), more.add(caught), now.add(start + caught)];
      }
    }
  }
  const sorted = (set) => [...set].sort((a, b) => a - b);
  for (const n of sorted(had)) lines.push([`had-${n}`, `I had ${NUMBERS[n]} fish.`, 1]);
  for (const n of sorted(ate)) lines.push([`ate-${n}`, `I ate ${NUMBERS[n]}.`, 1]);
  for (const n of sorted(more)) lines.push([`more-${n}`, `Then I caught ${NUMBERS[n]} more.`, 1]);
  lines.push(["now", "How many do I have now?", 1]);
  for (const n of sorted(now)) lines.push([`yes-${n}`, `Yes! Now I have ${NUMBERS[n]} fish.`, 1]);
  // Each number said while counting the fish that are left.
  for (let n = 1; n <= Math.max(...now); n++) lines.push([String(n), `${capital(NUMBERS[n])}!`, 1]);
  return lines;
}
