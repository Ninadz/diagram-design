import { useId, type ReactNode } from "react";
import { color, HEIGHT, tones, WIDTH, type Tone } from "../../theme";
import { between, clamp01, times } from "../motion";
import { Figure, shadeOf } from "./Figure";

const FOCAL = 900;
const HALF_STREET = 760;
const EYE = 210;
const LENGTH = 620;
const NEAR = 260;

type Vec = readonly [x: number, y: number, z: number];

export type Lamp = { tone: Tone; lit: number };

/** The building that closes the street, square on to the viewer. */
const EndWall: React.FC<{
  tone: Tone;
  lit: number;
  inside?: ReactNode;
  k: number;
  horizon: number;
}> = ({ tone, lit, inside, k, horizon }) => {
  const id = `end${useId().replace(/\W/g, "")}`;
  const { main, deep } = tones[tone];
  const light = clamp01(lit);
  return (
    <g transform={`translate(${WIDTH / 2},${horizon + EYE * k}) scale(${k})`}>
      <defs>
        <radialGradient id={`${id}glow`}>
          <stop offset="0" stopColor={main} stopOpacity={0.62} />
          <stop offset="1" stopColor={main} stopOpacity={0} />
        </radialGradient>
        <linearGradient id={`${id}pane`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={main} />
          <stop offset="1" stopColor={main} stopOpacity={0.7} />
        </linearGradient>
        <clipPath id={`${id}clip`}><rect x={-290} y={-400} width={580} height={350} rx={10} /></clipPath>
      </defs>
      <rect x={-HALF_STREET} y={-690} width={HALF_STREET * 2} height={690} fill="#17223C" />
      <rect x={-HALF_STREET} y={-700} width={HALF_STREET * 2} height={26} fill="#2B3A58" />
      <ellipse cy={-225} rx={760} ry={520} fill={`url(#${id}glow)`} opacity={light} />
      <ellipse cy={20} rx={620} ry={90} fill={`url(#${id}glow)`} opacity={light} />
      <rect x={-290} y={-400} width={580} height={350} rx={10} fill={deep} />
      <rect x={-290} y={-400} width={580} height={350} rx={10} fill={`url(#${id}pane)`} opacity={light} />
      <g clipPath={`url(#${id}clip)`} transform="translate(0,0)">{inside}</g>
      <path d="M0 -400V-50M-290 -225H290" stroke={color.bg} strokeWidth={13} opacity={0.75} />
      <rect x={-290} y={-400} width={580} height={350} rx={10} fill="none" stroke={light > 0.3 ? "#FFE3A8" : color.line} strokeWidth={13} />
    </g>
  );
};

/**
 * The busiest street in the world, seen from the middle of the road in one-point
 * perspective. `dolly` moves the viewer forward for ever.
 */
export const Avenue: React.FC<{
  dolly?: number;
  frame: number;
  /** Tone and light of the shop with this index on the left (-1) or right (1). */
  shop: (index: number, side: 1 | -1) => Lamp;
  people?: number;
  /** 0 freezes everybody mid-stride. */
  peopleMoving?: number;
  gait?: "walk" | "run";
  /** Height of the horizon on screen. */
  horizon?: number;
  depth?: number;
  /** Closes the street with a building, this far from where the dolly began. */
  end?: { distance: number; tone: Tone; lit: number; inside?: ReactNode };
}> = ({
  dolly = 0,
  frame,
  shop,
  people = 0,
  peopleMoving = 1,
  gait = "walk",
  horizon = 560,
  depth = 11,
  end: endWall,
}) => {
  const id = `ave${useId().replace(/\W/g, "")}`;
  const cx = WIDTH / 2;
  const project = ([x, y, z]: Vec): string => {
    const k = FOCAL / Math.max(z, 40);
    return `${(cx + x * k).toFixed(1)},${(horizon - (y - EYE) * k).toFixed(1)}`;
  };
  const quad = (...corners: Vec[]) => corners.map(project).join(" ");
  const first = Math.floor(dolly / LENGTH);
  const shift = dolly - first * LENGTH;
  const far = depth * LENGTH;
  const fade = (z: number) => clamp01(1.12 - z / far);
  const endZ = endWall ? NEAR + endWall.distance - dolly : Infinity;

  return (
    <svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} style={{ position: "absolute", overflow: "visible" }}>
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#070C1A" />
          <stop offset="1" stopColor="#1C2C4C" />
        </linearGradient>
        <linearGradient id={`${id}road`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#16223B" />
          <stop offset="1" stopColor="#0A1122" />
        </linearGradient>
      </defs>
      <rect x={-400} y={-400} width={WIDTH + 800} height={horizon + 400} fill={`url(#${id}sky)`} />
      <rect x={-400} y={horizon} width={WIDTH + 800} height={HEIGHT - horizon + 400} fill={`url(#${id}road)`} />
      {endWall ? <EndWall {...endWall} k={FOCAL / Math.max(endZ, 60)} horizon={horizon} /> : null}
      {times(14, (i) => {
        const z = NEAR + i * 480 - (dolly % 480);
        if (z + 190 > endZ) return null;
        return (
          <polygon
            key={i}
            points={quad([-9, 0, z], [9, 0, z], [9, 0, z + 190], [-9, 0, z + 190])}
            fill="#5B6D8D"
            opacity={fade(z) * 0.6}
          />
        );
      })}
      {times(depth, (i) => depth - 1 - i).map((i) => {
        const z = NEAR - LENGTH + i * LENGTH - shift + LENGTH;
        const end = z + LENGTH - 26;
        if (end > endZ) return null;
        const visible = fade(z);
        return ([-1, 1] as const).map((side) => {
          const x = side * HALF_STREET;
          const { tone, lit } = shop(first + i, side);
          const { main, dim } = tones[tone];
          const wall = (z0: number, z1: number, y0: number, y1: number) =>
            quad([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]);
          const light = clamp01(lit);
          return (
            <g key={`${i}${side}`} opacity={visible}>
              <polygon points={wall(z, end, 0, 640)} fill={side < 0 ? "#15203A" : "#131D35"} />
              <polygon points={wall(z, end, 626, 650)} fill="#2B3A58" />
              {times(3, (w) => {
                const w0 = z + 70 + w * 175;
                return (
                  <polygon
                    key={w}
                    points={wall(w0, w0 + 90, 470, 590)}
                    fill={main}
                    opacity={0.08 + 0.32 * light * between(`${first + i}${side}${w}`, 0.1, 1)}
                  />
                );
              })}
              <polygon points={wall(z + 40, end - 40, 368, 432)} fill={color.bgDeep} stroke={main} strokeOpacity={0.25 + 0.6 * light} strokeWidth={2} />
              <polygon points={wall(z + 40, z + 390, 62, 292)} fill={color.bgDeep} />
              <polygon points={wall(z + 40, z + 390, 62, 292)} fill={main} opacity={0.06 + 0.84 * light} />
              <polygon points={wall(z + 210, z + 217, 62, 292)} fill={color.bg} opacity={0.7} />
              <polygon points={wall(z + 440, z + 560, 0, 284)} fill={dim} opacity={0.45 + 0.5 * light} />
              <polygon
                points={quad([x, 352, z + 24], [x, 352, end - 24], [x - side * 120, 300, end - 24], [x - side * 120, 300, z + 24])}
                fill={light > 0.4 ? main : dim}
                opacity={0.35 + 0.6 * light}
              />
              <polygon
                points={quad([x, 0, z + 30], [x, 0, z + 400], [x - side * 420, 0, z + 430], [x - side * 420, 0, z])}
                fill={main}
                opacity={0.13 * light}
              />
              <polygon points={quad([x, 0, z], [x, 0, z + LENGTH], [x - side * 150, 0, z + LENGTH], [x - side * 150, 0, z])} fill="#22304D" opacity={0.55} />
            </g>
          );
        });
      })}
      {times(people, (i) => {
        const towards = i % 2 === 0;
        const pace = between(`pace${i}`, 5, 9) * (towards ? -1 : 1);
        const span = far * 0.82;
        const raw = between(`z${i}`, 0, span) + frame * pace * peopleMoving - dolly;
        const z = NEAR + 150 + (((raw % span) + span) % span);
        const side = i % 4 < 2 ? -1 : 1;
        return { i, z, x: side * between(`x${i}`, 250, 700), towards };
      })
        .filter(({ z }) => z < endZ - 120)
        .sort((a, b) => b.z - a.z)
        .map(({ i, z, x, towards }) => {
          const k = FOCAL / z;
          return (
            <Figure
              key={i}
              x={cx + x * k}
              y={horizon + EYE * k}
              h={196 * k}
              pose={gait}
              phase={frame * 0.2 * peopleMoving + i * 1.7}
              flip={towards !== x > 0}
              tint={shadeOf(between(`shade${i}`, 0, 1))}
              opacity={fade(z) * clamp01((z - NEAR - 150) / 260)}
            />
          );
        })}
    </svg>
  );
};
