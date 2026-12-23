/**
 * Stills for checking the video by eye.
 *
 *   npm run stills                      one frame per beat, as contact sheets
 *   npm run stills -- --beats=h1,b6     several frames through these beats
 *   npm run stills -- --scenes          one full-size PNG per scene
 *   npm run stills -- --frames=0,45,90  exact frames
 *   add --safe to draw the safe area, --out=dir to write elsewhere
 *
 * out/stills is emptied first. A folder you name with --out never is.
 */
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { ffmpeg } from "../src/audio/generators/ffmpeg.ts";
import timings from "../src/script/timings.json" with { type: "json" };
import { loadEnv, root } from "./env.ts";

const OWN_FOLDER = path.join(root, "out/stills");
const WORKERS = 4;
const PER_SHEET = 12;

type Shot = { name: string; frame: number };

const beats = timings.scenes.flatMap((scene) => scene.beats);

const pick = (values: { beats?: string; frames?: string; scenes?: boolean }): Shot[] => {
  if (values.frames) {
    return values.frames.split(",").map((f) => ({ name: `f${f.padStart(5, "0")}`, frame: Number(f) }));
  }
  if (values.scenes) {
    return timings.scenes.map((scene, i) => {
      const beat = scene.beats[Math.floor(scene.beats.length / 2)]!;
      return { name: `${i + 1}-${scene.id}`, frame: beat.from + Math.round(beat.durationInFrames * 0.9) };
    });
  }
  if (values.beats) {
    return values.beats.split(",").flatMap((id) => {
      const beat = beats.find((b) => b.id === id);
      if (!beat) throw new Error(`No beat called "${id}"`);
      return [0.03, 0.22, 0.42, 0.62, 0.82, 0.97].map((share, i) => ({
        name: `${id}-${i}`,
        frame: beat.from + Math.round(beat.durationInFrames * share),
      }));
    });
  }
  return beats.map((beat) => ({
    name: beat.id,
    frame: beat.from + Math.round(Math.min(beat.durationInFrames * 0.72, beat.speechFrames)),
  }));
};

const main = async () => {
  const { values } = parseArgs({
    options: {
      beats: { type: "string" },
      frames: { type: "string" },
      scenes: { type: "boolean" },
      safe: { type: "boolean" },
      out: { type: "string", default: OWN_FOLDER },
      comp: { type: "string", default: "Video" },
    },
  });
  const shots = pick(values);
  const out = path.resolve(root, values.out);
  if (out === OWN_FOLDER) await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });

  loadEnv();
  const browserExecutable = process.env.REMOTION_CHROME || null;
  const chromiumOptions = process.platform === "linux" ? { gl: "angle-egl" as const } : {};
  const [serveUrl, puppeteerInstance] = await Promise.all([
    bundle({ entryPoint: path.join(root, "src/index.ts"), symlinkPublicDir: true }),
    openBrowser("chrome", { browserExecutable, chromiumOptions }),
  ]);
  const inputProps = { showSafeArea: Boolean(values.safe) };
  const shared = { serveUrl, puppeteerInstance, browserExecutable, inputProps };
  const composition = await selectComposition({ ...shared, id: values.comp });

  const fullSize = Boolean(values.scenes);
  const queue = [...shots];
  const extension = fullSize ? "png" : "jpg";
  await Promise.all(
    Array.from({ length: WORKERS }, async () => {
      for (let shot = queue.shift(); shot; shot = queue.shift()) {
        await renderStill({
          ...shared,
          composition,
          frame: Math.min(shot.frame, composition.durationInFrames - 1),
          output: path.join(out, `${shot.name}.${extension}`),
          imageFormat: fullSize ? "png" : "jpeg",
          scale: fullSize ? 1 : 0.5,
        });
      }
    }),
  );
  await puppeteerInstance.close({ silent: true });

  if (!fullSize) {
    const sheets = Array.from({ length: Math.ceil(shots.length / PER_SHEET) }, async (_sheet, i) => {
      const page = shots.slice(i * PER_SHEET, (i + 1) * PER_SHEET);
      const columns = page.length > 4 ? 3 : 2;
      const slots = Math.ceil(page.length / columns) * columns;
      const cells = Array.from({ length: slots }, (_, n) => `${(n % columns) * 640}_${Math.floor(n / columns) * 360}`);
      const cell = (shot: Shot, n: number, label: boolean) =>
        [
          `[${n}]scale=636:356,pad=640:360:2:2:gray`,
          ...(label ? [`drawtext=text='${shot.name} @${shot.frame}':x=8:y=338:fontsize=15:fontcolor=white:box=1:boxcolor=black@0.7`] : []),
        ].join(",") + `[s${n}]`;
      const graph = (label: boolean) =>
        [
          ...cells.map((_, n) => (page[n] ? cell(page[n], n, label) : `color=black:s=640x360:d=1[s${n}]`)),
          `${cells.map((_, n) => `[s${n}]`).join("")}xstack=inputs=${slots}:layout=${cells.join("|")}`,
        ].join(";");
      const draw = (label: boolean) =>
        ffmpeg(
          ...page.flatMap((shot) => ["-i", path.join(out, `${shot.name}.jpg`)]),
          ...["-filter_complex", graph(label), "-frames:v", "1", "-q:v", "3", path.join(out, `sheet-${i + 1}.jpg`)],
        );
      // Some ffmpeg builds cannot draw text. The sheet is still useful without it.
      await draw(true).catch(() => draw(false));
    });
    await Promise.all(sheets);
  }
  console.log(`${shots.length} stills in ${path.relative(root, out)}/`);
};

main().catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});
