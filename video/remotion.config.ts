import { existsSync } from "node:fs";
import { Config } from "@remotion/cli/config";

if (existsSync(".env")) process.loadEnvFile(".env");

Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(94);
// What YouTube and players expect of HD video. Without it the colours shift.
Config.setColorSpace("bt709");
Config.setOverwriteOutput(true);
if (process.platform === "linux") Config.setChromiumOpenGlRenderer("angle-egl");

// Point REMOTION_CHROME at a browser you already have to skip the download.
if (process.env.REMOTION_CHROME) Config.setBrowserExecutable(process.env.REMOTION_CHROME);
