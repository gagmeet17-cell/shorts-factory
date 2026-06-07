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
  console.log(
    JSON.stringify(
      {
        composition: "DynamicLyrics",
        fps: 30,
        width: 1080,
        height: 1920,
        estimatedTiming: intelligence.estimatedTiming,
        lines: intelligence.lines.length,
      },
      null,
      2,
    ),
  );
}

void main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
