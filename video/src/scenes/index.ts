import type { SceneId } from "../script/videoScript";
import { HookScene } from "./HookScene";
import { MachineScene } from "./MachineScene";
import { OutroScene } from "./OutroScene";
import { SetupScene } from "./SetupScene";
import { StreetScene } from "./StreetScene";
import { SwapScene } from "./SwapScene";
import { TrapScene } from "./TrapScene";

export const SCENES: Record<SceneId, React.FC> = {
  hook: HookScene,
  setup: SetupScene,
  street: StreetScene,
  machine: MachineScene,
  trap: TrapScene,
  swap: SwapScene,
  outro: OutroScene,
};
