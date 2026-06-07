import type { DynamicLyricsPresetConfig, SafeZone } from "../types";

export const defaultSafeZone: SafeZone = {
  top: 0.12,
  right: 0.08,
  bottom: 0.18,
  left: 0.08,
};

export const defaultPreset: DynamicLyricsPresetConfig = {
  id: "auto",
  label: "Auto Style",
  description: "Automatic style chosen by the engine.",
  fontFamily: "Arial, Helvetica, sans-serif",
  primaryColor: "#ffffff",
  accentColor: "#7dd3fc",
  outlineColor: "#020617",
  shadowColor: "rgba(0,0,0,0.78)",
  glow: 0.55,
  motion: "smooth",
  safeZone: defaultSafeZone,
};

export function readableFontSize(width: number, mode: "normal" | "chorus" | "fast") {
  if (mode === "fast") return Math.max(32, Math.round(width * 0.038));
  if (mode === "chorus") return Math.max(58, Math.round(width * 0.072));
  return Math.max(48, Math.round(width * 0.058));
}

export function textStroke(outlineColor: string, width = 4) {
  return {
    WebkitTextStroke: `${width}px ${outlineColor}`,
    paintOrder: "stroke fill",
  } as const;
}

export function safeZonePixels(width: number, height: number, safeZone: SafeZone = defaultSafeZone) {
  return {
    top: height * safeZone.top,
    right: width * safeZone.right,
    bottom: height * safeZone.bottom,
    left: width * safeZone.left,
  };
}
