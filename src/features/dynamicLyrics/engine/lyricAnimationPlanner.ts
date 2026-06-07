import type { LyricAnimationPlan, LyricSection } from "../types";
import { createFastRapLayout } from "./fastRapLayoutEngine";
import { detectImpactWords } from "./impactWordDetector";

export function createLyricAnimationPlan({
  sections,
  width = 1080,
  height = 1920,
}: {
  sections: LyricSection[];
  width?: number;
  height?: number;
}): LyricAnimationPlan {
  const lines = sections.flatMap((section) => section.lines);
  const words = lines.flatMap((line) => line.words);
  const impactWords = detectImpactWords(sections);
  const fastRapLayouts: LyricAnimationPlan["fastRapLayouts"] = {};

  for (const section of sections) {
    const fastLines = section.lines.filter(
      (line) => line.flowType === "fast_rap" || line.flowType === "ultra_fast_rap",
    );
    if (fastLines.length) {
      fastRapLayouts[section.id] = createFastRapLayout({
        lines: fastLines,
        width,
        height,
      });
    }
  }

  return {
    sections,
    lines,
    words,
    impactWords,
    fastRapLayouts,
    warnings: [
      ...(words.some((word) => word.estimated)
        ? ["Development-only estimated timing is present. Do not treat this sync as accurate."]
        : []),
      ...(words.some((word) => word.alignmentSource === "interpolated")
        ? ["Some pasted lyric words were interpolated because WhisperX could not confidently match them."]
        : []),
      ...(words.some((word) => word.timeAdjusted)
        ? ["Some word timings were repaired to keep lyric animation monotonic and render-safe."]
        : []),
    ],
  };
}
