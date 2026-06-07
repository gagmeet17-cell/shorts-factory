import { readFile, writeFile } from "node:fs/promises";

import { createEstimatedWordTiming } from "../src/features/dynamicLyrics/engine/wordTimingAligner";

async function main() {
  const lyricsPath = process.argv[2] || "samples/dynamic-lyrics/sample-lyrics.txt";
  const outputPath = process.argv[3] || "exports/dynamic-lyrics-word-timing-dev.json";
  const lyricsText = await readFile(lyricsPath, "utf8");
  const words = createEstimatedWordTiming(lyricsText, {
    durationSeconds: 18,
    markEstimated: true,
  });
  await writeFile(outputPath, JSON.stringify(words, null, 2));
  console.log(`Estimated development timing written to ${outputPath}`);
}

void main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
