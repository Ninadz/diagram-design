import { useCurrentFrame } from "remotion";
import { timings } from "../script/timeline";
import { color, WIDTH } from "../theme";
import { enter } from "./motion";

const HEIGHT = 7;

/** Thin bar along the bottom edge with a notch wherever a new part begins. */
export const ProgressBar: React.FC = () => {
  const frame = useCurrentFrame();
  const total = timings.durationInFrames;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: HEIGHT }}>
      {timings.scenes.map((scene) => {
        const left = (scene.from / total) * WIDTH;
        const width = (scene.durationInFrames / total) * WIDTH - 4;
        const filled = Math.min(1, Math.max(0, (frame - scene.from) / scene.durationInFrames));
        // Each segment gives a small lift as it becomes the current one.
        const isCurrent = filled > 0 && filled < 1;
        const lift = isCurrent ? 1 + 0.7 * enter(frame, scene.from, "bouncy") : 1;
        return (
          <div
            key={scene.id}
            style={{
              position: "absolute",
              left,
              width,
              bottom: 0,
              height: HEIGHT * lift,
              background: "rgba(148, 163, 184, 0.28)",
            }}
          >
            <div style={{ width: `${filled * 100}%`, height: "100%", background: color.machine }} />
          </div>
        );
      })}
    </div>
  );
};
