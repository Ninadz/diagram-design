import { color, tones } from "../../theme";
import { clamp01, times } from "../motion";

/** Size of the drawing at scale 1. */
export const MACHINE = { w: 900, h: 560 } as const;

/** Turns a point of the drawing into a point on the stage. */
export const onMachine = (
  machine: { x: number; y: number; scale: number },
  point: { x: number; y: number },
) => ({
  x: machine.x + (point.x - MACHINE.w / 2) * machine.scale,
  y: machine.y + (point.y - MACHINE.h / 2) * machine.scale,
});

/** Where ideas go in, where posts drop onto the belt, and where the belt ends. */
export const MOUTH = { x: 210, y: 22 } as const;
export const CHUTE = { x: 676, y: 400 } as const;
export const BELT_END = { x: 880, y: 400 } as const;

const gear = (cx: number, cy: number, r: number, teeth: number): string => {
  const points = times(teeth * 4, (i) => {
    const angle = ((i + 0.5) / (teeth * 4)) * Math.PI * 2;
    const reach = i % 4 < 2 ? r : r * 0.77;
    return `${(cx + Math.cos(angle) * reach).toFixed(1)} ${(cy + Math.sin(angle) * reach).toFixed(1)}`;
  });
  return `M${points.join("L")}Z`;
};

const BIG_GEAR = gear(0, 0, 70, 10);
const SMALL_GEAR = gear(0, 0, 42, 7);

/** A belt whose top edge visibly moves. Positive `travel` runs to the right. */
export const Conveyor: React.FC<{ x: number; y: number; w: number; h?: number; travel: number }> = ({
  x,
  y,
  w,
  h = 44,
  travel,
}) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={color.panelHigh} />
    {times(Math.floor((w - h) / 66) + 1, (i) => (
      <circle key={i} cx={x + h / 2 + i * 66} cy={y + h / 2} r={h * 0.21} fill={color.line} />
    ))}
    <rect x={x} y={y} width={w} height={h} rx={h / 2} fill="none" stroke={color.machineDim} strokeWidth={6} />
    <path
      d={`M${x + h / 2} ${y}H${x + w - h / 2}`}
      stroke={color.machine}
      strokeWidth={7}
      strokeDasharray="34 26"
      strokeDashoffset={-travel}
    />
  </g>
);

const Part: React.FC<{
  d: string;
  /** 0 to 1: where in the drawing this line comes. */
  order: number;
  draw: number;
  solid: number;
  fill?: string;
  width?: number;
}> = ({ d, order, draw, solid, fill, width = 7 }) => {
  const drawn = clamp01(draw * 2 - order);
  if (drawn <= 0) return null;
  return (
    <>
      {fill && solid > 0 ? <path d={d} fill={fill} opacity={solid} /> : null}
      <path
        d={d}
        pathLength={1}
        fill="none"
        stroke={color.machine}
        strokeWidth={width}
        strokeLinejoin="round"
        strokeDasharray={drawn < 1 ? `${drawn} 2` : undefined}
      />
    </>
  );
};

/** The content machine: hopper, gears, screen, chute and belt. Centred on x, y. */
export const Machine: React.FC<{
  x: number;
  y: number;
  scale?: number;
  /** How far the gears have turned, in degrees. */
  turn?: number;
  /** 0 to 1, draws the outline like a blueprint. */
  draw?: number;
  /** 0 is a blueprint, 1 is the real thing. */
  solid?: number;
  opacity?: number;
}> = ({ x, y, scale = 1, turn = 0, draw = 1, solid = 1, opacity }) => {
  const { main, dim, deep } = tones.machine;
  const part = { draw, solid };
  const running = turn > 0 && solid > 0.5;
  const rumble = running ? Math.sin(turn / 11) * 1.8 : 0;
  return (
    <g transform={`translate(${x},${y}) scale(${scale}) translate(${-MACHINE.w / 2},${-MACHINE.h / 2})`} opacity={opacity}>
      <Part {...part} order={0.86} d="M120 450V526M88 526H152M520 450V526M488 526H552" width={12} />
      {draw >= 0.95 ? (
        <g opacity={solid}>
          <Conveyor x={620} y={418} w={280} travel={turn * 1.5} />
        </g>
      ) : null}
      {solid < 1 ? <Part {...part} order={0.95} d="M642 418H878A22 22 0 0 1 878 462H642A22 22 0 0 1 642 418Z" /> : null}
      <Part {...part} order={0.8} d="M596 306H690Q724 306 724 340V396H634V372Q634 366 628 366H596Z" fill={color.panelHigh} />
      <g transform={`translate(0,${rumble})`}>
        <Part {...part} order={0.3} d="M462 150V74H540V150" fill={color.panelHigh} />
        <Part {...part} order={0.36} d="M448 74V52H554V74Z" fill={dim} />
        <Part {...part} order={0} d="M60 22H360L268 150H152Z" fill={color.panelHigh} />
        <Part {...part} order={0.16} d="M74 150H566Q600 150 600 184V416Q600 450 566 450H74Q40 450 40 416V184Q40 150 74 150Z" fill={deep} />
        <Part {...part} order={0.5} d="M104 300A96 96 0 0 1 296 300A96 96 0 0 1 104 300Z" fill={color.bgDeep} />
        {draw > 0.7 ? (
          <g opacity={clamp01((draw - 0.7) * 5)} fill={main} fillOpacity={0.15 + 0.85 * solid} stroke={main} strokeWidth={3}>
            <g transform={`translate(182,318) rotate(${turn})`}>
              <path d={BIG_GEAR} />
              <circle r={24} fill={color.bgDeep} fillOpacity={1} />
            </g>
            <g transform={`translate(253,243) rotate(${-turn * (10 / 7) + 13})`} opacity={0.75}>
              <path d={SMALL_GEAR} />
              <circle r={14} fill={color.bgDeep} fillOpacity={1} />
            </g>
          </g>
        ) : null}
        <Part {...part} order={0.6} d="M352 200H552V300H352Z" fill={color.bgDeep} width={5} />
        {solid > 0
          ? times(9, (i) => {
              const level = running ? 18 + 54 * Math.abs(Math.sin(turn / 21 + i * 0.8) * Math.cos(i * 1.3 + turn / 60)) : 6;
              return <rect key={i} x={370 + i * 19} y={290 - level} width={11} height={level} fill={main} opacity={solid} />;
            })
          : null}
        {solid > 0
          ? times(3, (i) => (
              <circle
                key={i}
                cx={378 + i * 48}
                cy={364}
                r={16}
                fill={running && Math.floor(turn / 46) % 3 === i ? color.text : dim}
                opacity={solid}
              />
            ))
          : null}
        <Part {...part} order={0.7} d="M368 412H552" width={9} />
      </g>
    </g>
  );
};
