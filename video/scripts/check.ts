/**
 * Fast checks on the script, the timings and the audio. Nothing is rendered.
 *
 *   npm run check
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { measureLoudness, measureSeconds } from "../src/audio/generators/ffmpeg.ts";
import { SFX, sfxFile, type SfxName, VOICE_LUFS } from "../src/audio/manifest.ts";
import { END_SCREEN } from "../src/components/EndScreen.tsx";
import { countSpokenWords, toShown } from "../src/script/markup.ts";
import { endScreenCues, timings } from "../src/script/timeline.ts";
import { videoScript } from "../src/script/videoScript.ts";
import { FPS, SAFE, WIDTH } from "../src/theme.ts";
import { root } from "./env.ts";

const WORDS = [1050, 1150] as const;
/** The longest the picture may go without a planned change, in seconds. */
const LONGEST_GAP = 25;
/** YouTube end-screen elements may cover this much of the end, in seconds. */
const END_SCREEN_SECONDS = 15;
const STALE_OPENERS = /hey guys|welcome back|in (this|today's) video|what's up|smash|without further ado/i;

let failed = 0;
const report = (ok: boolean, name: string, detail: string) => {
  if (!ok) failed++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name.padEnd(26)} ${detail}`);
};

const clock = (frame: number) => {
  const seconds = frame / FPS;
  return `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(1).padStart(4, "0")}`;
};

const inPublic = (file: string) => path.join(root, "public", file);

const checkScript = () => {
  const beats = videoScript.scenes.flatMap((scene) => scene.beats);
  const words = beats.reduce((sum, beat) => sum + countSpokenWords(beat.text), 0);
  report(words >= WORDS[0] && words <= WORDS[1], "Script length", `${words} words, wanted ${WORDS.join(" to ")}`);

  const stale = beats.filter((beat) => STALE_OPENERS.test(toShown(beat.text))).map((beat) => beat.id);
  report(stale.length === 0, "No stock phrases", stale.length ? `found in ${stale.join(", ")}` : "none found");
};

const checkTimeline = () => {
  const spoken = videoScript.scenes.flatMap((scene) => scene.beats);
  const timed = timings.scenes.flatMap((scene) => scene.beats);
  const drifted = spoken.filter((beat, i) => {
    const heard = timed[i];
    return heard?.id !== beat.id || heard.words.map((word) => word.text).join(" ") !== toShown(beat.text);
  });
  report(
    drifted.length === 0 && spoken.length === timed.length,
    "Voice matches script",
    drifted.length ? `re-run npm run audio, changed: ${drifted.map((beat) => beat.id).join(", ")}` : `${timed.length} beats`,
  );

  const late = videoScript.scenes.filter((scene, i) => {
    const got = timings.scenes[i];
    return got?.from !== scene.window[0] * FPS || got.durationInFrames !== (scene.window[1] - scene.window[0]) * FPS;
  });
  report(late.length === 0, "Scenes on their marks", late.length ? late.map((scene) => scene.id).join(", ") : `${timings.scenes.length} scenes, ${clock(timings.durationInFrames)}`);

  const changes = spoken.flatMap((beat, i) => (beat.interrupt ? [timed[i]?.from ?? 0] : []));
  const stops = [...changes, timings.durationInFrames];
  const gaps = stops.map((frame, i) => ({ from: stops[i - 1] ?? 0, seconds: (frame - (stops[i - 1] ?? 0)) / FPS }));
  const widest = gaps.reduce((a, b) => (b.seconds > a.seconds ? b : a));
  const average = timings.durationInFrames / FPS / changes.length;
  report(widest.seconds <= LONGEST_GAP, "Pattern interrupts", `${changes.length}, one every ${average.toFixed(1)}s, longest gap ${widest.seconds.toFixed(1)}s at ${clock(widest.from)}`);
};

const checkEndScreen = () => {
  const { subscribeAt, nextAt, recommendedAt } = endScreenCues();
  const ready = Math.max(subscribeAt, nextAt, recommendedAt) + 15;
  const left = (timings.durationInFrames - ready) / FPS;
  report(left >= END_SCREEN_SECONDS, "End screen", `complete at ${clock(ready)}, ${left.toFixed(1)}s before the end`);

  const outside = Object.entries(END_SCREEN).filter(
    ([, box]) => box.x < SAFE.left || box.x + box.w > SAFE.right || box.y < SAFE.top || box.y + box.h > SAFE.bottom,
  );
  report(outside.length === 0, "End screen in safe area", outside.length ? outside.map(([name]) => name).join(", ") : `inside the centre ${Math.round(((SAFE.right - SAFE.left) / WIDTH) * 100)}%`);
};

const checkAudio = async () => {
  const sounds = (Object.keys(SFX) as SfxName[]).flatMap((name) => SFX[name].files.map((_, i) => sfxFile(name, i)));
  const files = [...sounds, timings.music.src, ...timings.scenes.map((scene) => scene.audio.src)];
  const missing = files.filter((file) => !file || !existsSync(inPublic(file)));
  report(missing.length === 0, "Audio files", missing.length ? `missing ${missing.join(", ")}` : `${files.length} present`);
  if (missing.length) return;

  const voices = await Promise.all(
    timings.scenes.map(async ({ id, from, durationInFrames, audio }) => {
      const [seconds, { lufs, peak }] = await Promise.all([measureSeconds(inPublic(audio.src)), measureLoudness(inPublic(audio.src))]);
      return { id, lufs, peak, drift: Math.abs(seconds - audio.durationInSeconds), spare: (from + durationInFrames - audio.from) / FPS - seconds };
    }),
  );
  const wrong = voices.filter((voice) => voice.drift > 0.05 || voice.spare < 0);
  report(wrong.length === 0, "Voice fits its scenes", wrong.length ? wrong.map((voice) => voice.id).join(", ") : `tightest has ${Math.min(...voices.map((voice) => voice.spare)).toFixed(2)}s to spare`);

  const levels = voices.map((voice) => voice.lufs);
  const uneven = voices.filter((voice) => Math.abs(voice.lufs - VOICE_LUFS) > 1.5 || voice.peak > -0.5);
  report(uneven.length === 0, "Voice level", `${Math.min(...levels).toFixed(1)} to ${Math.max(...levels).toFixed(1)} LUFS across scenes, wanted ${VOICE_LUFS}${uneven.length ? `: check ${uneven.map((voice) => voice.id).join(", ")}` : ""}`);
};

checkScript();
checkTimeline();
checkEndScreen();
await checkAudio();
if (failed) {
  console.error(`\n${failed} check${failed > 1 ? "s" : ""} failed`);
  process.exit(1);
}
console.log("\nAll checks passed");
