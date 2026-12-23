/**
 * Brings a finished render to YouTube's loudness and proves it by measuring
 * the result. The picture is copied, not re-encoded.
 *
 *   npm run normalize                           out/video.mp4 to out/video-14lufs.mp4
 *   npm run normalize -- --in=a.mp4 --out=b.mp4
 *   npm run normalize -- --measure              only measure
 */
import { rename } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { ffmpeg, measureLoudness } from "../src/audio/generators/ffmpeg.ts";
import { root } from "./env.ts";

const TARGET = -14;
/** True peak ceiling in dBTP. AAC can overshoot by a few tenths, so aim lower. */
const CEILING = -1.5;
const LOUDEST_PEAK = -1;
const TOLERANCE = 0.3;

const { values } = parseArgs({
  options: {
    in: { type: "string", default: "out/video.mp4" },
    out: { type: "string", default: "out/video-14lufs.mp4" },
    measure: { type: "boolean" },
  },
});
const input = path.resolve(root, values.in);
const output = path.resolve(root, values.out);

const show = (name: string, { lufs, peak }: { lufs: number; peak: number }) =>
  console.log(`${name.padEnd(7)} ${lufs.toFixed(1)} LUFS, true peak ${peak.toFixed(1)} dBTP`);

const before = await measureLoudness(input);
show("Before", before);
if (values.measure) process.exit(0);

// One fixed gain keeps the balance of the mix. Only the few peaks that would
// then pass the ceiling are limited, at 4x sampling so true peaks count.
const draft = output.replace(/\.mp4$/, ".draft.mp4");
let gain = TARGET - before.lufs;
let ceiling = CEILING;
for (let pass = 1; ; pass++) {
  const limit = (10 ** (ceiling / 20)).toFixed(4);
  await ffmpeg(
    ...["-i", input, "-map", "0:v", "-map", "0:a", "-c:v", "copy"],
    ...["-af", `volume=${gain.toFixed(2)}dB,aresample=192000,alimiter=limit=${limit}:attack=2:release=60:level=false,aresample=48000`],
    ...["-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", draft],
  );
  const after = await measureLoudness(draft);
  const off = TARGET - after.lufs;
  if (Math.abs(off) <= TOLERANCE && after.peak <= LOUDEST_PEAK) {
    await rename(draft, output);
    show("After", after);
    console.log(`Wrote ${path.relative(root, output)}`);
    break;
  }
  if (pass === 3) {
    show("After", after);
    console.error(`Could not reach ${TARGET} LUFS within ${TOLERANCE} and stay under ${LOUDEST_PEAK} dBTP. The last try is in ${path.relative(root, draft)}`);
    process.exit(1);
  }
  gain += off;
  if (after.peak > LOUDEST_PEAK) ceiling -= after.peak - LOUDEST_PEAK + 0.1;
}
