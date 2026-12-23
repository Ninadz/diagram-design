import type { ReactNode } from "react";
import { AbsoluteFill } from "remotion";
import { beatTiming, timings } from "../script/timeline";
import { HEIGHT, WIDTH } from "../theme";
import { useVideoFrame } from "./clock";
import { ease, enter, ramp } from "./motion";
import { Sfx } from "./Sfx";

type Move = "cut" | "fade" | "left" | "right" | "up" | "down" | "zoom";

/** Pictures arrive just ahead of the words they belong to. */
const PREROLL = 7;
const EXIT = 9;

const OFFSET: Record<Move, readonly [number, number]> = {
  cut: [0, 0],
  fade: [0, 0],
  zoom: [0, 0],
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
  down: [0, 1],
};

export const shotStart = (beat: string) => beatTiming(beat).from - PREROLL;

const sceneEnd = (beat: string): number => {
  const scene = timings.scenes.find((s) => s.beats.some((b) => b.id === beat))!;
  return scene.from + scene.durationInFrames + 60;
};

/**
 * One composition on screen, from the start of beat `from` until beat `to`
 * begins (or the scene ends). `enter` names the side it comes in from and
 * `exit` the side it leaves to, always eased, never a hard linear slide.
 */
export const Shot: React.FC<{
  from: string;
  to?: string;
  enter?: Move;
  exit?: Move;
  whoosh?: boolean;
  /** Frames earlier (negative) or later than the beat itself. */
  shift?: number;
  children: ReactNode;
}> = ({ from, to, enter: enterMove = "fade", exit = "fade", whoosh, shift = 0, children }) => {
  const frame = useVideoFrame();
  const start = shotStart(from) + shift;
  const end = to ? shotStart(to) + 5 : sceneEnd(from);
  if (frame < start || frame >= end) return null;

  const directional = (move: Move) => OFFSET[move][0] !== 0 || OFFSET[move][1] !== 0;
  const inn = enterMove === "cut" ? 1 : enter(frame, start, directional(enterMove) ? "smooth" : "snappy");
  const out = exit === "cut" || !to ? 0 : ramp(frame, [end - EXIT, end], [0, 1], ease.in);

  const [ix, iy] = OFFSET[enterMove];
  const [ox, oy] = OFFSET[exit];
  const x = (ix * (1 - inn) * 0.55 + ox * out * 0.45) * WIDTH;
  const y = (iy * (1 - inn) * 0.55 + oy * out * 0.45) * HEIGHT;
  const scale =
    (enterMove === "zoom" ? 0.82 + 0.18 * inn : 1) * (exit === "zoom" ? 1 + 0.35 * out : 1);
  const opacity =
    (enterMove === "cut" ? 1 : ramp(frame, [start, start + 7])) * (exit === "cut" ? 1 : 1 - out);

  return (
    <>
      {whoosh ? <Sfx name="whoosh" at={start} /> : null}
      <AbsoluteFill style={{ opacity, transform: `translate(${x}px, ${y}px) scale(${scale})` }}>
        {children}
      </AbsoluteFill>
    </>
  );
};
