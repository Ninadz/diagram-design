import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const MAX_BUFFER = 64 * 1024 * 1024;

export const run = async (
  command: string,
  args: string[],
): Promise<{ stdout: string; stderr: string }> => {
  try {
    return await execFileAsync(command, args, { maxBuffer: MAX_BUFFER });
  } catch (error) {
    const { stderr, message } = error as { stderr?: string; message: string };
    const detail = (stderr || message).trim().split("\n").slice(-6).join("\n");
    throw new Error(`${command} failed:\n${detail}`);
  }
};

export const ffmpeg = (...args: string[]) =>
  run("ffmpeg", ["-hide_banner", "-nostdin", "-y", ...args]);

export const assertFfmpeg = async (): Promise<string> => {
  try {
    const { stdout } = await run("ffmpeg", ["-version"]);
    await run("ffprobe", ["-version"]);
    return stdout.split("\n")[0] ?? "ffmpeg";
  } catch {
    throw new Error(
      "ffmpeg and ffprobe must be on your PATH. macOS: brew install ffmpeg. Debian/Ubuntu: apt install ffmpeg. Windows: winget install ffmpeg.",
    );
  }
};

/** Duration of the decoded audio, not what the container header claims. */
export const measureSeconds = async (file: string): Promise<number> => {
  const { stdout } = await run("ffprobe", [
    ...["-v", "error", "-select_streams", "a:0", "-count_packets"],
    ...["-show_entries", "stream=duration", "-of", "csv=p=0", file],
  ]);
  const seconds = Number.parseFloat(stdout);
  if (!Number.isFinite(seconds) || seconds <= 0) {
    throw new Error(`Could not measure ${file}`);
  }
  return seconds;
};

/** Integrated loudness (LUFS) and true peak (dBTP). Skips the picture in a video. */
export const measureLoudness = async (
  file: string,
): Promise<{ lufs: number; peak: number }> => {
  const { stderr } = await ffmpeg(
    ...["-i", file, "-map", "0:a:0", "-af", "ebur128=peak=true:framelog=verbose"],
    ...["-f", "null", "-"],
  );
  const summary = stderr.slice(stderr.lastIndexOf("Summary:"));
  const lufs = Number.parseFloat(/I:\s+(-?[\d.]+) LUFS/.exec(summary)?.[1] ?? "");
  const peak = Number.parseFloat(/Peak:\s+(-?[\d.]+) dBFS/.exec(summary)?.[1] ?? "");
  if (!Number.isFinite(lufs)) throw new Error(`No loudness reading for ${file}`);
  return { lufs, peak };
};
