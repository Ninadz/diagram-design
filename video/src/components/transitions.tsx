import {
  linearTiming,
  type TransitionPresentation,
  type TransitionPresentationComponentProps,
} from "@remotion/transitions";
import { useId } from "react";
import { AbsoluteFill } from "remotion";
import { WIDTH } from "../theme";
import { SpeedBlur } from "./CameraRig";
import { ease, lerp, ramp } from "./motion";

/** Even, so half of it falls on each side of the scene boundary. */
export const TRANSITION_FRAMES = 18;

export const transitionTiming = linearTiming({
  durationInFrames: TRANSITION_FRAMES,
  easing: ease.inOut,
});

type WhipProps = { direction: 1 | -1 };

const Whip: React.FC<TransitionPresentationComponentProps<WhipProps>> = ({
  children,
  presentationDirection,
  presentationProgress: p,
  passedProps: { direction },
}) => {
  const id = `pan${useId().replace(/\W/g, "")}`;
  const travel = presentationDirection === "entering" ? 1 - p : -p;
  const blur = Math.sin(Math.PI * p) * 70;
  return (
    <AbsoluteFill
      style={{
        transform: `translateX(${travel * direction * WIDTH}px)`,
        filter: blur > 2 ? `url(#${id})` : undefined,
      }}
    >
      {children}
      <SpeedBlur id={id} amount={blur} />
    </AbsoluteFill>
  );
};

const Zoom: React.FC<TransitionPresentationComponentProps<Record<string, never>>> = ({
  children,
  presentationDirection,
  presentationProgress: p,
}) => {
  const entering = presentationDirection === "entering";
  return (
    <AbsoluteFill
      style={{
        transform: `scale(${entering ? lerp(0.6, 1, p) : lerp(1, 2.4, p)})`,
        opacity: entering ? ramp(p * 100, [25, 65]) : ramp(p * 100, [35, 80], [1, 0]),
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

/** Fast sideways camera move with motion blur. 1 pans right, -1 pans left. */
export const whipPan = (direction: 1 | -1 = 1): TransitionPresentation<WhipProps> => ({
  component: Whip,
  props: { direction },
});

/** Flies through the outgoing scene into the next one. */
export const zoomThrough = (): TransitionPresentation<Record<string, never>> => ({
  component: Zoom,
  props: {},
});
