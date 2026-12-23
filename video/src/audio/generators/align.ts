import type { ScriptToken } from "../../script/markup.ts";

export type TimedText = { text: string; start: number; end: number };
export type TimedToken = ScriptToken & { start: number; end: number };

const normalise = (text: string) =>
  text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");

type CharTime = { char: string; start: number; end: number };

const spreadOverChars = (items: TimedText[]): CharTime[] =>
  items.flatMap(({ text, start, end }) => {
    const chars = [...normalise(text)];
    const step = (end - start) / Math.max(1, chars.length);
    return chars.map((char, i) => ({
      char,
      start: start + i * step,
      end: start + (i + 1) * step,
    }));
  });

/** Longest common subsequence. Returns, for each char of `a`, its index in `b`. */
const matchChars = (a: string[], b: string[]): (number | null)[] => {
  const width = b.length + 1;
  const table = new Uint16Array((a.length + 1) * width);
  const at = (i: number, j: number) => table[i * width + j] ?? 0;
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i * width + j] =
        a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
    }
  }
  const result: (number | null)[] = new Array(a.length).fill(null);
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) result[i++] = j++;
    else if (at(i + 1, j) >= at(i, j + 1)) i++;
    else j++;
  }
  return result;
};

/**
 * Put an engine's word (or character) timings onto the script's own tokens.
 *
 * Matching runs on letters and digits only, so it does not matter whether the
 * engine splits "Merriam-Webster's" in two or a transcriber writes "$480" for
 * "four hundred and eighty": whatever cannot be matched is filled in from its
 * neighbours.
 */
export const alignTokens = (
  tokens: ScriptToken[],
  timed: TimedText[],
  duration: number,
): TimedToken[] => {
  const heard = spreadOverChars(timed);
  const wanted = tokens.map((token) => [...normalise(token.spoken)]);
  const matches = matchChars(
    wanted.flat(),
    heard.map((c) => c.char),
  );

  let cursor = 0;
  const known = wanted.map((chars) => {
    const hits = matches
      .slice(cursor, cursor + chars.length)
      .filter((m): m is number => m !== null)
      .map((m) => heard[m])
      .filter((c): c is CharTime => c !== undefined);
    cursor += chars.length;
    // Under half the letters matched means a coincidence, not a word.
    if (hits.length === 0 || hits.length < chars.length / 2) return null;
    return { start: hits[0]!.start, end: hits.at(-1)!.end };
  });

  return tokens.map((token, i) => {
    const hit = known[i];
    if (hit) return { ...token, ...hit };
    let before = i - 1;
    while (before >= 0 && !known[before]) before--;
    let after = i + 1;
    while (after < known.length && !known[after]) after++;
    const from = known[before]?.end ?? 0;
    const to = known[after]?.start ?? duration;
    const slots = after - before - 1;
    const slot = (to - from) / Math.max(1, slots);
    const start = from + (i - before - 1) * slot;
    return { ...token, start, end: start + slot };
  });
};

/** For engines that return audio only: weight words by length and punctuation. */
export const estimateTokens = (
  tokens: ScriptToken[],
  duration: number,
): TimedToken[] => {
  const weights = tokens.map(({ spoken }) => {
    const letters = normalise(spoken).length + 1.6;
    const rest = /[.?!]$/.test(spoken) ? 5 : /[,:;]$/.test(spoken) ? 2.6 : 0;
    return { letters, rest };
  });
  const total = weights.reduce((sum, w) => sum + w.letters + w.rest, 0);
  const lastRest = weights.at(-1)?.rest ?? 0;
  const unit = duration / (total - lastRest);
  let at = 0;
  return tokens.map((token, i) => {
    const { letters, rest } = weights[i]!;
    const start = at;
    const end = start + letters * unit;
    at = end + rest * unit;
    return { ...token, start, end };
  });
};
