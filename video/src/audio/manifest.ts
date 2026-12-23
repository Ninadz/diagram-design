/**
 * Every sound the scenes can trigger. The files are made by
 * `npm run audio -- --only=sfx`; drop in your own under the same names to
 * replace them. `volume` sits each one under the voice, which peaks near -2 dB.
 */
export const SFX = {
  whoosh: { files: ["whoosh"], volume: 0.3 },
  pop: { files: ["pop", "pop-2", "pop-3"], volume: 0.26 },
  riser: { files: ["riser"], volume: 0.26 },
  impact: { files: ["impact"], volume: 0.5 },
  click: { files: ["click", "click-2"], volume: 0.42 },
  chime: { files: ["chime"], volume: 0.3 },
} as const satisfies Record<string, { files: readonly string[]; volume: number }>;

export type SfxName = keyof typeof SFX;

export const sfxFile = (name: SfxName, variant: number): string => {
  const { files } = SFX[name];
  return `audio/sfx/${files[variant % files.length]}.wav`;
};

/** Both the voice and the generated bed are levelled to this. The finished video
 * is brought up to -14 LUFS as the very last step. */
export const VOICE_LUFS = -16;

/** Music level against the voice, in dB. */
export const DUCKING = {
  underSpeech: -22,
  /** Chapter cards and other gaps in the narration. */
  inGaps: -13,
  /** The end screen, once the narrator is done. */
  afterLastWord: -9,
  /** Shorter pauses than this stay ducked, so the bed does not pump. */
  shortestGapSeconds: 0.75,
  attackSeconds: 0.22,
  releaseSeconds: 0.55,
} as const;
