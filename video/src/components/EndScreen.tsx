import { Check, Play } from "lucide-react";
import { AbsoluteFill } from "remotion";
import { color, font, SAFE } from "../theme";
import { useVideoFrame } from "./clock";
import { headline } from "./Kinetic";
import { clamp01, ease, enter, flash, lerp, ramp } from "./motion";
import { Sfx } from "./Sfx";
import { Cursor } from "./ui";

/** 16:9, and inside the size range YouTube allows for a video element. */
const SLOT = { w: 560, h: 315 } as const;
const TOP = 132;

/** Where to drop the real elements in YouTube Studio, in 1920 by 1080 pixels. */
export const END_SCREEN = {
  nextVideo: { x: SAFE.left, y: TOP, ...SLOT },
  recommended: { x: SAFE.right - SLOT.w, y: TOP, ...SLOT },
  subscribe: { x: 850, y: TOP - 4, w: 220, h: 220 },
} as const;

type Box = { x: number; y: number; w: number; h: number };

/** Empty dashed frame that a real end-screen element will cover. */
const Placeholder: React.FC<{ box: Box; at: number; label: string; pulseAt?: number; from: -1 | 1 }> = ({ box, at, label, pulseAt, from }) => {
  const frame = useVideoFrame();
  const land = enter(frame, at, "snappy");
  if (frame < at) return null;
  // A nudge on the words "right here", then once every three seconds.
  const beatAt = pulseAt === undefined || frame < pulseAt ? undefined : pulseAt + Math.floor((frame - pulseAt) / 90) * 90;
  const pulse = beatAt === undefined ? 0 : flash(frame, beatAt, 26);
  return (
    <div
      style={{
        position: "absolute",
        left: box.x,
        top: box.y,
        width: box.w,
        height: box.h,
        opacity: clamp01(land * 1.6),
        transform: `translateX(${(1 - land) * from * 260}px) scale(${1 + 0.025 * pulse})`,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 16,
      }}
    >
      <svg width={box.w} height={box.h} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <rect width={box.w} height={box.h} rx={18} fill={color.bgDeep} fillOpacity={0.78} />
        <rect width={box.w} height={box.h} rx={18} fill="none" stroke={pulse > 0.02 ? color.text : color.muted} strokeWidth={6 + 3 * pulse} strokeDasharray="26 18" strokeDashoffset={-frame * 0.7} strokeLinecap="round" />
      </svg>
      <Play size={84} color={color.text} fill={color.text} strokeWidth={1.5} style={{ position: "relative" }} />
      <div style={{ ...headline, fontSize: 48, position: "relative" }}>{label}</div>
    </div>
  );
};

/** The channel's place, and a button underneath that gets pressed. */
const Subscribe: React.FC<{ at: number }> = ({ at }) => {
  const frame = useVideoFrame();
  const { x, y, w } = END_SCREEN.subscribe;
  const middle = x + w / 2;
  const land = enter(frame, at, "bouncy");
  const click = at + 28;
  const done = frame >= click;
  const press = done ? clamp01((frame - click) / 14) : 0;
  const swell = enter(frame, click + 1, "bouncy");
  const arrive = ramp(frame, [at + 4, click - 4], [0, 1], ease.out);
  const leave = ramp(frame, [click + 20, click + 40], [0, 1], ease.in);
  if (frame < at) return null;
  return (
    <>
      <Sfx name="pop" at={at} volume={1.4} />
      <Sfx name="click" at={click} volume={2.4} />
      <Sfx name="chime" at={click + 2} volume={1} />
      <div style={{ position: "absolute", left: x, top: y, width: w, height: w, opacity: clamp01(land * 1.6), transform: `scale(${land})` }}>
        <svg width={w} height={w} viewBox="-110 -110 220 220" style={{ overflow: "visible" }}>
          <circle r={107} fill={color.bgDeep} fillOpacity={0.78} />
          <circle r={107} fill="none" stroke={color.muted} strokeWidth={6} strokeDasharray="26 18" strokeDashoffset={frame * 0.7} strokeLinecap="round" />
          {/* The window from the chapter cards stands in for the channel's own logo. */}
          <rect x={-42} y={-50} width={84} height={100} rx={9} fill={color.human} />
          <path d="M0 -50V50M-42 0H42" stroke={color.bg} strokeWidth={8} />
        </svg>
      </div>
      <div style={{ position: "absolute", left: middle, top: y + w + 62, transform: `translate(-50%, -50%) scale(${clamp01(land * 1.2) * (1 - 0.1 * Math.sin(Math.PI * press)) * (1 + 0.012 * Math.sin(frame / 14))})` }}>
        <div
          style={{
            ...headline,
            letterSpacing: "-0.025em",
            fontSize: 52,
            whiteSpace: "nowrap",
            padding: "20px 44px 24px",
            borderRadius: 60,
            display: "flex",
            alignItems: "center",
            gap: 16,
            background: done ? color.humanDeep : color.human,
            color: done ? "#FFD27A" : color.bg,
            border: `5px solid ${color.human}`,
          }}
        >
          {done ? <Check size={48} strokeWidth={4} style={{ transform: `scale(${swell})` }} /> : null}
          {done ? "Subscribed" : "Subscribe"}
        </div>
      </div>
      <Cursor x={lerp(middle + 420, middle + 74, arrive) + leave * 420} y={lerp(y + w + 330, y + w + 74, arrive) + leave * 260} press={press} opacity={ramp(frame, [at + 2, at + 8]) * (1 - leave)} />
    </>
  );
};

/**
 * Placeholders for YouTube's own end-screen elements, which may cover the last
 * 5 to 20 seconds. Times are absolute video frames. Keep this outside the
 * CameraRig: the real elements do not move with the picture.
 */
export const EndScreen: React.FC<{ subscribeAt: number; nextAt: number; recommendedAt: number; pulseAt: number }> = ({
  subscribeAt,
  nextAt,
  recommendedAt,
  pulseAt,
}) => (
  <AbsoluteFill style={{ fontFamily: font.sans }}>
    <Sfx name="pop" at={nextAt} volume={1.5} />
    <Sfx name="pop" at={recommendedAt} volume={1.5} />
    <Placeholder box={END_SCREEN.nextVideo} at={nextAt} label="Next video" pulseAt={pulseAt} from={-1} />
    <Placeholder box={END_SCREEN.recommended} at={recommendedAt} label="Recommended" from={1} />
    <Subscribe at={subscribeAt} />
  </AbsoluteFill>
);
