// Lines for the "letter-sound" lesson. See "Add a new kind of lesson" in README.md.
export default function lines({ name, letters }) {
  const lines = [];
  // One question line for every letter, and a "yes" for each letter any level can ask. The letter is said by name.
  lines.push(["ask", "What letter makes this sound?", 1]);
  for (const L of letters) lines.push([`yes-${L}`, `Yes! The letter ${L} makes that sound.`, 1]);
  return lines;
}
