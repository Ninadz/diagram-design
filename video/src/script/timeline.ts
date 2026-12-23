import { z } from "zod";
import raw from "./timings.json";
import type { SceneId } from "./videoScript";

const wordSchema = z.object({
  text: z.string(),
  emphasis: z.boolean(),
  /** Seconds from the start of the beat. */
  start: z.number(),
  end: z.number(),
});

const beatTimingSchema = z.object({
  id: z.string(),
  /** Absolute frame of the first word. */
  from: z.number().int(),
  /** Up to the next beat, or to the end of the scene. */
  durationInFrames: z.number().int(),
  speechFrames: z.number().int(),
  /** True when the engine gave no word timings and they were worked out. */
  estimated: z.boolean(),
  words: z.array(wordSchema),
});

const sceneTimingSchema = z.object({
  id: z.string(),
  from: z.number().int(),
  durationInFrames: z.number().int(),
  audio: z.object({
    src: z.string(),
    from: z.number().int(),
    durationInSeconds: z.number(),
  }),
  beats: z.array(beatTimingSchema),
});

export const timingsSchema = z.object({
  fps: z.number(),
  durationInFrames: z.number().int(),
  voice: z.object({ provider: z.string(), name: z.string() }),
  scenes: z.array(sceneTimingSchema),
  music: z.object({
    src: z.string(),
    generated: z.boolean(),
    durationInSeconds: z.number(),
    lufs: z.number(),
  }),
});

export type Timings = z.infer<typeof timingsSchema>;
export type SceneTiming = z.infer<typeof sceneTimingSchema>;
export type BeatTiming = z.infer<typeof beatTimingSchema>;
export type WordTiming = z.infer<typeof wordSchema>;

export const timings = timingsSchema.parse(raw);

const beatsById = new Map(
  timings.scenes.flatMap((scene) => scene.beats.map((beat) => [beat.id, beat] as const)),
);

export const sceneTiming = (id: SceneId): SceneTiming => {
  const scene = timings.scenes.find((candidate) => candidate.id === id);
  if (!scene) throw new Error(`No timings for scene "${id}". Run npm run audio.`);
  return scene;
};

export const beatTiming = (id: string): BeatTiming => {
  const beat = beatsById.get(id);
  if (!beat) throw new Error(`No timings for beat "${id}". Run npm run audio.`);
  return beat;
};

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}$%]+/gu, "");

/**
 * The frame, counted from the start of the beat, at which a word is spoken.
 * Visuals and sound effects hang off words, not off frame numbers, so they stay
 * in sync when the script is re-voiced by another engine.
 */
export const wordFrame = (beat: BeatTiming, word: string, occurrence = 1): number => {
  const hits = beat.words.filter((candidate) => plain(candidate.text) === plain(word));
  const hit = hits[occurrence - 1];
  if (!hit) {
    const line = beat.words.map((candidate) => candidate.text).join(" ");
    throw new Error(`Beat "${beat.id}" never says "${word}" (${occurrence}x): ${line}`);
  }
  return Math.round(hit.start * timings.fps);
};

/** When each end-screen element arrives, as absolute frames. */
export const endScreenCues = () => {
  const beat = beatTiming("e2");
  const at = (word: string) => beat.from + wordFrame(beat, word);
  return {
    subscribeAt: at("subscribe") - 14,
    nextAt: at("next") - 4,
    recommendedAt: at("video") + 6,
    pulseAt: at("right") - 1,
  };
};
