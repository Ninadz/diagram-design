import { Html5Audio, Sequence, staticFile } from "remotion";
import { musicVolume } from "../audio/ducking";
import { timings } from "../script/timeline";

const volumes = musicVolume(timings);

/** Narration, one clip per scene, over a bed that ducks out of its way. */
export const Soundtrack: React.FC<{ music: boolean }> = ({ music }) => (
  <>
    {timings.scenes.map(({ id, audio }) => (
      <Sequence key={id} from={audio.from} layout="none" name={`Voice: ${id}`}>
        <Html5Audio src={staticFile(audio.src)} />
      </Sequence>
    ))}
    {music ? (
      <Html5Audio
        src={staticFile(timings.music.src)}
        volume={(frame) => volumes[frame] ?? 0}
        loopVolumeCurveBehavior="extend"
        loop
      />
    ) : null}
  </>
);
