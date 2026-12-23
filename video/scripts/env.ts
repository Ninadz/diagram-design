import { existsSync } from "node:fs";
import path from "node:path";

export const root = path.resolve(import.meta.dirname, "..");

/** Keys and settings from .env. Variables that are already set win. */
export const loadEnv = () => {
  const file = path.join(root, ".env");
  if (existsSync(file)) process.loadEnvFile(file);
};
