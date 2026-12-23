import type { ReactNode } from "react";
import { SOURCES, type SourceId } from "../script/sources";
import { color, font, SAFE, tones, type Tone } from "../theme";
import { useVideoFrame } from "./clock";
import { ease, enter, ramp } from "./motion";

type Span = { from: number; to: number };

const useSlide = ({ from, to }: Span) => {
  const frame = useVideoFrame();
  if (frame < from || frame >= to) return null;
  const land = enter(frame, from, "smooth");
  const leave = ramp(frame, [to - 10, to], [0, 1], ease.in);
  return { land, leave, shown: land * (1 - leave), t: frame - from };
};

/** Slide-in label for a key idea, on the left just above the captions. */
export const LowerThird: React.FC<
  Span & { title: string; detail?: string; tone?: Tone; bottom?: number; icon?: ReactNode }
> = ({ title, detail, tone = "machine", bottom = 246, icon, ...span }) => {
  const slide = useSlide(span);
  if (!slide) return null;
  const text = ramp(slide.t, [5, 18], [0, 1], ease.out);
  return (
    <div
      style={{
        position: "absolute",
        left: SAFE.left,
        bottom,
        display: "flex",
        transform: `translateX(${-slide.leave * 120}px)`,
        opacity: 1 - slide.leave,
      }}
    >
      <div
        style={{
          width: 10,
          borderRadius: 5,
          background: tones[tone].main,
          transform: `scaleY(${slide.land})`,
        }}
      />
      <div style={{ overflow: "hidden", padding: "4px 0 6px 24px" }}>
        <div
          style={{
            transform: `translateX(${(text - 1) * 105}%)`,
            fontFamily: font.sans,
            letterSpacing: "-0.02em",
            textShadow: `0 0 26px ${color.bg}, 0 0 10px ${color.bg}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 16, fontWeight: 800, fontSize: 50, color: color.text }}>
            {icon}
            {title}
          </div>
          {detail ? (
            <div style={{ fontWeight: 550, fontSize: 31, color: color.muted, marginTop: 2 }}>
              {detail}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

/** Where a number comes from, top right, for as long as the number is up. */
export const SourceTag: React.FC<Span & { id: SourceId }> = ({ id, ...span }) => {
  const slide = useSlide(span);
  if (!slide) return null;
  return (
    <div
      style={{
        position: "absolute",
        right: 1920 - SAFE.right - 14,
        top: SAFE.top - 5,
        padding: "7px 14px",
        borderRadius: 10,
        background: `${color.bgDeep}B8`,
        fontFamily: font.mono,
        fontWeight: 500,
        fontSize: 25,
        color: color.muted,
        opacity: slide.shown,
        transform: `translateX(${(1 - slide.land) * 40}px)`,
      }}
    >
      Source: {SOURCES[id].tag}
    </div>
  );
};
