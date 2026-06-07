import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import type {
  DynamicLyricsJobResult,
  LyricIntelligenceResult,
} from "../types";
import { assertInside, exportsRoot } from "@/lib/paths";

export type RenderReport = {
  videoId: string;
  mode: DynamicLyricsJobResult["mode"];
  generatedAt: string;
  estimatedTiming: boolean;
  confidenceSummary: LyricIntelligenceResult["confidenceSummary"];
  alignmentCoverage: LyricIntelligenceResult["alignmentCoverage"];
  interpolatedWordCount: number;
  missingLyricWordCount: number;
  syncWarnings: string[];
  sections: Array<{
    id: string;
    type: string;
    start: number;
    end: number;
    displayMode: string;
    wordDensity: number;
    energyScore: number;
  }>;
  warnings: string[];
  outputs: string[];
  preset?: string;
  requestedClipType?: string;
};

export function createRenderReport(result: DynamicLyricsJobResult): RenderReport {
  const intelligence = result.intelligence;
  const alignmentCoverage =
    intelligence?.alignmentCoverage ?? {
      pastedWordCount: 0,
      timedWordCount: 0,
      whisperxWordCount: 0,
      interpolatedWordCount: 0,
      estimatedWordCount: 0,
      missingLyricWordCount: 0,
      adjustedWordCount: 0,
    };
  const syncWarnings = [
    ...(intelligence?.warnings ?? []),
    ...(alignmentCoverage.timedWordCount !== alignmentCoverage.pastedWordCount
      ? ["Some pasted lyric words do not have valid timing."]
      : []),
    ...(alignmentCoverage.interpolatedWordCount
      ? ["Some lyric words were interpolated because WhisperX did not produce a confident match."]
      : []),
  ];

  return {
    videoId: result.videoId,
    mode: result.mode,
    generatedAt: new Date().toISOString(),
    estimatedTiming: Boolean(intelligence?.estimatedTiming),
    confidenceSummary:
      intelligence?.confidenceSummary ?? {
        average: 0,
        lowConfidenceWords: 0,
        totalWords: 0,
      },
    alignmentCoverage,
    interpolatedWordCount: alignmentCoverage.interpolatedWordCount,
    missingLyricWordCount: alignmentCoverage.missingLyricWordCount,
    syncWarnings,
    sections:
      intelligence?.sections.map((section) => ({
        id: section.id,
        type: section.type,
        start: section.start,
        end: section.end,
        displayMode: section.recommendedDisplayMode,
        wordDensity: section.wordDensity,
        energyScore: section.energyScore,
      })) ?? [],
    warnings: syncWarnings,
    outputs: result.outputs.map((output) => path.basename(output.path)),
    preset: "preset" in result ? String(result.preset) : undefined,
    requestedClipType:
      "requestedClipType" in result ? String(result.requestedClipType) : undefined,
  };
}

export async function writeRenderReport(filePath: string, result: DynamicLyricsJobResult) {
  const safePath = assertInside(exportsRoot, filePath);
  await mkdir(path.dirname(safePath), { recursive: true });
  await writeFile(safePath, JSON.stringify(createRenderReport(result), null, 2));
  return safePath;
}
