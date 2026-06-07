import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

import type {
  DynamicLyricsPresetConfig,
  LyricIntelligenceResult,
} from "../types";
import { FastRapFlowLine } from "./FastRapFlowLine";
import { ImpactWord } from "./ImpactWord";
import { strictIncreasingRange } from "./interpolateUtils";
import { KaraokeLine } from "./KaraokeLine";
import { defaultPreset, safeZonePixels } from "./lyricRenderConfig";

export function DynamicLyricLayer({
  intelligence,
  preset = defaultPreset,
}: {
  intelligence: LyricIntelligenceResult;
  preset?: DynamicLyricsPresetConfig;
}) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const time = frame / fps;
  const safe = safeZonePixels(width, height, preset.safeZone);
  const activeSection = intelligence.sections.find(
    (section) => time >= section.start - 0.35 && time <= section.end + 0.35,
  );
  const activeLines = intelligence.lines.filter(
    (line) => time >= line.start - 0.35 && time <= line.end + 0.35,
  );
  const activeFastSections = intelligence.sections.filter(
    (section) =>
      time >= section.start - 0.7 &&
      time <= section.end + 0.7 &&
      Boolean(intelligence.fastRapLayouts[section.id]),
  );
  const karaokeLines = activeLines.filter(
    (line) => line.flowType !== "fast_rap" && line.flowType !== "ultra_fast_rap",
  );
  const impactWords = intelligence.impactWords.filter(
    (impact) => time >= impact.start - 0.08 && time <= impact.end + 0.12,
  );
  const dropPulse =
    activeSection?.type === "drop"
      ? interpolate(
          frame,
          strictIncreasingRange([activeSection.start * fps, (activeSection.start + 0.18) * fps]),
          [1, 1.035],
          {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          },
        )
      : 1;

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        transform: `scale(${dropPulse})`,
        overflow: "hidden",
      }}
    >
      {activeFastSections.map((section) => (
        <FastRapFlowLine
          key={section.id}
          layout={intelligence.fastRapLayouts[section.id]}
          preset={preset}
        />
      ))}
      {karaokeLines.length ? (
        <div
          style={{
            position: "absolute",
            left: safe.left,
            right: safe.right,
            bottom: safe.bottom,
            display: "flex",
            alignItems: "center",
            flexDirection: "column",
            gap: 18,
          }}
        >
          {karaokeLines.slice(-2).map((line) => (
            <KaraokeLine
              key={line.id}
              line={line}
              preset={preset}
              chorus={activeSection?.type === "chorus"}
            />
          ))}
        </div>
      ) : null}
      {impactWords.slice(0, 2).map((impact) => (
        <ImpactWord key={impact.wordId} impact={impact} preset={preset} />
      ))}
    </AbsoluteFill>
  );
}
