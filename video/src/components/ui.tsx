import { MousePointer2, type LucideIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import type { SfxName } from "../audio/manifest";
import { color, font, HEIGHT, tones, WIDTH, type Tone } from "../theme";
import type { BeatClock } from "./clock";
import { ease, enter, lerp, ramp, type SpringName } from "./motion";
import { Sfx } from "./Sfx";

/** Full-frame SVG in video coordinates. */
export const Stage: React.FC<{ children: ReactNode }> = ({ children }) => (
  <svg
    width={WIDTH}
    height={HEIGHT}
    viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
    style={{ position: "absolute", overflow: "visible" }}
  >
    {children}
  </svg>
);

/** Absolutely placed by its centre, in 1920 by 1080 coordinates. */
export const At: React.FC<{
  x: number;
  y: number;
  w?: number;
  h?: number;
  scale?: number;
  rotate?: number;
  opacity?: number;
  style?: CSSProperties;
  children?: ReactNode;
}> = ({ x, y, w, h, scale = 1, rotate = 0, opacity, style, children }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      width: w,
      height: h,
      opacity,
      transform: `translate(-50%, -50%) rotate(${rotate}deg) scale(${scale})`,
      ...style,
    }}
  >
    {children}
  </div>
);

/** Springs in when a word is spoken, with a sound to match. */
export const Pop: React.FC<{
  beat: BeatClock;
  /** Frame within the beat, usually `beat.at("word")`. */
  at?: number;
  x: number;
  y: number;
  w?: number;
  h?: number;
  from?: "scale" | "left" | "right" | "up" | "down";
  feel?: SpringName;
  sfx?: SfxName | null;
  volume?: number;
  /** Frame within the beat at which it leaves again. */
  until?: number;
  rotate?: number;
  style?: CSSProperties;
  children?: ReactNode;
}> = ({
  beat,
  at = 0,
  x,
  y,
  w,
  h,
  from = "scale",
  feel = "snappy",
  sfx = "pop",
  volume,
  until,
  rotate = 0,
  style,
  children,
}) => {
  const start = at - 3;
  const land = enter(beat.t, start, feel);
  const leave = until === undefined ? 0 : ramp(beat.t, [until - 4, until + 4], [0, 1], ease.in);
  const dx = from === "left" ? -1 : from === "right" ? 1 : 0;
  const dy = from === "up" ? -1 : from === "down" ? 1 : 0;
  return (
    <>
      {sfx ? <Sfx name={sfx} at={beat.from + start} volume={volume} /> : null}
      {beat.t >= start && leave < 1 ? (
        <At
          x={x + dx * (1 - land) * 420}
          y={y + dy * (1 - land) * 320}
          w={w}
          h={h}
          rotate={rotate * land}
          scale={(from === "scale" ? lerp(0.55, 1, land) : 1) * (1 - 0.25 * leave)}
          opacity={Math.min(1, ramp(beat.t, [start, start + 5]), 1 - leave)}
          style={style}
        >
          {children}
        </At>
      ) : null}
    </>
  );
};

export const panelStyle: CSSProperties = {
  boxSizing: "border-box",
  borderRadius: 24,
  background: `linear-gradient(180deg, ${color.panelHigh}, ${color.panel} 45%)`,
  border: `2px solid ${color.line}`,
  boxShadow: "0 24px 60px rgba(3, 7, 18, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.07)",
};

/** Card with a coloured edge light. `glow` 0 to 1. */
export const Panel: React.FC<{
  w?: number | string;
  h?: number | string;
  tone?: Tone;
  glow?: number;
  style?: CSSProperties;
  children?: ReactNode;
}> = ({ w = "100%", h = "100%", tone = "neutral", glow = 0, style, children }) => (
  <div
    style={{
      ...panelStyle,
      width: w,
      height: h,
      border: `2px solid ${glow > 0.05 ? tones[tone].main : color.line}`,
      boxShadow: `${panelStyle.boxShadow}, 0 0 ${60 * glow}px ${tones[tone].main}${glow > 0.05 ? "55" : "00"}`,
      ...style,
    }}
  >
    {children}
  </div>
);

export const IconTile: React.FC<{
  icon?: LucideIcon;
  tone?: Tone;
  size?: number;
  filled?: boolean;
  style?: CSSProperties;
  /** Shown when there is no icon. */
  children?: ReactNode;
}> = ({ icon: Glyph, tone = "machine", size = 96, filled, style, children }) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: size * 0.26,
      display: "grid",
      placeItems: "center",
      background: filled ? tones[tone].main : tones[tone].deep,
      border: `2px solid ${tones[tone].main}${filled ? "" : "80"}`,
      boxSizing: "border-box",
      ...style,
    }}
  >
    {Glyph ? <Glyph size={size * 0.54} strokeWidth={2.2} color={filled ? color.bg : tones[tone].main} /> : children}
  </div>
);

const formatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
export const formatNumber = (value: number) => formatter.format(value);

/** Number that rolls up to its value. */
export const Count: React.FC<{
  value: number;
  progress: number;
  prefix?: string;
  suffix?: string;
}> = ({ value, progress, prefix = "", suffix = "" }) => (
  <span style={{ fontVariantNumeric: "tabular-nums" }}>
    {prefix}
    {formatNumber(value * progress)}
    {suffix}
  </span>
);

/** Horizontal share-of-100 meter. `value` 0 to 1, `progress` animates it. */
export const Meter: React.FC<{
  value: number;
  progress: number;
  tone?: Tone;
  w: number;
  h?: number;
}> = ({ value, progress, tone = "machine", w, h = 30 }) => (
  <div style={{ width: w, height: h, borderRadius: h / 2, background: color.panelHigh, overflow: "hidden" }}>
    <div
      style={{
        width: `${value * progress * 100}%`,
        height: "100%",
        borderRadius: h / 2,
        background: tones[tone].main,
      }}
    />
  </div>
);

/** Fake app window: traffic lights, a title and whatever you put in it. */
export const AppWindow: React.FC<{ title: string; w: number; h: number; children: ReactNode }> = ({
  title,
  w,
  h,
  children,
}) => (
  <Panel w={w} h={h} style={{ overflow: "hidden", background: color.bgDeep }}>
    <div
      style={{
        height: 58,
        display: "flex",
        alignItems: "center",
        gap: 11,
        padding: "0 24px",
        background: color.panelHigh,
        borderBottom: `2px solid ${color.line}`,
        fontFamily: font.mono,
        fontWeight: 500,
        fontSize: 25,
        color: color.muted,
      }}
    >
      {["#64748B", "#64748B", "#64748B"].map((dot, i) => (
        <span key={i} style={{ width: 15, height: 15, borderRadius: 8, background: dot }} />
      ))}
      <span style={{ marginLeft: 14 }}>{title}</span>
    </div>
    {children}
  </Panel>
);

/** Text typed one character at a time, with a block cursor. */
export const Typed: React.FC<{ text: string; progress: number; cursor?: boolean }> = ({
  text,
  progress,
  cursor = true,
}) => {
  const shown = Math.round(text.length * Math.min(1, Math.max(0, progress)));
  return (
    <span style={{ whiteSpace: "pre-wrap" }}>
      {text.slice(0, shown)}
      {cursor && progress > 0 && progress < 1.02 ? (
        <span style={{ display: "inline-block", width: "0.55em", height: "1.05em", verticalAlign: "-0.18em", background: color.machine }} />
      ) : null}
    </span>
  );
};

export const Phone: React.FC<{ w: number; h: number; tone?: Tone; children: ReactNode }> = ({
  w,
  h,
  tone = "neutral",
  children,
}) => (
  <div
    style={{
      position: "relative",
      width: w,
      height: h,
      boxSizing: "border-box",
      borderRadius: w * 0.14,
      border: `${w * 0.028}px solid ${color.line}`,
      background: color.bgDeep,
      overflow: "hidden",
      boxShadow: `0 30px 80px rgba(3, 7, 18, 0.55), 0 0 90px ${tones[tone].main}30`,
    }}
  >
    {children}
    <div
      style={{
        position: "absolute",
        left: "50%",
        top: w * 0.035,
        width: w * 0.28,
        height: w * 0.06,
        borderRadius: w * 0.03,
        background: color.line,
        transform: "translateX(-50%)",
      }}
    />
  </div>
);

/** Rubber stamp that slams down at an angle. */
export const Stamp: React.FC<{ t: number; at: number; tone?: Tone; size?: number; children: ReactNode }> = ({
  t,
  at,
  tone = "human",
  size = 150,
  children,
}) => {
  const land = enter(t, at, "slam");
  return (
    <div
      style={{
        fontFamily: font.sans,
        fontWeight: 900,
        fontSize: size,
        letterSpacing: "0.02em",
        lineHeight: 1,
        padding: "0.12em 0.28em",
        border: `0.085em solid ${tones[tone].main}`,
        borderRadius: "0.16em",
        color: tones[tone].main,
        background: `${color.bg}D9`,
        opacity: ramp(t, [at, at + 3]),
        transform: `rotate(-9deg) scale(${2.1 - 1.1 * land})`,
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </div>
  );
};

/** Mouse pointer. `press` 0 to 1 squeezes it and sends out a ring. */
export const Cursor: React.FC<{ x: number; y: number; press?: number; opacity?: number }> = ({
  x,
  y,
  press = 0,
  opacity,
}) => (
  <div style={{ position: "absolute", left: x, top: y, opacity }}>
    {press > 0 && press < 1 ? (
      <div
        style={{
          position: "absolute",
          left: -60 * press,
          top: -60 * press,
          width: 120 * press,
          height: 120 * press,
          borderRadius: "50%",
          border: `6px solid ${color.text}`,
          boxSizing: "border-box",
          opacity: 1 - press,
        }}
      />
    ) : null}
    <MousePointer2
      size={78}
      fill={color.text}
      color={color.bg}
      strokeWidth={1.6}
      style={{ position: "absolute", left: -12, top: -12, transform: `scale(${1 - 0.22 * Math.sin(Math.PI * press)})`, transformOrigin: "12px 12px" }}
    />
  </div>
);
