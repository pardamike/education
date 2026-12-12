// Lines for the "bigger" lesson. See "Add a new kind of lesson" in README.md.
// Returns [clipName, text, speedMultiplier, ipaForTheName] for each clip.
const WORDS = {
  bigger: ["Which one is bigger?", "Yes! That one is bigger!"],
  smaller: ["Which one is smaller?", "Yes! That one is smaller!"],
  biggest: ["Which one is the biggest?", "Yes! That one is the biggest!"],
  smallest: ["Which one is the smallest?", "Yes! That one is the smallest!"],
  more: ["Which one has more?", "Yes! That one has more!"],
  fewer: ["Which one has fewer?", "Yes! That one has fewer!"],
};

export default function lines({ lesson }) {
  const lines = [];
  // Only the wordings some level asks.
  const asks = new Set(lesson.levels.flatMap((level) => level.asks));
  for (const ask of Object.keys(WORDS)) {
    if (!asks.has(ask)) continue;
    lines.push([`ask-${ask}`, WORDS[ask][0], 1], [`yes-${ask}`, WORDS[ask][1], 1]);
  }
  return lines;
}
