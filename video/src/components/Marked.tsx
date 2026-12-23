import type { ReactNode } from "react";
import { color, tones, type Tone } from "../theme";
import { ease, ramp } from "./motion";

/** Highlighter pen: marks a phrase inside a quote as it is read out. */
export const Marked: React.FC<{
  t: number;
  at: number;
  tone?: Tone;
  /** Colour of the text before the marker gets there. */
  ink?: string;
  children: ReactNode;
}> = ({ t, at, tone = "machine", ink = color.text, children }) => {
  const drawn = ramp(t, [at, at + 14], [0, 100], ease.out);
  const fill = tones[tone].main;
  return (
    <span
      style={{
        backgroundImage: `linear-gradient(${fill}, ${fill})`,
        backgroundRepeat: "no-repeat",
        backgroundSize: `${drawn}% 100%`,
        color: drawn > 45 ? color.bg : ink,
        borderRadius: 8,
        padding: "0 9px",
        boxDecorationBreak: "clone",
        WebkitBoxDecorationBreak: "clone",
      }}
    >
      {children}
    </span>
  );
};
