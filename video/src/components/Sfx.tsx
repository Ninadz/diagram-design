import { Html5Audio, random, Sequence, staticFile } from "remotion";
import { SFX, sfxFile, type SfxName } from "../audio/manifest";
import { useOrigin } from "./clock";

/** Plays a sound at an absolute video frame. Variants are picked by the frame. */
export const Sfx: React.FC<{ name: SfxName; at: number; volume?: number }> = ({
  name,
  at,
  volume = 1,
}) => {
  const from = Math.round(at) - useOrigin();
  if (from < 0) return null;
  const variant = Math.floor(random(`${name}-${at}`) * 97);
  return (
    <Sequence from={from} durationInFrames={90} layout="none" name={`♪ ${name}`}>
      <Html5Audio src={staticFile(sfxFile(name, variant))} volume={SFX[name].volume * volume} />
    </Sequence>
  );
};
