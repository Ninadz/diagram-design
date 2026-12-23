import { color } from "../../theme";
import { between, times } from "../motion";

export type Pose = "walk" | "run" | "stand" | "wave";
type Prop = "shovel" | "briefcase" | "calendar" | "bag" | "phone";
type Point = readonly [number, number];

const joint = ([x, y]: Point, length: number, angle: number): Point => [
  x + Math.sin(angle) * length,
  y + Math.cos(angle) * length,
];

const line = (...points: Point[]) =>
  `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`;

const GAIT = {
  walk: { stride: 0.46, knee: 0.85, lean: 0.05, swing: 0.42, elbow: 0.35, bob: 1.6 },
  run: { stride: 0.95, knee: 1.75, lean: 0.24, swing: 0.95, elbow: 1.65, bob: 5 },
} as const;

/** Joint positions for one moment of a walk or run cycle, at a height of 100. */
const stride = (gait: "walk" | "run", phase: number) => {
  const g = GAIT[gait];
  const lift = Math.abs(Math.cos(phase)) * g.bob;
  const hip: Point = [0, -46 - lift];
  const shoulder = joint(hip, 27, Math.PI - g.lean);
  const head = joint(shoulder, 17, Math.PI - g.lean * 0.7);
  const leg = (offset: number) => {
    const thigh = Math.sin(phase + offset) * g.stride + g.lean * 0.5;
    const knee = joint(hip, 23, thigh);
    const bend = Math.max(0, Math.cos(phase + offset)) * g.knee + 0.08;
    return line(hip, knee, joint(knee, 23, thigh - bend));
  };
  const arm = (offset: number) => {
    const upper = Math.sin(phase + offset) * g.swing;
    const elbow = joint(shoulder, 15, upper);
    const hand = joint(elbow, 14, upper + g.elbow);
    return { path: line(shoulder, elbow, hand), hand };
  };
  return {
    head,
    torso: line(joint(shoulder, 3, 0), joint(hip, 4, Math.PI)),
    legs: [leg(Math.PI), leg(0)],
    arms: [arm(0), arm(Math.PI)],
  };
};

const still = (phase: number, waving: boolean) => {
  const shoulderLeft: Point = [-6, -72];
  const shoulderRight: Point = [6, -72];
  const elbow = waving ? joint(shoulderRight, 15, 1.9) : joint(shoulderRight, 15, 0.16);
  const hand = waving
    ? joint(elbow, 15, Math.PI - 0.15 + Math.sin(phase) * 0.45)
    : joint(elbow, 14, 0.05);
  const left = joint(shoulderLeft, 15, -0.16);
  return {
    head: [0, -91] as Point,
    torso: line([0, -71], [0, -52]),
    legs: [line([-3.5, -46], [-5, -4]), line([3.5, -46], [5, -4])],
    arms: [
      { path: line(shoulderLeft, left, joint(left, 14, -0.05)), hand: left },
      { path: line(shoulderRight, elbow, hand), hand },
    ],
  };
};

const Held: React.FC<{ prop: Prop; at: Point; ink: string }> = ({ prop, at: [x, y], ink }) => {
  switch (prop) {
    case "shovel":
      return (
        <g transform={`translate(${x},${y}) rotate(-52)`}>
          <path d="M-20 0H34" stroke={ink} strokeWidth={3.4} strokeLinecap="round" />
          <path d="M33 -7H43Q54 -6 54 0Q54 6 43 7H33Z" fill={ink} />
        </g>
      );
    case "briefcase":
      return (
        <g transform={`translate(${x - 13},${y})`}>
          <path d="M9 1V-4H18V1" stroke={ink} strokeWidth={2.6} fill="none" />
          <rect width={27} height={19} rx={3} fill={ink} />
          <path d="M0 9H27" stroke={color.bg} strokeWidth={2} />
        </g>
      );
    case "calendar":
      return (
        <g transform={`translate(${x - 11},${y - 6})`}>
          <rect width={23} height={23} rx={3} fill={ink} />
          <path d="M0 8H23M6 14H9M14 14H17M6 19H9" stroke={color.bg} strokeWidth={2.4} />
        </g>
      );
    case "bag":
      return (
        <g transform={`translate(${x - 10},${y})`}>
          <path d="M5 2Q5 -8 10 -8Q15 -8 15 2" stroke={ink} strokeWidth={2.4} fill="none" />
          <path d="M0 0H20L22 23H-2Z" fill={ink} />
        </g>
      );
    case "phone":
      return <rect x={x - 3} y={y - 12} width={8} height={14} rx={2} fill={ink} />;
  }
};

/** A pictogram person. `x`, `y` are the feet, `h` the height, `phase` the gait. */
export const Figure: React.FC<{
  x: number;
  y: number;
  h: number;
  pose?: Pose;
  phase?: number;
  tint?: string;
  flip?: boolean;
  prop?: Prop;
  propTint?: string;
  opacity?: number;
  /** Draws a hollow, dashed person: somebody who is not really there. */
  hollow?: boolean;
}> = ({
  x,
  y,
  h,
  pose = "stand",
  phase = 0,
  tint = color.muted,
  flip,
  prop,
  propTint,
  opacity,
  hollow,
}) => {
  const moving = pose === "walk" || pose === "run";
  const body = moving ? stride(pose, phase) : still(phase, pose === "wave");
  const [far, near] = body.arms;
  const scale = h / 100;
  if (hollow) {
    return (
      <g transform={`translate(${x},${y}) scale(${flip ? -scale : scale},${scale})`} opacity={opacity}>
        <g fill="none" stroke={tint} strokeWidth={2.6} strokeDasharray="5 5">
          <circle cx={0} cy={-88} r={10} />
          <path d="M-14 0V-52Q-14 -73 0 -73Q14 -73 14 -52V0" />
        </g>
      </g>
    );
  }
  return (
    <g
      transform={`translate(${x},${y}) scale(${flip ? -scale : scale},${scale})`}
      opacity={opacity}
      stroke={tint}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g opacity={0.62}>
        <path d={far!.path} strokeWidth={6.4} />
        <path d={body.legs[0]} strokeWidth={8.6} />
      </g>
      <path d={body.legs[1]} strokeWidth={8.6} />
      <path d={body.torso} strokeWidth={18} />
      <circle cx={body.head[0]} cy={body.head[1]} r={9} fill={tint} stroke="none" />
      <path d={near!.path} strokeWidth={6.4} stroke={tint} />
      {prop ? <Held prop={prop} at={near!.hand} ink={propTint ?? color.text} /> : null}
    </g>
  );
};

/** Head and shoulders, for places too small for a whole figure. */
export const Bust: React.FC<{
  x: number;
  y: number;
  size: number;
  tint?: string;
  hollow?: boolean;
  opacity?: number;
}> = ({ x, y, size, tint = color.muted, hollow, opacity }) => {
  const style = hollow
    ? { fill: "none", stroke: tint, strokeWidth: 4.5, strokeDasharray: "8 7" }
    : { fill: tint };
  return (
    <g transform={`translate(${x},${y}) scale(${size / 100})`} opacity={opacity} {...style}>
      <circle cy={-66} r={25} />
      <path d="M-46 0V-6Q-46 -34 -18 -34H18Q46 -34 46 -6V0Z" />
    </g>
  );
};

export type Runner = { lane: number; offset: number; speed: number; phase: number; shade: number };

/** Seeded people for a crowd, so the same ones come back on every render. */
export const crowd = (count: number, seed: string): Runner[] =>
  times(count, (i) => ({
    lane: between(`${seed}l${i}`, 0, 1),
    offset: between(`${seed}o${i}`, 0, 1),
    speed: between(`${seed}s${i}`, 0.8, 1.25),
    phase: between(`${seed}p${i}`, 0, Math.PI * 2),
    shade: between(`${seed}c${i}`, 0, 1),
  })).sort((a, b) => a.lane - b.lane);

const SHADES = ["#4B5E80", "#6B7F9F", "#8EA0BB", "#B4C1D4"];
export const shadeOf = (value: number) => SHADES[Math.floor(value * SHADES.length)] ?? SHADES[0]!;

/** People streaming past in one direction. `travel` is pixels covered so far. */
export const Stampede: React.FC<{
  people: Runner[];
  travel: number;
  phase: number;
  pose?: "walk" | "run";
  /** Feet of the back row and the front row. */
  ground: readonly [number, number];
  height: readonly [number, number];
  width?: number;
  prop?: Prop;
  propTint?: string;
  tint?: (person: Runner, index: number) => string;
}> = ({
  people,
  travel,
  phase,
  pose = "run",
  ground,
  height,
  width = 2300,
  prop,
  propTint,
  tint = (person) => shadeOf(person.shade),
}) => (
  <>
    {people.map((person, i) => {
      const depth = 0.72 + person.lane * 0.28;
      const x = ((person.offset * width + travel * person.speed * depth) % width) - 190;
      return (
        <Figure
          key={i}
          x={x < -190 ? x + width : x}
          y={ground[0] + (ground[1] - ground[0]) * person.lane}
          h={height[0] + (height[1] - height[0]) * person.lane}
          pose={pose}
          phase={phase * person.speed + person.phase}
          tint={tint(person, i)}
          prop={prop}
          propTint={propTint}
        />
      );
    })}
  </>
);
