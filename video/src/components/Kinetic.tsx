import type { CSSProperties, ReactNode } from "react";
import { beatTiming } from "../script/timeline";
import { color, font, tones, type Tone } from "../theme";
import { useBeat } from "./clock";
import { ease, enter, ramp } from "./motion";

export const headline: CSSProperties = {
  fontFamily: font.sans,
  fontWeight: 850,
  letterSpacing: "-0.035em",
  lineHeight: 1.02,
  color: color.text,
};

/**
 * Words that land exactly when they are spoken. Takes a slice of a beat, so a
 * line can be broken by hand: <Spoken beat="h1" words={[0, 7]} />.
 */
export const Spoken: React.FC<{
  beat: string;
  words?: readonly [number, number];
  size?: number;
  tone?: Tone;
  align?: "left" | "center";
  style?: CSSProperties;
}> = ({ beat: id, words = [0, Infinity], size = 130, tone = "machine", align = "center", style }) => {
  const { t } = useBeat(id);
  const slice = beatTiming(id).words.slice(words[0], words[1]);
  return (
    <div
      style={{
        ...headline,
        fontSize: size,
        display: "flex",
        flexWrap: "wrap",
        gap: `${size * 0.04}px ${size * 0.25}px`,
        justifyContent: align === "center" ? "center" : "flex-start",
        ...style,
      }}
    >
      {slice.map((word, i) => {
        const land = enter(t, Math.round(word.start * 30) - 3, word.emphasis ? "slam" : "snappy");
        return (
          <span
            key={i}
            style={{
              display: "inline-block",
              color: word.emphasis ? tones[tone].main : undefined,
              opacity: Math.min(1, land * 1.6),
              transform: `translateY(${(1 - land) * size * 0.42}px) scale(${
                word.emphasis ? 1.35 - 0.35 * land : 1
              }) rotate(${(1 - land) * (i % 2 ? 3 : -3)}deg)`,
            }}
          >
            {i === slice.length - 1 ? word.text.replace(/[,;:]$/, "") : word.text}
          </span>
        );
      })}
    </div>
  );
};

/** A heading that is not read out word for word, revealed at frame `at` of `t`. */
export const Slam: React.FC<{
  t: number;
  at?: number;
  size?: number;
  tone?: Tone | "white";
  style?: CSSProperties;
  children: ReactNode;
}> = ({ t, at = 0, size = 120, tone = "white", style, children }) => {
  const land = enter(t, at, "slam");
  return (
    <div
      style={{
        ...headline,
        fontSize: size,
        color: tone === "white" ? color.text : tones[tone].main,
        opacity: ramp(t, [at, at + 4]),
        transform: `scale(${1.45 - 0.45 * land})`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

/** Strikes its children through at frame `at`. */
export const Strike: React.FC<{ t: number; at: number; tone?: Tone | "white"; children: ReactNode }> = ({
  t,
  at,
  tone = "neutral",
  children,
}) => {
  const drawn = ramp(t, [at, at + 9], [0, 1], ease.out);
  return (
    <span style={{ position: "relative", display: "inline-block" }}>
      <span style={{ display: "inline-block", opacity: 1 - 0.5 * drawn }}>{children}</span>
      <span
        style={{
          position: "absolute",
          left: "-3%",
          top: "50%",
          width: `${106 * drawn}%`,
          height: "0.1em",
          borderRadius: "0.05em",
          background: tone === "white" ? color.text : tones[tone].main,
          transform: "rotate(-1.1deg)",
          transformOrigin: "0 50%",
        }}
      />
    </span>
  );
};

/** Small all-purpose label in the mono face. */
export const Label: React.FC<{ tone?: Tone | "white"; size?: number; style?: CSSProperties; children: ReactNode }> = ({
  tone = "neutral",
  size = 30,
  style,
  children,
}) => (
  <div
    style={{
      fontFamily: font.mono,
      fontWeight: 600,
      fontSize: size,
      letterSpacing: "0.02em",
      color: tone === "white" ? color.text : tones[tone].main,
      whiteSpace: "nowrap",
      ...style,
    }}
  >
    {children}
  </div>
);
