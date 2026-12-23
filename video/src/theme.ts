import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;

/** Nothing the viewer has to read may leave the centre 85% of the frame. */
export const SAFE = { left: 144, right: 1776, top: 81, bottom: 999 } as const;

/**
 * Two hues, and each one means something: cyan is the machine, amber is the
 * human. Everything else is slate, so the argument can be read by colour alone.
 */
export const color = {
  bg: "#0F172A",
  bgDeep: "#0A101F",
  panel: "#17223A",
  panelHigh: "#22304D",
  line: "#3A4A68",
  faint: "#64748B",
  muted: "#A3B1C6",
  text: "#F8FAFC",
  machine: "#38BDF8",
  machineDim: "#155E83",
  machineDeep: "#0C3049",
  human: "#F59E0B",
  humanDim: "#8A5A0B",
  humanDeep: "#3B2A10",
} as const;

export type Tone = "machine" | "human" | "neutral";

/** Main, mid and deep shade of a tone. */
export const tones: Record<Tone, { main: string; dim: string; deep: string }> = {
  machine: { main: color.machine, dim: color.machineDim, deep: color.machineDeep },
  human: { main: color.human, dim: color.humanDim, deep: color.humanDeep },
  neutral: { main: color.muted, dim: color.line, deep: color.panel },
};

export const font = {
  sans: "Inter, sans-serif",
  mono: "'JetBrains Mono', monospace",
} as const;

export const loadFonts = () =>
  Promise.all([
    loadFont({ family: "Inter", url: staticFile("fonts/Inter.woff2"), weight: "100 900" }),
    loadFont({
      family: "JetBrains Mono",
      url: staticFile("fonts/JetBrainsMono.woff2"),
      weight: "100 800",
    }),
  ]);
