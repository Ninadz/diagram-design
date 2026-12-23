import { useAudioData } from "@remotion/media-utils";
import { staticFile } from "remotion";
import { sceneTiming } from "../script/timeline";
import type { SceneId } from "../script/videoScript";
import { color, FPS } from "../theme";
import { useVideoFrame } from "./clock";
import { times } from "./motion";

const PITCH = 15;
/** Video frames per bar. Fixed slices keep a bar's height as it scrolls past. */
const SLICE = 2;

/** A waveform that scrolls with the narration itself. */
export const VoiceBars: React.FC<{ scene: SceneId; width: number; height: number }> = ({ scene, width, height }) => {
  const { src, from } = sceneTiming(scene).audio;
  const audio = useAudioData(staticFile(src));
  const frame = Math.max(0, useVideoFrame() - from);
  const bars = Math.ceil(width / PITCH) + 1;
  if (!audio) return <svg width={width} height={height} />;

  const [wave] = audio.channelWaveforms;
  const samples = Math.round((SLICE / FPS) * audio.sampleRate);
  const loudness = (slice: number) => {
    if (!wave || slice < 0) return 0;
    let sum = 0;
    for (let i = slice * samples; i < (slice + 1) * samples; i += 8) sum += (wave[i] ?? 0) ** 2;
    return Math.min(1, Math.sqrt(sum / (samples / 8)) * 4.2);
  };
  const now = Math.floor(frame / SLICE);
  const scroll = ((frame % SLICE) / SLICE) * PITCH;
  return (
    <svg width={width} height={height}>
      {times(bars, (i) => {
        const tall = 10 + (height - 12) * loudness(now - i);
        return (
          <rect key={now - i} x={width - 8 - i * PITCH - scroll + PITCH} y={(height - tall) / 2} width={8} height={tall} rx={4} fill={color.human} opacity={1 - 0.6 * (i / bars)} />
        );
      })}
    </svg>
  );
};
