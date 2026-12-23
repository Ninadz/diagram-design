import { useId } from "react";
import { random } from "remotion";
import { color, font } from "../../theme";
import { times } from "../motion";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
/** Frames each flap takes to fall. */
const STEP = 2.5;
const GAP = 8;

export type FlapChange = {
  /** Frame at which the first cell starts to riffle. */
  at: number;
  text: string;
  ink: string;
};

const centred = (text: string, cells: number) =>
  text.padStart(text.length + Math.floor((cells - text.length) / 2)).padEnd(cells);

type Cell = { above: string; below: string; turn: number; ink: string };

/** What one cell shows at frame `t`: the letter behind, the letter in front, and how far it fell. */
const cellAt = (t: number, index: number, cells: number, changes: FlapChange[]): Cell => {
  let letter = " ";
  let ink: string = color.text;
  for (const change of changes) {
    const start = change.at + index * 1.2;
    if (t < start) break;
    const goal = centred(change.text, cells)[index]!;
    ink = change.ink;
    if (goal === letter) continue;
    const riffle = times(3 + (index % 3), (n) => LETTERS[Math.floor(random(`${change.text}${index}${n}`) * 26)]!);
    const run = [letter, ...riffle, goal];
    const fallen = (t - start) / STEP;
    const n = Math.floor(fallen);
    if (n < run.length - 1) return { above: run[n + 1]!, below: run[n]!, turn: fallen - n, ink };
    letter = goal;
  }
  return { above: letter, below: letter, turn: 0, ink };
};

/** Departures-board sign. Centred on x, y. */
export const SplitFlap: React.FC<{
  x: number;
  y: number;
  t: number;
  cells: number;
  changes: FlapChange[];
  w?: number;
  h?: number;
}> = ({ x, y, t, cells, changes, w = 112, h = 150 }) => {
  const id = `flap${useId().replace(/\W/g, "")}`;
  const width = cells * w + (cells - 1) * GAP;
  const letter = (text: string, ink: string) => (
    <text y={h * 0.27} textAnchor="middle" fontFamily={font.sans} fontWeight={850} fontSize={h * 0.76} fill={ink}>
      {text}
    </text>
  );
  const half = (side: "top" | "bottom", text: string, ink: string) => (
    <g clipPath={`url(#${id}${side})`}>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={12} fill={side === "top" ? "#1D2A45" : "#17223A"} />
      {letter(text, ink)}
    </g>
  );
  return (
    <g transform={`translate(${x},${y})`}>
      <defs>
        <clipPath id={`${id}top`}><rect x={-w / 2} y={-h / 2} width={w} height={h / 2 - 1.5} /></clipPath>
        <clipPath id={`${id}bottom`}><rect x={-w / 2} y={1.5} width={w} height={h / 2} /></clipPath>
      </defs>
      <rect x={-width / 2 - 22} y={-h / 2 - 20} width={width + 44} height={h + 40} rx={26} fill={color.bgDeep} stroke={color.line} strokeWidth={5} />
      {times(cells, (i) => {
        const { above, below, turn, ink } = cellAt(t, i, cells, changes);
        return (
          <g key={i} transform={`translate(${(i - (cells - 1) / 2) * (w + GAP)},0)`}>
            {half("top", above, ink)}
            {half("bottom", below, ink)}
            {turn > 0 && turn < 0.5 ? <g transform={`scale(1,${1 - 2 * turn})`}>{half("top", below, ink)}</g> : null}
            {turn >= 0.5 ? <g transform={`scale(1,${2 * turn - 1})`}>{half("bottom", above, ink)}</g> : null}
          </g>
        );
      })}
    </g>
  );
};
