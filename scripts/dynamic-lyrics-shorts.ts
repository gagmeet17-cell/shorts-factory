import { readFile } from "node:fs/promises";

import { createLyricIntelligence } from "../src/features/dynamicLyrics/engine/lyricIntelligenceEngine";
import { createEstimatedWordTiming } from "../src/features/dynamicLyrics/engine/wordTimingAligner";

async function main() {
  const lyricsPath = process.argv[2] || "samples/dynamic-lyrics/sample-lyrics.txt";
  const lyricsText = await readFile(lyricsPath, "utf8");
  const words = createEstimatedWordTiming(lyricsText, {
    durationSeconds: 18,
    markEstimated: true,
  });
  const intelligence = createLyricIntelligence(words);
  const candidates = intelligence.sections
    .slice()
    .sort((a, b) => b.energyScore + b.wordDensity - (a.energyScore + a.wordDensity))
    .slice(0, 3)
    .map((section, index) => ({
      id: `short-${index + 1}`,
      type: section.type,
      start: section.start,
      end: section.end,
      displayMode: section.recommendedDisplayMode,
    }));

  console.log(JSON.stringify({ mode: "shorts", candidates }, null, 2));
}

void main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
