// Lines for the "rhyme" lesson. See "Add a new kind of lesson" in README.md.
// This voice is clearer for isolated words. The teacher's questions and answers use her own voice.
const PICTURE_WORD_VOICE = "af_bella";
const PICTURE_WORD_TRIMS = {
  cake: [0.565, 1.28],
  chair: [0.565, 1.305],
  cup: [0.565, 1.205],
  leaf: [0.66, 1.355],
};

// A level is { families: [[cat, hat, bat], ...], extra?: [words], choices, sameStart? }.
export default function lines({ lesson, capital }) {
  const lines = [];
  const families = lesson.levels.flatMap((level) => level.families ?? []);
  const extra = lesson.levels.flatMap((level) => level.extra ?? []);
  // Every word that can be asked about or named as a choice.
  const words = [...new Set([...families.flat(), ...extra])];
  for (const word of words) {
    const trim = PICTURE_WORD_TRIMS[word];
    const recording = { voice: PICTURE_WORD_VOICE, ...(trim ? { prompt: `Say ${word}.`, trim } : {}) };
    lines.push([`word-${word}`, `${capital(word)}.`, 1, undefined, undefined, recording]);
  }
  // Only a word in a family can be asked about.
  for (const word of new Set(families.flat())) lines.push([`ask-${word}`, `What rhymes with ${word}?`, 1]);
  // After a right answer: the asked word and the answer said together, in either order.
  const pairs = new Set();
  for (const family of families) {
    for (const a of family) {
      for (const b of family) if (a !== b) pairs.add(`${a}-${b}`);
    }
  }
  for (const pair of pairs) {
    const [a, b] = pair.split("-");
    lines.push([`yes-${pair}`, `Yes! ${capital(a)}, ${b}. They rhyme!`, 1]);
  }
  return lines;
}
