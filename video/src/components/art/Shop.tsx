import { useId, type ReactNode } from "react";
import { color, font, tones, type Tone } from "../../theme";
import { clamp01, times } from "../motion";

/** Size of the drawing at scale 1, and of the glass inside it. */
export const SHOP = { w: 400, h: 430 } as const;
export const GLASS = { x: 30, y: 168, w: 236, h: 186 } as const;

/**
 * A shopfront: the video's picture of a social media presence. `x`, `y` is the
 * middle of the doorstep. Children are drawn inside the window, in GLASS-sized
 * coordinates with the origin at its top left corner.
 */
export const Shop: React.FC<{
  x: number;
  y: number;
  scale?: number;
  tone?: Tone;
  sign?: ReactNode;
  /** How brightly the window is lit, 0 to 1. */
  lit?: number;
  /** 1 is a shutter pulled all the way down. */
  shutter?: number;
  /** 0 is shut, 1 is wide open. */
  door?: number;
  opacity?: number;
  children?: ReactNode;
}> = ({ x, y, scale = 1, tone = "human", sign, lit = 1, shutter = 0, door = 0, opacity, children }) => {
  const id = `shop${useId().replace(/\W/g, "")}`;
  const { main, dim, deep } = tones[tone];
  const light = clamp01(lit);
  return (
    <g
      transform={`translate(${x},${y}) scale(${scale}) translate(${-SHOP.w / 2},${-SHOP.h})`}
      opacity={opacity}
    >
      <defs>
        <linearGradient id={`${id}lit`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={main} stopOpacity={0.95} />
          <stop offset="1" stopColor={main} stopOpacity={0.42} />
        </linearGradient>
        <radialGradient id={`${id}spill`}>
          <stop offset="0" stopColor={main} stopOpacity={0.5} />
          <stop offset="1" stopColor={main} stopOpacity={0} />
        </radialGradient>
        <clipPath id={`${id}glass`}>
          <rect x={GLASS.x} y={GLASS.y} width={GLASS.w} height={GLASS.h} rx={8} />
        </clipPath>
      </defs>
      <ellipse cx={170} cy={SHOP.h + 6} rx={300} ry={44} fill={`url(#${id}spill)`} opacity={light} />
      <rect width={SHOP.w} height={SHOP.h} fill={color.panel} />
      <rect width={SHOP.w} height={SHOP.h} fill={deep} opacity={0.25 + 0.4 * light} />
      <rect x={-10} y={-4} width={SHOP.w + 20} height={18} rx={4} fill={color.line} />
      <rect x={24} y={32} width={352} height={64} rx={10} fill={color.bgDeep} stroke={main} strokeWidth={3} strokeOpacity={0.25 + 0.6 * light} />
      {typeof sign === "string" ? (
        <text
          x={200}
          y={78}
          textAnchor="middle"
          fontFamily={font.sans}
          fontWeight={800}
          fontSize={38}
          letterSpacing="-0.01em"
          fill={light > 0.4 ? main : color.faint}
        >
          {sign}
        </text>
      ) : (
        sign
      )}

      <rect x={GLASS.x} y={GLASS.y} width={GLASS.w} height={GLASS.h} rx={8} fill={color.bgDeep} />
      <g clipPath={`url(#${id}glass)`}>
        <rect x={GLASS.x} y={GLASS.y} width={GLASS.w} height={GLASS.h} fill={`url(#${id}lit)`} opacity={light} />
        <g transform={`translate(${GLASS.x},${GLASS.y})`}>{children}</g>
        {shutter > 0 ? (
          <g transform={`translate(0,${(clamp01(shutter) - 1) * GLASS.h})`}>
            <rect x={GLASS.x} y={GLASS.y} width={GLASS.w} height={GLASS.h} fill="#40506E" />
            {times(11, (i) => (
              <path
                key={i}
                d={`M${GLASS.x} ${GLASS.y + i * 17 + 15}H${GLASS.x + GLASS.w}`}
                stroke="#2A3752"
                strokeWidth={4}
              />
            ))}
          </g>
        ) : null}
      </g>
      <rect
        x={GLASS.x}
        y={GLASS.y}
        width={GLASS.w}
        height={GLASS.h}
        rx={8}
        fill="none"
        stroke={light > 0.4 ? main : color.line}
        strokeWidth={6}
      />

      <rect x={290} y={GLASS.y} width={84} height={SHOP.h - GLASS.y} rx={6} fill={main} opacity={0.12 + 0.75 * door} />
      <g transform={`translate(290,0) scale(${1 - 0.72 * clamp01(door)},1)`}>
        <rect y={GLASS.y} width={84} height={SHOP.h - GLASS.y} rx={6} fill={dim} />
        <rect x={14} y={GLASS.y + 16} width={56} height={116} rx={5} fill={main} opacity={0.15 + 0.5 * light} />
        <circle cx={68} cy={GLASS.y + 160} r={5} fill={color.text} />
      </g>
      <rect x={GLASS.x - 8} y={GLASS.y + GLASS.h + 12} width={GLASS.w + 16} height={14} rx={3} fill={color.line} />

      {times(8, (i) => (
        <g key={i} fill={i % 2 ? (light > 0.3 ? "#F8FAFC" : "#7C8BA5") : light > 0.3 ? main : dim}>
          <rect x={i * 50} y={106} width={50} height={36} />
          <circle cx={i * 50 + 25} cy={142} r={25} />
        </g>
      ))}
      <rect y={104} width={SHOP.w} height={8} fill={color.bg} opacity={0.35} />
    </g>
  );
};
