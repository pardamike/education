// Lines for the "bubbles" lesson. See "Add a new kind of lesson" in README.md.
// Returns [clipName, text, speedMultiplier, ipaForTheName] for each clip.
export default function lines({ lesson }) {
  const lines = [["pop", "Pop! You got it!", 1]];
  const seen = new Set();
  const add = (clip, text) => {
    if (seen.has(clip)) return;
    seen.add(clip);
    lines.push([clip, text, 1]);
  };
  for (const level of lesson.levels) {
    const { colours, shapes } = level;
    // The ask follows what differs: colours alone, shapes alone, or both together.
    for (const colour of colours) {
      for (const shape of shapes) {
        if (colours.length > 1 && shapes.length > 1) add(`ask-${colour}-${shape}`, `Can you pop the ${colour} ${shape}?`);
        else if (colours.length > 1) add(`ask-${colour}`, `Can you pop the ${colour} bubble?`);
        else add(`ask-${shape}`, `Can you pop the ${shape}?`);
      }
    }
  }
  return lines;
}
