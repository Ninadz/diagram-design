import type { Timings } from "../script/timeline";
import { DUCKING, VOICE_LUFS } from "./manifest";

const toGain = (db: number) => 10 ** (db / 20);

/** Stretches of narration as [first frame, last frame], short pauses merged. */
export const speechSpans = ({ scenes, fps }: Timings): [number, number][] => {
  const spans: [number, number][] = [];
  const shortestGap = DUCKING.shortestGapSeconds * fps;
  for (const beat of scenes.flatMap((scene) => scene.beats)) {
    const end = beat.from + beat.speechFrames;
    const previous = spans.at(-1);
    if (previous && beat.from - previous[1] < shortestGap) previous[1] = end;
    else spans.push([beat.from, end]);
  }
  return spans;
};

/**
 * Volume of the music bed for every frame. It dips just before the narrator
 * speaks and swells back once they have been quiet for a moment.
 */
export const musicVolume = (timings: Timings): Float32Array => {
  const { fps, durationInFrames, music } = timings;
  const spans = speechSpans(timings);
  const lastWord = spans.at(-1)?.[1] ?? durationInFrames;
  const attack = Math.round(DUCKING.attackSeconds * fps);

  const target = new Float32Array(durationInFrames).map((_, frame) =>
    frame > lastWord ? DUCKING.afterLastWord : DUCKING.inGaps,
  );
  // Start the dip `attack` frames early, so it is done when the word arrives.
  for (const [start, end] of spans) {
    target.fill(DUCKING.underSpeech, Math.max(0, start - attack), end);
  }

  // Glide in decibels: fast on the way down, slow on the way back up.
  const down = (DUCKING.inGaps - DUCKING.underSpeech) / attack;
  const up = (DUCKING.inGaps - DUCKING.underSpeech) / (DUCKING.releaseSeconds * fps);
  const makeup = VOICE_LUFS - music.lufs;
  let level: number = target[0] ?? DUCKING.inGaps;
  return target.map((goal) => {
    level = goal < level ? Math.max(goal, level - down) : Math.min(goal, level + up);
    return Math.min(1, toGain(level + makeup));
  });
};
