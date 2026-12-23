import { createContext, useContext, useId, type ReactNode } from "react";
import { AbsoluteFill } from "remotion";
import { HEIGHT, WIDTH } from "../theme";
import { useVideoFrame } from "./clock";
import { ease, lerp, ramp, shake } from "./motion";

type Pose = { x: number; y: number; zoom: number; rotate: number };

export type CameraMove = Partial<Pose> & {
  /** Absolute video frame. */
  at: number;
  /** Length of the move in frames. */
  over?: number;
  /** glide: Ken Burns. punch: quick push-in. whip: fast pan with motion blur. */
  feel?: "glide" | "punch" | "whip";
};

const FEEL = {
  glide: { over: 40, easing: ease.inOut },
  punch: { over: 13, easing: ease.out },
  whip: { over: 16, easing: ease.inOut },
};

const HOME: Pose = { x: WIDTH / 2, y: HEIGHT / 2, zoom: 1, rotate: 0 };

const poseAt = (frame: number, moves: CameraMove[]): Pose & { blur: number } => {
  let pose = HOME;
  let blur = 0;
  for (const move of moves) {
    if (frame < move.at) break;
    const { over, easing } = FEEL[move.feel ?? "glide"];
    const length = move.over ?? over;
    const progress = ramp(frame, [move.at, move.at + length], [0, 1], easing);
    const goal = { ...pose, ...move };
    const next = {
      x: lerp(pose.x, goal.x, progress),
      y: lerp(pose.y, goal.y, progress),
      zoom: lerp(pose.zoom, goal.zoom, progress),
      rotate: lerp(pose.rotate, goal.rotate, progress),
    };
    if (move.feel === "whip") blur = Math.sin(Math.PI * progress) * 38;
    pose = next;
  }
  return { ...pose, blur };
};

const transformFor = (pose: Pose, depth: number): string => {
  const zoom = 1 + (pose.zoom - 1) * depth;
  const x = HOME.x + (pose.x - HOME.x) * depth;
  const y = HOME.y + (pose.y - HOME.y) * depth;
  return `translate(${HOME.x}px, ${HOME.y}px) rotate(${pose.rotate * depth}deg) scale(${zoom}) translate(${-x}px, ${-y}px)`;
};

const PoseContext = createContext<Pose>(HOME);
export const useCameraPose = () => useContext(PoseContext);

/**
 * Moves the scene the way a camera would. `moves` are aimed at a point in the
 * scene, and a slow drift underneath keeps every shot alive between them.
 */
export const CameraRig: React.FC<{
  moves?: CameraMove[];
  hits?: { at: number; size?: number }[];
  drift?: number;
  background?: ReactNode;
  children: ReactNode;
}> = ({ moves = [], hits = [], drift = 1, background, children }) => {
  const frame = useVideoFrame();
  const blurId = `whip${useId().replace(/\W/g, "")}`;
  const { blur, ...pose } = poseAt(frame, moves);
  const jolt = hits
    .map((hit) => shake(frame, hit.at, hit.size))
    .reduce((sum, s) => ({ x: sum.x + s.x, y: sum.y + s.y }), { x: 0, y: 0 });
  const live: Pose = {
    x: pose.x + Math.sin(frame / 97) * 9 * drift - jolt.x,
    y: pose.y + Math.cos(frame / 121) * 6 * drift - jolt.y,
    zoom: pose.zoom * (1 + (0.012 + Math.sin(frame / 143) * 0.012) * drift),
    rotate: pose.rotate,
  };
  return (
    <PoseContext.Provider value={live}>
      <AbsoluteFill style={{ transformOrigin: "0 0", transform: transformFor(live, 0.35) }}>
        {background}
      </AbsoluteFill>
      <AbsoluteFill
        style={{
          transformOrigin: "0 0",
          transform: transformFor(live, 1),
          filter: blur > 1.5 ? `url(#${blurId})` : undefined,
        }}
      >
        {children}
      </AbsoluteFill>
      <SpeedBlur id={blurId} amount={blur} />
    </PoseContext.Provider>
  );
};

/** Horizontal-only blur, which CSS filters cannot do on their own. */
export const SpeedBlur: React.FC<{ id: string; amount: number }> = ({ id, amount }) => (
  <svg width={0} height={0} style={{ position: "absolute" }}>
    <filter id={id} x="-10%" width="120%" y="0" height="100%">
      <feGaussianBlur stdDeviation={`${Math.max(0, amount).toFixed(1)} 0`} />
    </filter>
  </svg>
);
