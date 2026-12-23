import { Easing, interpolate, random, spring, type SpringConfig } from "remotion";
import { FPS } from "../theme";

export const SPRINGS = {
  /** Cards, icons, labels. A hint of overshoot. */
  snappy: { damping: 17, stiffness: 190, mass: 0.7 },
  /** Things that slam into place. */
  slam: { damping: 21, stiffness: 420, mass: 0.7 },
  /** Playful pops. */
  bouncy: { damping: 11, stiffness: 190, mass: 0.7 },
  /** Big layout moves, no overshoot. */
  smooth: { damping: 200, stiffness: 90, mass: 0.9 },
} satisfies Record<string, Partial<SpringConfig>>;

export type SpringName = keyof typeof SPRINGS;

/** Spring from 0 to 1, starting `at` frames in. */
export const enter = (frame: number, at = 0, feel: SpringName = "snappy"): number =>
  spring({ frame: frame - at, fps: FPS, config: SPRINGS[feel] });

export const ease = {
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
  out: Easing.bezier(0.16, 1, 0.3, 1),
  in: Easing.bezier(0.7, 0, 0.84, 0),
  linear: Easing.linear,
  /** A line being drawn: moving from the first frame, slowing into the finish. */
  pen: Easing.bezier(0.25, 0.4, 0.6, 1),
};

/** Eased, clamped interpolation between two frames. */
export const ramp = (
  frame: number,
  [start, end]: readonly [number, number],
  [from, to]: readonly [number, number] = [0, 1],
  easing: (t: number) => number = ease.inOut,
): number =>
  interpolate(frame, [start, Math.max(end, start + 1)], [from, to], {
    easing,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

/** 1 at the moment of a hit, gone after `length` frames. */
export const flash = (frame: number, at: number, length = 12): number =>
  frame < at ? 0 : ramp(frame, [at, at + length], [1, 0], ease.out);

/** Camera shake after a hit. */
export const shake = (frame: number, at: number, size = 14, length = 14) => {
  const amount = flash(frame, at, length) * size;
  return {
    x: (random(`shake-x-${at}-${frame}`) - 0.5) * 2 * amount,
    y: (random(`shake-y-${at}-${frame}`) - 0.5) * 2 * amount,
  };
};

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** Seeded number in a range, the same on every render. */
export const between = (seed: string | number, min: number, max: number): number =>
  lerp(min, max, random(seed));

export const times = <T>(count: number, make: (index: number) => T): T[] =>
  Array.from({ length: count }, (_, index) => make(index));
