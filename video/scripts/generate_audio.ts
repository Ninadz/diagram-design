/**
 * Audio pipeline: voiceover, sound effects, music, and the timings the whole
 * video is cut to.
 *
 *   npm run audio                     everything
 *   npm run audio -- --provider=piper force an engine
 *   npm run audio -- --only=vo        vo | sfx | music, comma separated
 */
import { existsSync } from "node:fs";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import {
  alignTokens,
  estimateTokens,
  type TimedToken,
} from "../src/audio/generators/align.ts";
import {
  assertFfmpeg,
  ffmpeg,
  measureLoudness,
  measureSeconds,
} from "../src/audio/generators/ffmpeg.ts";
import { chooseProvider, python, type Provider } from "../src/audio/generators/tts.ts";
import {
  decode,
  SAMPLE_RATE,
  trimSilence,
  writeWav,
} from "../src/audio/generators/wav.ts";
import { VOICE_LUFS } from "../src/audio/manifest.ts";
import { parseMarkup, toSpoken } from "../src/script/markup.ts";
import type { Timings } from "../src/script/timeline.ts";
import { videoScript, type SceneScript } from "../src/script/videoScript.ts";

const root = path.resolve(import.meta.dirname, "..");
const publicDir = path.join(root, "public");
const timingsFile = path.join(root, "src/script/timings.json");
const generatedMusic = "audio/music/generated-bed.mp3";

const FPS = 30;
const SAMPLES_PER_FRAME = SAMPLE_RATE / FPS;
/** A normal breath between two beats, in seconds. */
const BREATH = 0.34;
/** How far a breath may be squeezed or stretched before the pace changes. */
const BREATH_RANGE = [0.6, 1.55] as const;
/** How far the voice may be pushed from its natural pace, in percent. */
const RATE_RANGE = [-12, 20] as const;
/** Up to here a clip is retimed locally, which is inaudible and costs nothing. */
const LOCAL_TEMPO = [0.94, 1.06] as const;

type SpokenBeat = {
  id: string;
  pause: number;
  samples: Float32Array;
  tokens: TimedToken[];
  estimated: boolean;
};

const clamp = (value: number, [min, max]: readonly [number, number]) =>
  Math.min(max, Math.max(min, value));

const round = (value: number, digits = 3) => Number(value.toFixed(digits));

const speakScene = async (
  scene: SceneScript,
  provider: Provider,
  rate: number,
  retime: number,
  scratchDir: string,
): Promise<SpokenBeat[]> => {
  const clips = await provider.synthesise(
    scene.beats.map((beat) => ({ id: beat.id, text: toSpoken(beat.text), rate })),
  );
  return Promise.all(
    scene.beats.map(async (beat, i) => {
      const clip = clips[i]!;
      const tempo = clip.tempo * retime;
      const raw = await decode(clip.file, path.join(scratchDir, `${beat.id}.f32`), tempo);
      const { samples, trimmedStart } = trimSilence(raw);
      const duration = samples.length / SAMPLE_RATE;
      const tokens = parseMarkup(beat.text);
      const shifted = clip.words?.map((word) => ({
        ...word,
        start: Math.max(0, word.start / tempo - trimmedStart),
        end: Math.min(duration, word.end / tempo - trimmedStart),
      }));
      return {
        id: beat.id,
        pause: beat.pause,
        samples,
        tokens: shifted
          ? alignTokens(tokens, shifted, duration)
          : estimateTokens(tokens, duration),
        estimated: !shifted,
      };
    }),
  );
};

/**
 * Speak a scene so that it fills its window. Pauses stretch first; the voice
 * only speeds up or slows down when pauses alone cannot absorb the difference.
 */
const fitScene = async (scene: SceneScript, provider: Provider, scratchDir: string) => {
  const window = scene.window[1] - scene.window[0];
  const isLast = scene === videoScript.scenes.at(-1);
  const available = window - scene.lead - scene.tail;
  const gapWeights = scene.beats.slice(0, -1).map((beat) => beat.pause * BREATH);
  const restingGap = gapWeights.reduce((a, b) => a + b, 0);

  const speechSeconds = (beats: SpokenBeat[]) =>
    beats.reduce((sum, beat) => sum + beat.samples.length / SAMPLE_RATE, 0);

  let rate = scene.rate;
  let retime = 1;
  let beats = await speakScene(scene, provider, rate, retime, scratchDir);
  for (let attempt = 0; attempt < 3; attempt++) {
    const speech = speechSeconds(beats);
    const stretch = (available - speech) / restingGap;
    // The last scene hands its slack to the end screen instead of slowing down.
    if (stretch >= BREATH_RANGE[0] && (isLast || stretch <= BREATH_RANGE[1])) break;
    const wanted = (retime * speech) / (available - restingGap);
    const nextRate = clamp(Math.round((1 + rate / 100) * wanted * 100 - 100), RATE_RANGE);
    const askAgain = wanted !== clamp(wanted, LOCAL_TEMPO) && nextRate !== rate;
    if (askAgain) rate = nextRate;
    retime = askAgain ? 1 : clamp(wanted, LOCAL_TEMPO);
    beats = await speakScene(scene, provider, rate, retime, scratchDir);
  }

  const stretch = clamp(
    (available - speechSeconds(beats)) / restingGap,
    isLast ? [BREATH_RANGE[0], 1] : BREATH_RANGE,
  );

  // Every beat starts exactly on a video frame.
  const sceneFrames = window * FPS;
  const leadFrames = Math.round(scene.lead * FPS);
  let frame = 0;
  const placed = beats.map((beat, i) => {
    const from = frame;
    const seconds = beat.samples.length / SAMPLE_RATE;
    frame += Math.ceil((seconds + (gapWeights[i] ?? 0) * stretch) * FPS);
    return { ...beat, from, seconds };
  });
  const last = placed.at(-1)!;
  const spokenFrames = last.from + Math.ceil(last.seconds * FPS);
  if (leadFrames + spokenFrames > sceneFrames) {
    const over = (leadFrames + spokenFrames - sceneFrames) / FPS;
    throw new Error(
      `Scene "${scene.id}" runs ${over.toFixed(1)}s past its window even at ${rate}% speed. Cut some words.`,
    );
  }

  const track = new Float32Array(spokenFrames * SAMPLES_PER_FRAME);
  for (const beat of placed) {
    track.set(
      beat.samples.subarray(0, track.length - beat.from * SAMPLES_PER_FRAME),
      beat.from * SAMPLES_PER_FRAME,
    );
  }
  const pace = Math.round((1 + rate / 100) * retime * 100 - 100);
  return { scene, pace, stretch, leadFrames, sceneFrames, placed, track };
};

const VOICE_CHAIN = [
  "highpass=f=70",
  "equalizer=f=240:t=q:w=1:g=-1.5",
  "equalizer=f=3600:t=q:w=1.1:g=1.8",
  "acompressor=threshold=-21dB:ratio=2.6:attack=7:release=130",
].join(",");

const makeVoiceover = async (forcedProvider?: string): Promise<Omit<Timings, "music">> => {
  const provider = await chooseProvider(forcedProvider);
  console.log(`Voice: ${provider.name} (${provider.voice})`);

  const scratchDir = path.join(root, ".cache", "scratch");
  const voiceDir = path.join(publicDir, "audio/vo");
  await rm(scratchDir, { recursive: true, force: true });
  await Promise.all([scratchDir, voiceDir].map((d) => mkdir(d, { recursive: true })));

  // One scene at a time, so a rate-limited engine is never flooded.
  const fitted = [];
  for (const scene of videoScript.scenes) {
    console.log(`  speaking ${scene.id}…`);
    fitted.push(await fitScene(scene, provider, scratchDir));
  }

  // One gain for the whole read, so scenes keep their relative level.
  const processed = await Promise.all(
    fitted.map(async ({ scene, track }, i) => {
      const raw = path.join(scratchDir, `${scene.id}.wav`);
      const clean = path.join(scratchDir, `${scene.id}-clean.wav`);
      await writeWav(raw, track);
      await ffmpeg("-i", raw, "-af", VOICE_CHAIN, "-c:a", "pcm_f32le", clean);
      const name = `${String(i + 1).padStart(2, "0")}-${scene.id}.mp3`;
      return { clean, name };
    }),
  );
  const listFile = path.join(scratchDir, "all.txt");
  await writeFile(listFile, processed.map((p) => `file '${p.clean}'`).join("\n"));
  const whole = path.join(scratchDir, "all.wav");
  await ffmpeg("-f", "concat", "-safe", "0", "-i", listFile, "-c", "copy", whole);
  const gain = VOICE_LUFS - (await measureLoudness(whole)).lufs;

  for (const old of await readdir(voiceDir)) await rm(path.join(voiceDir, old));
  await Promise.all(
    processed.map(({ clean, name }) =>
      ffmpeg(
        ...["-i", clean, "-af", `volume=${gain.toFixed(2)}dB,alimiter=limit=0.82:level=false`],
        ...["-ar", String(SAMPLE_RATE), "-ac", "1", "-c:a", "libmp3lame", "-b:a", "112k"],
        path.join(voiceDir, name),
      ),
    ),
  );

  const scenes: Timings["scenes"] = [];
  let sceneFrom = 0;
  for (const [i, { scene, pace, stretch, leadFrames, sceneFrames, placed }] of fitted.entries()) {
    const file = `audio/vo/${processed[i]!.name}`;
    const measured = await measureSeconds(path.join(publicDir, file));
    const audioFrom = sceneFrom + leadFrames;
    scenes.push({
      id: scene.id,
      from: sceneFrom,
      durationInFrames: sceneFrames,
      audio: { src: file, from: audioFrom, durationInSeconds: round(measured) },
      beats: placed.map((beat, j) => {
        const next = placed[j + 1];
        const from = audioFrom + beat.from;
        const until = next ? audioFrom + next.from : sceneFrom + sceneFrames;
        return {
          id: beat.id,
          from,
          durationInFrames: until - from,
          speechFrames: Math.ceil(beat.seconds * FPS),
          estimated: beat.estimated,
          words: beat.tokens.map((token) => ({
            text: token.text,
            emphasis: token.emphasis,
            start: round(token.start),
            end: round(token.end),
          })),
        };
      }),
    });
    const wpm = (placed.reduce((n, b) => n + b.tokens.length, 0) / (sceneFrames / FPS)) * 60;
    console.log(
      `  ${scene.id.padEnd(8)} ${(sceneFrames / FPS).toFixed(1).padStart(5)}s  voice ${measured.toFixed(1).padStart(5)}s  pace ${String(pace).padStart(3)}%  breath x${stretch.toFixed(2)}  ~${wpm.toFixed(0)} wpm`,
    );
    sceneFrom += sceneFrames;
  }

  return {
    fps: FPS,
    durationInFrames: sceneFrom,
    voice: { provider: provider.name, name: provider.voice },
    scenes,
  };
};

const makeSfx = async () => {
  const out = path.join(publicDir, "audio/sfx");
  await mkdir(out, { recursive: true });
  process.stdout.write(await python([path.join(root, "src/audio/generators/sfx.py"), out]));
};

/** Your own track wins. Without one, a bed is composed to the timeline. */
const makeMusic = async (): Promise<Timings["music"]> => {
  const dir = path.join(publicDir, "audio/music");
  await mkdir(dir, { recursive: true });
  const own = (await readdir(dir)).find(
    (file) => /\.(mp3|wav|m4a)$/i.test(file) && !file.startsWith("generated-"),
  );
  if (!own) {
    const scratchDir = path.join(root, ".cache", "scratch");
    await mkdir(scratchDir, { recursive: true });
    const bed = path.join(scratchDir, "bed.wav");
    const composer = path.join(root, "src/audio/generators/music.py");
    process.stdout.write(await python([composer, timingsFile, bed]));
    const gain = VOICE_LUFS - (await measureLoudness(bed)).lufs;
    await ffmpeg(
      ...["-i", bed, "-af", `volume=${gain.toFixed(2)}dB`, "-c:a", "libmp3lame", "-b:a", "128k"],
      path.join(publicDir, generatedMusic),
    );
  }
  const src = own ? `audio/music/${own}` : generatedMusic;
  const file = path.join(publicDir, src);
  const [seconds, { lufs }] = await Promise.all([measureSeconds(file), measureLoudness(file)]);
  console.log(`Music: ${src} (${seconds.toFixed(0)}s, ${lufs.toFixed(1)} LUFS)`);
  return { src, generated: !own, durationInSeconds: round(seconds), lufs: round(lufs, 1) };
};

const main = async () => {
  const { values } = parseArgs({
    options: { provider: { type: "string" }, only: { type: "string" } },
  });
  const envFile = path.join(root, ".env");
  if (existsSync(envFile)) process.loadEnvFile(envFile);

  const steps = new Set((values.only ?? "vo,sfx,music").split(","));
  console.log(await assertFfmpeg());

  const { default: previous } = existsSync(timingsFile)
    ? ((await import(timingsFile, { with: { type: "json" } })) as { default: Timings })
    : { default: null };
  if (!steps.has("vo") && !previous) throw new Error("Run the voiceover step first.");

  const silence = { src: "", generated: true, durationInSeconds: 0, lufs: 0 };
  let timings: Timings = previous ?? {
    fps: FPS,
    durationInFrames: 0,
    voice: { provider: "edge", name: "" },
    scenes: [],
    music: silence,
  };
  const save = () => writeFile(timingsFile, `${JSON.stringify(timings, null, 1)}\n`);

  if (steps.has("vo")) {
    timings = { ...(await makeVoiceover(values.provider)), music: timings.music };
    await save();
  }
  if (steps.has("sfx")) await makeSfx();
  if (steps.has("music")) {
    timings = { ...timings, music: await makeMusic() };
    await save();
  }
  const total = timings.durationInFrames / timings.fps;
  console.log(`Total: ${total.toFixed(1)}s, ${timings.durationInFrames} frames → src/script/timings.json`);
  console.log(`CPU threads available for rendering: ${os.availableParallelism()}`);
};

main().catch((error: Error) => {
  console.error(`\n${error.message}`);
  process.exit(1);
});
