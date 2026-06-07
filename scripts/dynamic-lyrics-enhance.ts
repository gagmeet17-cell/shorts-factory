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
        mode: "enhanced",
        note: "CLI smoke generated a development-only intelligence report. Use the app/API for media export.",
        confidenceSummary: intelligence.confidenceSummary,
        sections: intelligence.sections.length,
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
