import { AbsoluteFill, interpolate } from "remotion";
import { color, HEIGHT, tones, WIDTH, type Tone } from "../theme";
import { useVideoFrame } from "./clock";
import { between, times } from "./motion";

const PARTICLES = 26;
/** Room around the frame, so a camera move never shows the edge. */
const BLEED = 360;

const glow = (tone: Tone, alpha: string) => `${tones[tone].main}${alpha}`;

/** Slate gradient mesh, drifting dot grid and floating dust. Never still. */
export const Background: React.FC<{
  tone?: Tone;
  second?: Tone;
  /** Strength of the coloured light, 0 to 1. */
  light?: number;
  grid?: boolean;
}> = ({ tone = "machine", second = "neutral", light = 1, grid = true }) => {
  const frame = useVideoFrame();
  const sway = (speed: number, size: number, phase = 0) =>
    Math.sin(frame / speed + phase) * size;

  const blobs = [
    { tone, x: 24 + sway(170, 9), y: 22 + sway(210, 8, 1), alpha: "2E" },
    { tone: second, x: 80 + sway(190, 8, 2), y: 78 + sway(160, 9, 3), alpha: "24" },
  ];

  return (
    <AbsoluteFill
      style={{
        inset: -BLEED,
        width: WIDTH + BLEED * 2,
        height: HEIGHT + BLEED * 2,
        background: `radial-gradient(75% 75% at 50% 45%, #14203A 0%, ${color.bg} 48%, ${color.bgDeep} 100%)`,
      }}
    >
      {blobs.map((blob, i) => (
        <AbsoluteFill
          key={i}
          style={{
            opacity: light,
            background: `radial-gradient(38% 42% at ${blob.x}% ${blob.y}%, ${glow(blob.tone, blob.alpha)}, transparent)`,
          }}
        />
      ))}
      {grid ? (
        <AbsoluteFill
          style={{
            opacity: 0.5,
            backgroundImage: "radial-gradient(circle, #34456680 1.7px, transparent 2.2px)",
            backgroundSize: "60px 60px",
            backgroundPosition: `${frame * 0.22}px ${frame * -0.13}px`,
          }}
        />
      ) : null}
      <svg width="100%" height="100%" style={{ position: "absolute" }}>
        {times(PARTICLES, (i) => {
          const span = HEIGHT + BLEED * 2;
          const rise = (frame * between(`rise${i}`, 0.25, 0.9) + between(`y${i}`, 0, span)) % span;
          const twinkle = interpolate(Math.sin(frame / 26 + i * 2.1), [-1, 1], [0.12, 0.5]);
          return (
            <circle
              key={i}
              cx={between(`x${i}`, 0, WIDTH + BLEED * 2) + sway(60, 22, i)}
              cy={span - rise}
              r={between(`r${i}`, 1.4, 3.6)}
              fill={tones[i % 3 === 0 ? second : tone].main}
              opacity={twinkle * light}
            />
          );
        })}
      </svg>
    </AbsoluteFill>
  );
};
