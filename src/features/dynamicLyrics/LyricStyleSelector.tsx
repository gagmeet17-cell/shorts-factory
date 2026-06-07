"use client";

import type { LyricStylePreset } from "./types";

const presets: Array<{ id: LyricStylePreset; label: string }> = [
  { id: "auto", label: "Auto Style" },
  { id: "cinematicClean", label: "Cinematic Clean" },
  { id: "animeImpact", label: "Anime Impact" },
  { id: "fastRapFluid", label: "Fast Rap Fluid" },
  { id: "chorusGlow", label: "Chorus Glow" },
  { id: "emotionalSoft", label: "Emotional Soft" },
  { id: "gear5Freedom", label: "Gear 5 Freedom" },
  { id: "zoroDarkSamurai", label: "Zoro Dark Samurai" },
  { id: "sanjiJazzNoir", label: "Sanji Jazz Noir" },
  { id: "usoppEastCoastRap", label: "Usopp East Coast Rap" },
];

export function LyricStyleSelector({
  value,
  onChange,
}: {
  value: LyricStylePreset;
  onChange: (value: LyricStylePreset) => void;
}) {
  return (
    <label className="field">
      <span>Lyric style preset</span>
      <select value={value} onChange={(event) => onChange(event.target.value as LyricStylePreset)}>
        {presets.map((preset) => (
          <option key={preset.id} value={preset.id}>
            {preset.label}
          </option>
        ))}
      </select>
    </label>
  );
}
