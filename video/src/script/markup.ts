/**
 * Parser for the narration markup used in videoScript.ts.
 *
 *   *word*          emphasis
 *   {spoken|shown}  say one thing, caption another
 *
 * Shared by the audio pipeline (which needs the spoken text) and by the captions
 * (which need the shown text), so the two can never disagree.
 */
export type ScriptToken = {
  /** What the captions show. */
  text: string;
  /** What the voice says for this token. Empty when a neighbour carries it. */
  spoken: string;
  emphasis: boolean;
};

const SEGMENT = /\{([^|{}]+)\|([^{}]+)\}([^\s{]*)|(\S+)/g;

const readEmphasis = (raw: string): { text: string; emphasis: boolean } => {
  const emphasis = raw.includes("*");
  return { text: raw.replaceAll("*", ""), emphasis };
};

export const parseMarkup = (source: string): ScriptToken[] => {
  const tokens: ScriptToken[] = [];
  for (const match of source.matchAll(SEGMENT)) {
    const [, spoken, shown, trailing = "", plain] = match;
    if (plain !== undefined) {
      const { text, emphasis } = readEmphasis(plain);
      tokens.push({ text, spoken: text, emphasis });
      continue;
    }
    const shownWords = `${shown}${trailing}`.split(/\s+/).filter(Boolean);
    const spokenWords = `${spoken}${trailing}`.split(/\s+/).filter(Boolean);
    // Spread the spoken words over the shown ones so each gets its own timing.
    shownWords.forEach((word, i) => {
      const from = Math.floor((i * spokenWords.length) / shownWords.length);
      const to = Math.floor(((i + 1) * spokenWords.length) / shownWords.length);
      const { text, emphasis } = readEmphasis(word);
      tokens.push({
        text,
        spoken: spokenWords.slice(from, to).join(" "),
        emphasis,
      });
    });
  }
  return tokens;
};

/** Plain text for the voice. */
export const toSpoken = (source: string): string =>
  parseMarkup(source)
    .map((token) => token.spoken)
    .filter(Boolean)
    .join(" ");

/** Plain text for readers. */
export const toShown = (source: string): string =>
  parseMarkup(source)
    .map((token) => token.text)
    .join(" ");

export const countSpokenWords = (source: string): number =>
  toSpoken(source).split(/\s+/).filter(Boolean).length;
