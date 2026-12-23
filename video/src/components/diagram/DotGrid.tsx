import { color, tones, type Tone } from "../../theme";
import { clamp01, lerp, times } from "../motion";
import { random } from "remotion";

/** Order in which dots light up: scattered, but the same on every render. */
export const scatteredOrder = (count: number, seed: string): number[] => {
  const order = times(count, (i) => i).sort((a, b) => random(`${seed}${a}`) - random(`${seed}${b}`));
  const rank: number[] = [];
  order.forEach((index, position) => (rank[index] = position));
  return rank;
};

/**
 * A true count: every dot is one unit, and exactly `lit` of `count` are lit when
 * `progress` reaches 1. `rank` decides who lights up first.
 */
export const DotGrid: React.FC<{
  x: number;
  y: number;
  count: number;
  columns: number;
  gap: number;
  radius: number;
  lit: number;
  progress: number;
  tone?: Tone;
  rank?: number[];
  shape?: "circle" | "square" | "tall";
  /** Opacity of the dots that are not lit. */
  rest?: number;
  appear?: number;
}> = ({
  x,
  y,
  count,
  columns,
  gap,
  radius,
  lit,
  progress,
  tone = "machine",
  rank,
  shape = "circle",
  rest = 1,
  appear = 1,
}) => {
  const rows = Math.ceil(count / columns);
  const left = x - ((columns - 1) * gap) / 2;
  const top = y - ((rows - 1) * gap * (shape === "tall" ? 1.55 : 1)) / 2;
  return (
    <g>
      {times(count, (i) => {
        const place = rank ? rank[i]! : i;
        const on = place < lit ? clamp01(progress * (lit + 6) - place) : 0;
        const shown = clamp01(appear * (count * 0.25 + 10) * 4 - i) * (shape === "circle" ? 1 : 1);
        const cx = left + (i % columns) * gap;
        const cy = top + Math.floor(i / columns) * gap * (shape === "tall" ? 1.55 : 1);
        const pulse = 1 + 0.5 * Math.sin(Math.PI * on);
        const r = radius * lerp(0.2, 1, shown) * pulse;
        const fill = on > 0.02 ? tones[tone].main : color.line;
        const opacity = shown * lerp(rest, 1, on);
        return shape === "circle" ? (
          <circle key={i} cx={cx} cy={cy} r={r} fill={fill} opacity={opacity} />
        ) : (
          <rect
            key={i}
            x={cx - r}
            y={cy - r * (shape === "tall" ? 1.6 : 1)}
            width={r * 2}
            height={r * (shape === "tall" ? 3.2 : 2)}
            rx={r * 0.32}
            fill={fill}
            opacity={opacity}
          />
        );
      })}
    </g>
  );
};
