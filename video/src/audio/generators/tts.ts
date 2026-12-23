import { spawn } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { createInterface } from "node:readline";
import type { TimedText } from "./align.ts";

export type ProviderName = "elevenlabs" | "openai" | "edge" | "piper";

export type Job = {
  id: string;
  text: string;
  /** Speaking-rate offset in percent. */
  rate: number;
};

export type Clip = {
  id: string;
  file: string;
  /** Null when the engine gives audio only. */
  words: TimedText[] | null;
  /** Speed the caller still has to apply, for engines with no rate control. */
  tempo: number;
};

export type Provider = {
  name: ProviderName;
  voice: string;
  synthesise: (jobs: Job[]) => Promise<Clip[]>;
};

const env = (name: string, fallback = "") => process.env[name]?.trim() || fallback;

const here = import.meta.dirname;
const projectRoot = path.resolve(here, "../../..");
const cacheDir = path.join(projectRoot, ".cache", "tts");

export const systemPython = process.platform === "win32" ? "python" : "python3";

export const findPython = (): string => {
  const candidates = [
    env("PYTHON"),
    path.join(projectRoot, ".venv", "bin", "python"),
    path.join(projectRoot, ".venv", "Scripts", "python.exe"),
  ].filter(Boolean);
  return candidates.find((candidate) => existsSync(candidate)) ?? systemPython;
};

export const python = (
  args: string[],
  stdin = "",
  onLine?: (line: string) => void,
): Promise<string> =>
  new Promise((resolve, reject) => {
    const child = spawn(findPython(), args, { cwd: projectRoot });
    // Ctrl-C on the pipeline must not leave the helper running on its own.
    const stop = () => child.kill();
    process.once("exit", stop);
    child.once("close", () => process.off("exit", stop));
    let stdout = "";
    let stderr = "";
    if (onLine) createInterface({ input: child.stdout }).on("line", onLine);
    else child.stdout.on("data", (data) => (stdout += data));
    child.stderr.on("data", (data) => (stderr += data));
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0
        ? resolve(stdout)
        : reject(new Error(stderr.trim().split("\n").slice(-4).join("\n"))),
    );
    child.stdin.end(stdin);
  });

/** Same text, voice and rate never costs a second request. */
const withCache =
  (
    provider: ProviderName,
    signature: string,
    extension: string,
    /** Must call `done` for each clip as it finishes, so none is lost. */
    make: (
      jobs: (Job & { out: string })[],
      done: (clip: Omit<Clip, "file">) => void,
    ) => Promise<unknown>,
  ) =>
  async (jobs: Job[]): Promise<Clip[]> => {
    await mkdir(cacheDir, { recursive: true });
    const planned = jobs.map((job) => {
      const key = createHash("sha1")
        .update([provider, signature, job.rate, job.text].join("\u0000"))
        .digest("hex")
        .slice(0, 16);
      const out = path.join(cacheDir, `${job.id}-${key}.${extension}`);
      return { ...job, out, meta: `${out}.json` };
    });
    const isMissing = (p: { meta: string; out: string }) =>
      !existsSync(p.meta) || !existsSync(p.out);
    const missing = planned.filter(isMissing);
    if (missing.length > 0) {
      await make(missing, (clip) => {
        const job = missing.find((m) => m.id === clip.id);
        if (job) writeFileSync(job.meta, JSON.stringify(clip));
      });
      const lost = missing.filter(isMissing).map((m) => m.id);
      if (lost.length > 0) throw new Error(`${provider} returned nothing for ${lost.join(", ")}`);
    }
    return Promise.all(
      planned.map(async (job) => ({
        ...(JSON.parse(await readFile(job.meta, "utf8")) as Omit<Clip, "file">),
        id: job.id,
        file: job.out,
      })),
    );
  };

const inBatches = async <T>(
  items: T[],
  size: number,
  work: (item: T) => Promise<void>,
): Promise<void> => {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map(work));
  }
};

const request = async (url: string, init: RequestInit): Promise<Response> => {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, init);
    if (response.ok) return response;
    const retryable = response.status === 429 || response.status >= 500;
    if (!retryable || attempt === 3) {
      const body = (await response.text()).slice(0, 300);
      const hint = [401, 402, 403, 429].includes(response.status)
        ? "\nCheck the key and the credit on it, or use the free voice: npm run audio -- --provider=edge"
        : "";
      throw new Error(`${new URL(url).host} answered ${response.status}: ${body}${hint}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1)));
  }
};

const elevenLabs = (): Provider => {
  const base = env("ELEVENLABS_BASE_URL", "https://api.elevenlabs.io");
  const voice = env("ELEVENLABS_VOICE_ID", "nPczCjzI2devNBz1zQrb");
  const model = env("ELEVENLABS_MODEL", "eleven_multilingual_v2");
  // The API accepts 0.7 to 1.2; anything past that is left to `tempo`.
  const splitSpeed = (rate: number) => {
    const wanted = 1 + rate / 100;
    const speed = Math.min(1.2, Math.max(0.7, wanted));
    return { speed, tempo: wanted / speed };
  };
  return {
    name: "elevenlabs",
    voice,
    synthesise: withCache("elevenlabs", `${voice}/${model}`, "mp3", (jobs, done) =>
      inBatches(jobs, 3, async (job) => {
        const { speed, tempo } = splitSpeed(job.rate);
        const response = await request(
          `${base}/v1/text-to-speech/${voice}/with-timestamps?output_format=mp3_44100_128`,
          {
            method: "POST",
            headers: {
              "xi-api-key": env("ELEVENLABS_API_KEY"),
              "content-type": "application/json",
            },
            body: JSON.stringify({
              text: job.text,
              model_id: model,
              voice_settings: {
                stability: 0.45,
                similarity_boost: 0.8,
                style: 0.25,
                use_speaker_boost: true,
                speed,
              },
            }),
          },
        );
        const data = (await response.json()) as {
          audio_base64: string;
          alignment: {
            characters: string[];
            character_start_times_seconds: number[];
            character_end_times_seconds: number[];
          };
        };
        await writeFile(job.out, Buffer.from(data.audio_base64, "base64"));
        const { characters, ...times } = data.alignment;
        const words = characters.map((text, i) => ({
          text,
          start: times.character_start_times_seconds[i] ?? 0,
          end: times.character_end_times_seconds[i] ?? 0,
        }));
        done({ id: job.id, words, tempo });
      }),
    ),
  };
};

const openAi = (): Provider => {
  const base = env("OPENAI_BASE_URL", "https://api.openai.com/v1");
  const voice = env("OPENAI_TTS_VOICE", "ash");
  const model = env("OPENAI_TTS_MODEL", "gpt-4o-mini-tts");
  const headers = { authorization: `Bearer ${env("OPENAI_API_KEY")}` };
  return {
    name: "openai",
    voice,
    synthesise: withCache("openai", `${voice}/${model}`, "mp3", (jobs, done) =>
      inBatches(jobs, 3, async (job) => {
        const speech = await request(`${base}/audio/speech`, {
          method: "POST",
          headers: { ...headers, "content-type": "application/json" },
          body: JSON.stringify({
            model,
            voice,
            input: job.text,
            response_format: "mp3",
            // tts-1 rejects `instructions`; the newer models use it for tone.
            ...(model.startsWith("tts-1")
              ? {}
              : {
                  instructions:
                    "Documentary explainer narrator. Curious, quick, dry wit, confident. Never salesy.",
                }),
          }),
        });
        const audio = Buffer.from(await speech.arrayBuffer());
        await writeFile(job.out, audio);

        // Speech comes back without timings, so listen to it to get them.
        const form = new FormData();
        form.append("file", new Blob([audio], { type: "audio/mpeg" }), "line.mp3");
        form.append("model", "whisper-1");
        form.append("response_format", "verbose_json");
        form.append("timestamp_granularities[]", "word");
        const heard = await request(`${base}/audio/transcriptions`, {
          method: "POST",
          headers,
          body: form,
        });
        const { words } = (await heard.json()) as {
          words?: { word: string; start: number; end: number }[];
        };
        done({
          id: job.id,
          words: words?.map(({ word, start, end }) => ({ text: word, start, end })) ?? null,
          tempo: 1 + job.rate / 100,
        });
      }),
    ),
  };
};

const bridge = (
  name: "edge" | "piper",
  voice: string,
  extension: string,
  args: string[],
): Provider => ({
  name,
  voice,
  synthesise: withCache(name, voice, extension, (jobs, done) =>
    python(
      [path.join(here, `${name}_bridge.py`), ...args],
      JSON.stringify(jobs.map((job) => ({ ...job, voice, rate: Math.round(job.rate) }))),
      (line) => {
        const clip = JSON.parse(line) as { id: string; words: TimedText[] | null };
        done({ ...clip, tempo: 1 });
      },
    ),
  ),
});

const edge = () =>
  bridge("edge", env("EDGE_VOICE", "en-US-AndrewMultilingualNeural"), "mp3", []);

const piper = () =>
  bridge("piper", env("PIPER_VOICE", "en_US-ryan-high"), "wav", [
    path.join(projectRoot, ".cache", "piper"),
  ]);

const makers = { elevenlabs: elevenLabs, openai: openAi, edge, piper };

const isProviderName = (name: string): name is ProviderName => name in makers;

/** Paid engines when a key is set, then edge-tts, then piper. */
export const chooseProvider = async (forced?: string): Promise<Provider> => {
  const wanted = forced || env("TTS_PROVIDER");
  if (wanted) {
    if (!isProviderName(wanted)) {
      throw new Error(`Unknown TTS provider "${wanted}". Use ${Object.keys(makers).join(", ")}.`);
    }
    return makers[wanted]();
  }
  if (env("ELEVENLABS_API_KEY")) return elevenLabs();
  if (env("OPENAI_API_KEY")) return openAi();

  const probe = edge();
  try {
    await probe.synthesise([{ id: "probe", text: "Ready.", rate: 0 }]);
    return probe;
  } catch (error) {
    console.warn(`edge-tts is not usable (${(error as Error).message.split("\n").at(-1)}).`);
    console.warn("Falling back to piper, which runs offline. Word timings will be estimated.");
    return piper();
  }
};
