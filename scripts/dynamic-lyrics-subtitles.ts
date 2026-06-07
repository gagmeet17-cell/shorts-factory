import { readFile, writeFile } from "node:fs/promises";

import {
  exportAss,
  exportSrt,
} from "../src/features/dynamicLyrics/services/subtitleExportService";
import type { WordTiming } from "../src/features/dynamicLyrics/types";

async function main() {
  const inputPath = process.argv[2] || "samples/dynamic-lyrics/word_timing.json";
  const baseOutputPath = process.argv[3] || "exports/dynamic-lyrics-lyrics";
  const words = JSON.parse(await readFile(inputPath, "utf8")) as WordTiming[];
  await writeFile(`${baseOutputPath}.srt`, exportSrt(words));
  await writeFile(`${baseOutputPath}.ass`, exportAss(words));
  console.log(`Subtitles written to ${baseOutputPath}.srt and ${baseOutputPath}.ass`);
}

void main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
