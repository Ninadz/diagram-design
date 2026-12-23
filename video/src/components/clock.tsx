import { createContext, useContext, type ReactNode } from "react";
import { useCurrentFrame } from "remotion";
import { beatTiming, wordFrame } from "../script/timeline";

/** Absolute video frame at which the surrounding scene's own frame 0 sits. */
const OriginContext = createContext(0);

export const SceneClock: React.FC<{ origin: number; children: ReactNode }> = ({
  origin,
  children,
}) => <OriginContext.Provider value={origin}>{children}</OriginContext.Provider>;

export const useOrigin = () => useContext(OriginContext);

/** Position in the whole video, whichever scene is asking. */
export const useVideoFrame = () => useCurrentFrame() + useOrigin();

export type BeatClock = {
  /** Frames since the first word of the beat. Negative before it. */
  t: number;
  /** Frames until the next beat starts. */
  length: number;
  /** Frames until the last word ends. */
  speech: number;
  /** Absolute frame of the first word. */
  from: number;
  /** Frame, counted from the beat, at which a word is spoken. */
  at: (word: string, occurrence?: number) => number;
};

export const useBeat = (id: string): BeatClock => {
  const frame = useVideoFrame();
  const beat = beatTiming(id);
  return {
    t: frame - beat.from,
    length: beat.durationInFrames,
    speech: beat.speechFrames,
    from: beat.from,
    at: (word, occurrence) => wordFrame(beat, word, occurrence),
  };
};
