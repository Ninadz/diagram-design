import type { SceneId } from "../script/videoScript";
import { HookScene } from "./HookScene";
import { SetupScene } from "./SetupScene";
import { StreetScene } from "./StreetScene";

const Soon: React.FC = () => null;

export const SCENES: Record<SceneId, React.FC> = {
  hook: HookScene,
  setup: SetupScene,
  street: StreetScene,
  machine: Soon,
  trap: Soon,
  swap: Soon,
  outro: Soon,
};
