import { AbsoluteFill, useCurrentFrame } from "remotion";
import { timings, type WordTiming } from "../script/timeline";
import { allBeats, videoScript } from "../script/videoScript";
import { color, font } from "../theme";
import { ease, enter, ramp } from "./motion";

const MAX_WORDS = 7;
const MAX_CHARACTERS = 34;
/** Frames a caption leads the voice by, and lingers after it. */
const LEAD = 2;
const LINGER = 10;

type Chunk = { from: number; to: number; accent: string; words: (WordTiming & { frame: number })[] };

/** Amber where the human is the subject, cyan everywhere else. Set by scene or by line. */
const EMPHASIS: Record<string, string> = {
  c10: color.human,
  c11: color.human,
  swap: color.human,
  d5: color.machine,
  outro: color.human,
};

const textOf = (words: WordTiming[]) => words.map((word) => word.text).join(" ");

const fits = (words: WordTiming[]) =>
  words.length <= MAX_WORDS && textOf(words).length <= MAX_CHARACTERS;

/** A line should not end on a word that belongs to the next one. */
const LEANS_FORWARD =
  /^(a|an|the|of|to|in|on|at|by|for|from|with|and|or|but|as|your|our|her|their|its|this|that|every|one|who|whose|more|most|is|are|was|were|it's|\$?\d[\d,]*)$/i;

/** Split a clause into as few lines as fit, each about the same length. */
const balance = (words: WordTiming[]): WordTiming[][] => {
  if (fits(words)) return [words];
  let best: { cost: number; lines: WordTiming[][] } | null = null;
  for (let cut = 1; cut < words.length; cut++) {
    const head = words.slice(0, cut);
    if (!fits(head)) break;
    const lines = [head, ...balance(words.slice(cut))];
    const lengths = lines.map((line) => textOf(line).length);
    const stumbles = lines.slice(0, -1).filter((line) => LEANS_FORWARD.test(line.at(-1)!.text));
    const cost =
      Math.max(...lengths) - Math.min(...lengths) + stumbles.length * 40 + lines.length * 30;
    if (!best || cost < best.cost) best = { cost, lines };
  }
  return best!.lines;
};

/** Clauses end at punctuation. Very short ones join a neighbour if they fit. */
const chunkWords = (words: WordTiming[]): WordTiming[][] => {
  const clauses: WordTiming[][] = [[]];
  for (const word of words) {
    clauses.at(-1)!.push(word);
    if (/[.,:;?!]$/.test(word.text)) clauses.push([]);
  }
  const merged: WordTiming[][] = [];
  for (const clause of clauses.filter((c) => c.length > 0)) {
    const previous = merged.at(-1);
    const sentenceOver = /[.:?!]$/.test(previous?.at(-1)?.text ?? ".");
    const isShort = clause.length < 3 || (previous?.length ?? 9) < 3;
    if (previous && isShort && !sentenceOver && fits([...previous, ...clause])) {
      previous.push(...clause);
    } else {
      merged.push(clause);
    }
  }
  return merged.flatMap(balance);
};

const captioned = new Set(allBeats.filter((beat) => beat.captions).map((beat) => beat.id));

const sceneChunks = timings.scenes.map((scene) =>
  scene.beats.flatMap((beat, n) => {
    if (!captioned.has(beat.id)) return [];
    const accent = EMPHASIS[beat.id] ?? EMPHASIS[scene.id] ?? color.machine;
    const lines = chunkWords(beat.words).map((words) =>
      words.map((word) => ({ ...word, frame: beat.from + Math.round(word.start * timings.fps) })),
    );
    // Gone before the next line, which may be big type in the same place.
    const cleared = (scene.beats[n + 1]?.from ?? Infinity) - LEAD - 1;
    return lines.map((words, i): Chunk => {
      const next = lines[i + 1]?.[0]?.frame;
      const spokenEnd = beat.from + Math.round(words.at(-1)!.end * timings.fps) + LINGER;
      const from = words[0]!.frame - LEAD;
      const to = next ? Math.min(next - LEAD, spokenEnd + 20) : Math.min(spokenEnd, cleared);
      return { words, accent, from, to };
    });
  }),
);

if (sceneChunks.length !== videoScript.scenes.length) {
  throw new Error("timings.json does not match videoScript.ts. Run npm run audio.");
}

/** Short word-by-word captions, centred, inside the safe area. */
export const Captions: React.FC = () => {
  const frame = useCurrentFrame();
  for (const chunks of sceneChunks) {
    const chunk = chunks.find((c) => frame >= c.from && frame < c.to);
    if (!chunk) continue;
    const land = enter(frame, chunk.from, "snappy");
    const leave = ramp(frame, [chunk.to - 4, chunk.to], [1, 0], ease.in);
    return (
      <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 104 }}>
        <div
          style={{
            display: "flex",
            gap: "0 14px",
            padding: "15px 32px 17px",
            borderRadius: 20,
            background: "rgba(7, 12, 25, 0.84)",
            fontFamily: font.sans,
            fontWeight: 800,
            fontSize: 48,
            letterSpacing: "-0.02em",
            whiteSpace: "nowrap",
            opacity: Math.min(land * 1.8, leave),
            transform: `translateY(${(1 - land) * 16}px) scale(${0.96 + 0.04 * land})`,
          }}
        >
          {chunk.words.map((word, i) => {
            const said = ramp(frame, [word.frame - LEAD, word.frame + 3], [0, 1], ease.out);
            return (
              <span
                key={i}
                style={{
                  color: word.emphasis && said > 0.5 ? chunk.accent : color.text,
                  opacity: 0.42 + 0.58 * said,
                  transform: `translateY(${(1 - said) * 3}px)`,
                  display: "inline-block",
                }}
              >
                {word.text}
              </span>
            );
          })}
        </div>
      </AbsoluteFill>
    );
  }
  return null;
};
