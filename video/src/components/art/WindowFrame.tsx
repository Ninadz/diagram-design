import { useId, type ReactNode } from "react";
import { color, tones, type Tone } from "../../theme";
import { clamp01 } from "../motion";

/**
 * The four-pane window on its own, centred on x, y. Children are drawn behind
 * the glazing bars with the origin at the centre of the window sill.
 */
export const WindowFrame: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  /** Colour of the light inside. */
  tone?: Tone;
  /** Colour of the frame while the light is off. */
  frameTone?: Tone;
  lit?: number;
  /** 0 to 1, draws the frame as a single line. */
  draw?: number;
  opacity?: number;
  /** Puts the children in front of the glazing bars, so nothing crosses a face. */
  open?: boolean;
  children?: ReactNode;
}> = ({ x, y, w, h, tone = "human", frameTone = tone, lit = 0, draw = 1, opacity, open, children }) => {
  const id = `win${useId().replace(/\W/g, "")}`;
  const light = clamp01(lit);
  const { main } = tones[tone];
  const bar = Math.max(8, w * 0.026);
  const ink = light > 0.35 ? (tone === "human" ? "#FFE3A8" : "#C9EEFF") : tones[frameTone].main;
  const outline = clamp01(draw * 1.7);
  const cross = clamp01(draw * 1.7 - 0.7);
  const inside = (
    <g clipPath={`url(#${id}clip)`}>
      <g transform={`translate(0,${h / 2})`}>{children}</g>
    </g>
  );
  return (
    <g transform={`translate(${x},${y})`} opacity={opacity}>
      <defs>
        <radialGradient id={`${id}glow`}>
          <stop offset="0" stopColor={main} stopOpacity={0.55} />
          <stop offset="1" stopColor={main} stopOpacity={0} />
        </radialGradient>
        <linearGradient id={`${id}pane`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={main} />
          <stop offset="1" stopColor={main} stopOpacity={0.62} />
        </linearGradient>
        <clipPath id={`${id}clip`}>
          <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={14} />
        </clipPath>
      </defs>
      <ellipse rx={w * 1.35} ry={h * 1.25} fill={`url(#${id}glow)`} opacity={light} />
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={14} fill={color.bgDeep} opacity={outline} />
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={14} fill={`url(#${id}pane)`} opacity={light} />
      {open ? null : inside}
      <path d={`M0 ${-h / 2}V${h / 2}M${-w / 2} 0H${w / 2}`} pathLength={2} stroke={light > 0.35 ? color.bg : ink} strokeWidth={bar * 0.8} strokeDasharray={cross < 1 ? `${cross} 2` : undefined} opacity={cross > 0 ? (light > 0.35 ? 0.72 : 1) : 0} />
      {open ? inside : null}
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={14} pathLength={1} fill="none" stroke={ink} strokeWidth={bar} strokeDasharray={outline < 1 ? `${outline} 2` : undefined} opacity={outline > 0 ? 1 : 0} />
    </g>
  );
};
