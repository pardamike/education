import { useEffect, useRef, useState } from "react";
import { hush, say } from "../../voice";
import { Keyboard, type KeyMark } from "../Keyboard";
import { defineLesson, type LessonContext, type QuestionProps } from "../types";
import "./style.css";

// "Write your name": the player types his own name on the real keyboard, a slot for each letter.
// Each right key fills its slot and the dinosaur says the letter. A wrong key shakes and the
// dinosaur says "try again". What changes by level is how much help there is: how soon the right
// key glows, and how much of the name the card shows.
// The clips are ask, yes, and the letters A to Z. The name itself cannot be spoken: clips are made
// ahead of time.

/** The longest name we ask for, so the card always fits. A longer name is cut off. */
const MAX_LETTERS = 14;

/** The name used when the player's name has no letters at all. */
const FALLBACK = "REX";

/** How long a wrong key shakes, in milliseconds. */
const SHAKE_MS = 450;

/** How long a right key stays green while he types on, in milliseconds. */
const GREEN_MS = 500;

/** One level in dino.json. */
interface Level {
  /** Wrong keys on one letter before the right key glows. 0 means it always glows. */
  glowAfter: number;
  /** How the name looks on the card before it is typed: all there, faint, or not there at all. */
  show: "full" | "faint" | "hidden";
}

/** One question: write the name. */
interface NameQuestion {
  kind: "name";
  /** The letters to type, capitals A to Z. */
  letters: string;
  glowAfter: number;
  show: Level["show"];
  ask: string;
  yes: string;
}

/** The letters A to Z of a name, in capitals. Accents become their plain letter; the rest is dropped. */
function cleanName(name: string): string {
  const letters = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, MAX_LETTERS);
  return letters || FALLBACK;
}

/** Every turn is the same name. */
function nameQuestions(
  level: Level,
  count: number,
  context: LessonContext,
): NameQuestion[] {
  const letters = cleanName(context.playerName);
  return Array.from({ length: count }, () => ({
    kind: "name",
    letters,
    glowAfter: level.glowAfter,
    show: level.show,
    ask: "ask",
    yes: "yes",
  }));
}

/** Stars flying off a finished slot: [across, up], in key widths. Each slot uses one of them. */
const STARS: Array<[number, number]> = [
  [-1, -1.6],
  [0, -2],
  [1, -1.6],
  [1.8, -1.2],
];

function TypeName({
  dinosaur,
  question,
  locked,
  onRight,
}: QuestionProps<NameQuestion>) {
  const letters = question.letters.split("");
  /** How many slots are filled. */
  const [typed, setTyped] = useState(0);
  /** Wrong keys on the slot he is on now. */
  const [wrongs, setWrongs] = useState(0);
  const [shaking, setShaking] = useState<string | null>(null);
  const [green, setGreen] = useState<string | null>(null);
  // The same counts, readable at once by keys pressed too fast for a new screen to be drawn.
  const progress = useRef({ typed: 0, wrongs: 0 });
  const shakeTimer = useRef(0);
  const greenTimer = useRef(0);
  /** False once he has walked away: nothing more may be said, and nothing may move on. */
  const here = useRef(true);
  const done = typed === letters.length;

  useEffect(() => {
    here.current = true;
    void say(dinosaur, question.ask);
    return () => {
      here.current = false;
      hush();
      window.clearTimeout(shakeTimer.current);
      window.clearTimeout(greenTimer.current);
    };
  }, [dinosaur, question.ask]);

  const pressed = async (key: string): Promise<void> => {
    const now = progress.current;
    if (locked || now.typed === letters.length) return;
    if (key !== letters[now.typed]) {
      now.wrongs++;
      setWrongs(now.wrongs);
      setShaking(key);
      window.clearTimeout(shakeTimer.current);
      shakeTimer.current = window.setTimeout(() => setShaking(null), SHAKE_MS);
      void say(dinosaur, "again");
      return;
    }
    now.typed++;
    now.wrongs = 0;
    setTyped(now.typed);
    setWrongs(0);
    setGreen(key);
    window.clearTimeout(greenTimer.current);
    greenTimer.current = window.setTimeout(() => setGreen(null), GREEN_MS);
    const last = now.typed === letters.length;
    // A new letter cuts the last one off, so typing fast is fine. The last one is heard to the end
    // before the round says "yes!", because that would cut it off.
    const heard = await say(dinosaur, key);
    if (last && heard && here.current) onRight();
  };

  const marks: Partial<Record<string, KeyMark>> = {};
  if (shaking) marks[shaking] = "wrong";
  if (green) marks[green] = "right";
  if (!done && wrongs >= question.glowAfter) marks[letters[typed]!] = "glow";

  return (
    <div className="choices" data-type={question.letters}>
      <button
        className="again"
        aria-label="Hear it again"
        disabled={locked || done}
        onClick={() => void say(dinosaur, question.ask)}
      >
        🔊
      </button>
      <div className="name-lesson">
        <div
          className="name-card"
          data-name={question.letters}
          style={{ "--n": Math.max(letters.length, 6) } as React.CSSProperties}
        >
          <div className="name-slots">
            {letters.map((letter, i) => {
              const [across, up] = STARS[i % STARS.length]!;
              // Letters already typed always show; the rest show as the level says.
              const look =
                i < typed || question.show === "full"
                  ? ""
                  : `name-${question.show}`;
              return (
                <span
                  key={i}
                  data-slot={i}
                  className={`name-slot ${look} ${i < typed ? "name-filled" : i === typed ? "name-next" : ""} ${done ? "name-done" : ""}`}
                >
                  {letter}
                  {done && (
                    <span
                      className="star slot-star"
                      style={
                        {
                          "--across": across,
                          "--up": up,
                          animationDelay: `${i * 70}ms`,
                        } as React.CSSProperties
                      }
                    >
                      ⭐
                    </span>
                  )}
                </span>
              );
            })}
          </div>
        </div>
        <Keyboard
          marks={marks}
          disabled={locked || done}
          onKey={(key) => void pressed(key)}
        />
      </div>
    </div>
  );
}

export default defineLesson<Level, NameQuestion>({
  type: "type-name",
  questions: nameQuestions,
  Question: TypeName,
});
