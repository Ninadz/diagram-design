import { readFile, writeFile } from "node:fs/promises";
import { ffmpeg } from "./ffmpeg.ts";

/** 48 kHz gives exactly 1600 samples per video frame at 30 fps. */
export const SAMPLE_RATE = 48_000;

/** Decode anything ffmpeg can read into mono float samples. */
export const decode = async (
  file: string,
  scratch: string,
  tempo = 1,
): Promise<Float32Array> => {
  const filters = tempo === 1 ? [] : ["-af", `atempo=${tempo.toFixed(4)}`];
  await ffmpeg(
    ...["-i", file, ...filters],
    ...["-ac", "1", "-ar", String(SAMPLE_RATE), "-f", "f32le", scratch],
  );
  const bytes = await readFile(scratch);
  return new Float32Array(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  );
};

export const writeWav = async (file: string, samples: Float32Array) => {
  const data = Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(3, 20); // IEEE float
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 4, 28);
  header.writeUInt16LE(4, 32);
  header.writeUInt16LE(32, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  await writeFile(file, Buffer.concat([header, data]));
};

/**
 * Cut the silence an engine pads its clips with, so pauses are ours to set.
 * Returns the seconds removed from the front, to shift word timings by.
 */
export const trimSilence = (
  samples: Float32Array,
): { samples: Float32Array; trimmedStart: number } => {
  const window = Math.round(SAMPLE_RATE * 0.01);
  let peak = 0;
  for (const value of samples) peak = Math.max(peak, Math.abs(value));
  const threshold = Math.max(peak * 0.012, 1e-4);

  const isLoud = (index: number) => {
    let sum = 0;
    const end = Math.min(index + window, samples.length);
    for (let i = index; i < end; i++) sum += (samples[i] ?? 0) ** 2;
    return Math.sqrt(sum / Math.max(1, end - index)) > threshold;
  };

  let start = 0;
  while (start < samples.length && !isLoud(start)) start += window;
  let end = samples.length;
  while (end > start && !isLoud(end - window)) end -= window;

  const from = Math.max(0, start - Math.round(SAMPLE_RATE * 0.02));
  const to = Math.min(samples.length, end + Math.round(SAMPLE_RATE * 0.06));
  const out = samples.slice(from, to);

  // Short fades so a cut never clicks.
  const fade = Math.min(Math.round(SAMPLE_RATE * 0.008), out.length >> 1);
  for (let i = 0; i < fade; i++) {
    out[i] = (out[i] ?? 0) * (i / fade);
    const j = out.length - 1 - i;
    out[j] = (out[j] ?? 0) * (i / fade);
  }
  return { samples: out, trimmedStart: from / SAMPLE_RATE };
};
