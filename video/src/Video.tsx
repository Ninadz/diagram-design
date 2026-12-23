import { TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { Fragment, type ReactElement } from "react";
import { AbsoluteFill } from "remotion";
import { z } from "zod";
import { Captions } from "./components/Captions";
import { SceneClock } from "./components/clock";
import { ProgressBar } from "./components/ProgressBar";
import { Sfx } from "./components/Sfx";
import { Soundtrack } from "./components/Soundtrack";
import {
  TRANSITION_FRAMES,
  transitionTiming,
  whipPan,
  zoomThrough,
} from "./components/transitions";
import { SCENES } from "./scenes";
import { timings } from "./script/timeline";
import type { SceneId } from "./script/videoScript";
import { color, SAFE } from "./theme";

export const videoProps = z.object({
  captions: z.boolean(),
  music: z.boolean(),
  /** Draws the centre 85% of the frame, for checking layouts. */
  showSafeArea: z.boolean(),
});

export type VideoProps = z.infer<typeof videoProps>;

const HALF = TRANSITION_FRAMES / 2;

const { Transition } = TransitionSeries;

/** How the camera gets from the scene before into this one. */
const ARRIVAL: Partial<Record<SceneId, ReactElement>> = {
  setup: <Transition presentation={zoomThrough()} timing={transitionTiming} />,
  street: <Transition presentation={whipPan(1)} timing={transitionTiming} />,
  machine: <Transition presentation={whipPan(1)} timing={transitionTiming} />,
  trap: <Transition presentation={zoomThrough()} timing={transitionTiming} />,
  swap: <Transition presentation={whipPan(-1)} timing={transitionTiming} />,
  outro: <Transition presentation={fade()} timing={transitionTiming} />,
};

/**
 * The scenes overlap by TRANSITION_FRAMES, centred on their boundaries, so each
 * still starts on the exact frame its narration expects.
 */
const Scenes: React.FC = () => {
  const last = timings.scenes.length - 1;
  return (
    <TransitionSeries>
      {timings.scenes.map((scene, i) => {
        const id = scene.id as SceneId;
        const Scene = SCENES[id];
        const overlap = (i > 0 ? HALF : 0) + (i < last ? HALF : 0);
        return (
          <Fragment key={id}>
            {ARRIVAL[id]}
            <TransitionSeries.Sequence durationInFrames={scene.durationInFrames + overlap} name={id}>
              <SceneClock origin={scene.from - (i > 0 ? HALF : 0)}>
                <Scene />
              </SceneClock>
            </TransitionSeries.Sequence>
          </Fragment>
        );
      })}
    </TransitionSeries>
  );
};

const SafeArea: React.FC = () => (
  <div
    style={{
      position: "absolute",
      left: SAFE.left,
      top: SAFE.top,
      width: SAFE.right - SAFE.left,
      height: SAFE.bottom - SAFE.top,
      outline: "3px dashed #F43F5E",
    }}
  />
);

export const Video: React.FC<VideoProps> = ({ captions, music, showSafeArea }) => (
  <AbsoluteFill style={{ backgroundColor: color.bg }}>
    <Scenes />
    {timings.scenes.slice(1).map((scene) => (
      <Sfx key={scene.id} name="whoosh" at={scene.from - HALF} volume={1.25} />
    ))}
    {captions ? <Captions /> : null}
    <ProgressBar />
    {showSafeArea ? <SafeArea /> : null}
    <Soundtrack music={music} />
  </AbsoluteFill>
);

/** One scene on its own, for working on it in the studio. */
export const SingleScene: React.FC<{ id: SceneId }> = ({ id }) => {
  const Scene = SCENES[id];
  const { from } = timings.scenes.find((scene) => scene.id === id)!;
  return (
    <AbsoluteFill style={{ backgroundColor: color.bg }}>
      <SceneClock origin={from}>
        <Scene />
      </SceneClock>
    </AbsoluteFill>
  );
};
