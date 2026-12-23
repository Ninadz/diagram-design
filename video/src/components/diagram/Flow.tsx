import type { LucideIcon } from "lucide-react";
import { color, font, tones, type Tone } from "../../theme";
import { useVideoFrame } from "../clock";
import { clamp01, lerp } from "../motion";
import { At, Panel } from "../ui";

export type FlowPoint = { x: number; y: number };

/** Curve between two points, leaving and arriving horizontally. */
const link = (a: FlowPoint, b: FlowPoint) => {
  const bend = Math.max(40, Math.abs(b.x - a.x) * 0.45);
  return `M${a.x} ${a.y}C${a.x + bend} ${a.y} ${b.x - bend} ${b.y} ${b.x} ${b.y}`;
};

/** Connector that draws itself, then carries moving dashes while it is live. */
export const FlowEdge: React.FC<{
  from: FlowPoint;
  to: FlowPoint;
  /** 0 to 1, how much of the line is drawn. */
  drawn: number;
  tone?: Tone;
  live?: boolean;
  width?: number;
}> = ({ from, to, drawn, tone = "machine", live = true, width = 5 }) => {
  const frame = useVideoFrame();
  if (drawn <= 0) return null;
  const d = link(from, to);
  return (
    <g fill="none" strokeLinecap="round">
      <path d={d} pathLength={1} stroke={tones[tone].dim} strokeWidth={width} strokeDasharray={`${clamp01(drawn)} 2`} />
      {live && drawn >= 1 ? (
        <path d={d} stroke={tones[tone].main} strokeWidth={width} strokeDasharray="4 26" strokeDashoffset={-frame * 2.6} />
      ) : null}
    </g>
  );
};

/** Step in a flowchart. `on` 0 to 1 switches it from idle to lit. */
export const FlowNode: React.FC<
  FlowPoint & {
    icon: LucideIcon;
    label: string;
    on: number;
    appear?: number;
    tone?: Tone;
    w?: number;
    h?: number;
  }
> = ({ x, y, icon: Glyph, label, on, appear = 1, tone = "machine", w = 230, h = 190 }) => {
  const { main, deep } = tones[tone];
  const lit = clamp01(on);
  return (
    <At x={x} y={y} w={w} h={h} scale={lerp(0.7, 1, appear) * (1 + 0.07 * Math.sin(Math.PI * lit))} opacity={clamp01(appear * 1.5)}>
      <Panel
        tone={tone}
        glow={lit}
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 15,
          background: lit > 0.5 ? deep : color.panel,
        }}
      >
        <Glyph size={h * 0.4} strokeWidth={2} color={lit > 0.5 ? main : color.faint} />
        <div
          style={{
            fontFamily: font.sans,
            fontWeight: 700,
            fontSize: 31,
            letterSpacing: "-0.015em",
            color: lit > 0.5 ? color.text : color.muted,
          }}
        >
          {label}
        </div>
      </Panel>
    </At>
  );
};
