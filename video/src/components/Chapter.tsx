import { AbsoluteFill } from "remotion";
import { sceneTiming } from "../script/timeline";
import { videoScript, type SceneId } from "../script/videoScript";
import { color, font, SAFE, tones, type Tone } from "../theme";
import { useVideoFrame } from "./clock";
import { headline } from "./Kinetic";
import { ease, enter, ramp, times } from "./motion";
import { Sfx } from "./Sfx";

const CHAPTERS = videoScript.scenes.filter((scene) => scene.chapter);

/** One window per chapter; the current one has its light on. */
const WindowRow: React.FC<{ current: number; tone: Tone; t: number; size: number }> = ({
  current,
  tone,
  t,
  size,
}) => (
  <svg width={size * 4.75} height={size * 1.2} viewBox="0 0 475 120">
    {times(CHAPTERS.length, (i) => {
      const lit = i + 1 === current ? enter(t, 12, "bouncy") : i + 1 < current ? 0.3 : 0;
      return (
        <g key={i} transform={`translate(${i * 125}, 0)`}>
          <rect
            x={4}
            y={4}
            width={92}
            height={112}
            rx={12}
            fill={tones[tone].main}
            fillOpacity={Math.min(1, lit)}
            stroke={lit > 0 ? tones[tone].main : color.line}
            strokeWidth={6}
          />
          <path
            d="M50 4V116M4 60H96"
            stroke={lit > 0.5 ? color.bg : lit > 0 ? tones[tone].main : color.line}
            strokeWidth={6}
          />
        </g>
      );
    })}
  </svg>
);

/** Full-screen chapter card for the quiet moment before the narrator starts. */
export const ChapterCard: React.FC<{ scene: SceneId; tone?: Tone }> = ({
  scene: id,
  tone = "machine",
}) => {
  const frame = useVideoFrame();
  const scene = sceneTiming(id);
  const script = videoScript.scenes.find((s) => s.id === id)!;
  const start = scene.from - 6;
  // Gone by the time the first picture arrives, a few frames before the voice.
  const end = scene.audio.from - 14;
  const t = frame - start;
  if (frame >= end + 9) return null;
  const out = ramp(frame, [end, end + 9], [0, 1], ease.in);
  return (
    <>
      <Sfx name="impact" at={start + 8} />
      <AbsoluteFill
        style={{
          justifyContent: "center",
          alignItems: "center",
          opacity: 1 - out,
          transform: `translate(${-out * 260}px, ${-out * 170}px) scale(${1 - out * 0.35})`,
        }}
      >
        <WindowRow current={script.chapter!} tone={tone} t={t} size={86} />
        <div
          style={{
            fontFamily: font.mono,
            fontWeight: 600,
            fontSize: 38,
            color: tones[tone].main,
            marginTop: 40,
            opacity: ramp(t, [6, 14]),
          }}
        >
          Chapter {script.chapter}
        </div>
        <div
          style={{
            ...headline,
            fontSize: 188,
            transform: `scale(${1.3 - 0.3 * enter(t, 7, "slam")})`,
            opacity: ramp(t, [7, 11]),
          }}
        >
          {script.title}
        </div>
      </AbsoluteFill>
    </>
  );
};

/** What the chapter card shrinks into: a quiet marker for the rest of the chapter. */
export const ChapterTag: React.FC<{ scene: SceneId; tone?: Tone; away?: [from: number, to: number][] }> = ({
  scene: id,
  tone = "machine",
  away = [],
}) => {
  const frame = useVideoFrame();
  // Steps aside while a picture fills the whole screen, right up to its corner.
  const aside = Math.max(0, ...away.map(([from, to]) => ramp(frame, [from, from + 8]) - ramp(frame, [to, to + 8])));
  const start = sceneTiming(id).audio.from - 7;
  const script = videoScript.scenes.find((s) => s.id === id)!;
  const land = enter(frame, start, "smooth");
  return (
    <div
      style={{
        position: "absolute",
        left: SAFE.left,
        top: SAFE.top,
        display: "flex",
        alignItems: "center",
        gap: 16,
        opacity: land * 0.92 * (1 - aside),
        transform: `translateX(${(1 - land) * 60}px)`,
        fontFamily: font.mono,
        fontWeight: 600,
        fontSize: 28,
        color: color.muted,
        textShadow: `0 0 14px ${color.bg}, 0 0 6px ${color.bg}`,
      }}
    >
      <span style={{ width: 12, height: 34, borderRadius: 4, background: tones[tone].main }} />
      {script.chapter} {script.title}
    </div>
  );
};
