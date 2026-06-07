import animeImpact from "./animeImpact.json";
import auto from "./auto.json";
import chorusGlow from "./chorusGlow.json";
import cinematicClean from "./cinematicClean.json";
import emotionalSoft from "./emotionalSoft.json";
import fastRapFluid from "./fastRapFluid.json";
import gear5Freedom from "./gear5Freedom.json";
import sanjiJazzNoir from "./sanjiJazzNoir.json";
import usoppEastCoastRap from "./usoppEastCoastRap.json";
import zoroDarkSamurai from "./zoroDarkSamurai.json";

import type {
  DynamicLyricsPresetConfig,
  LyricIntelligenceResult,
  LyricStylePreset,
} from "../types";

const presetMap: Record<LyricStylePreset, DynamicLyricsPresetConfig> = {
  animeImpact: animeImpact as DynamicLyricsPresetConfig,
  auto: auto as DynamicLyricsPresetConfig,
  chorusGlow: chorusGlow as DynamicLyricsPresetConfig,
  cinematicClean: cinematicClean as DynamicLyricsPresetConfig,
  emotionalSoft: emotionalSoft as DynamicLyricsPresetConfig,
  fastRapFluid: fastRapFluid as DynamicLyricsPresetConfig,
  gear5Freedom: gear5Freedom as DynamicLyricsPresetConfig,
  sanjiJazzNoir: sanjiJazzNoir as DynamicLyricsPresetConfig,
  usoppEastCoastRap: usoppEastCoastRap as DynamicLyricsPresetConfig,
  zoroDarkSamurai: zoroDarkSamurai as DynamicLyricsPresetConfig,
};

function autoPresetFor(intelligence?: LyricIntelligenceResult) {
  const sections = intelligence?.sections ?? [];

  if (sections.some((section) => section.type === "drop")) return presetMap.chorusGlow;
  if (sections.some((section) => section.type === "rap")) return presetMap.fastRapFluid;
  if (sections.some((section) => section.type === "chorus")) return presetMap.chorusGlow;
  if (intelligence?.lines.some((line) => line.flowType === "slow_emotional")) {
    return presetMap.emotionalSoft;
  }

  return presetMap.cinematicClean;
}

export function resolveLyricPreset(
  preset: LyricStylePreset,
  intelligence?: LyricIntelligenceResult,
) {
  if (preset === "auto") {
    return autoPresetFor(intelligence);
  }

  return presetMap[preset] ?? presetMap.cinematicClean;
}

export function listLyricPresets() {
  return Object.values(presetMap);
}
