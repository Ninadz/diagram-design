/** Installs the Python tools behind the voice, effects and music into .venv. */
import { spawnSync } from "node:child_process";
import { findPython, systemPython } from "../src/audio/generators/tts.ts";
import { root } from "./env.ts";

const run = (command: string, ...args: string[]) => {
  const { status, error } = spawnSync(command, args, { cwd: root, stdio: "inherit" });
  if (error) console.error(`Could not start ${command}. Is Python 3.10 or newer installed?`);
  if (status !== 0) process.exit(status ?? 1);
};

run(systemPython, "-m", "venv", ".venv");
run(findPython(), "-m", "pip", "install", "-r", "requirements.txt");
