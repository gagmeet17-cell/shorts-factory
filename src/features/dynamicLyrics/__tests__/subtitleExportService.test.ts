import { describe, expect, it } from "vitest";

import { exportAss, exportSrt } from "../services/subtitleExportService";
import type { WordTiming } from "../types";

const words: WordTiming[] = [
  { id: "w-0", word: "Hello", start: 0, end: 0.4, confidence: 0.9, originalIndex: 0, lineIndex: 0, sectionIndex: 0 },
  { id: "w-1", word: "world", start: 0.45, end: 1.2, confidence: 0.9, originalIndex: 1, lineIndex: 0, sectionIndex: 0 },
  { id: "w-2", word: "Again", start: 2, end: 2.6, confidence: 0.9, originalIndex: 2, lineIndex: 1, sectionIndex: 0 },
];

describe("subtitle export", () => {
  it("exports SRT with millisecond timestamps", () => {
    expect(exportSrt(words)).toContain("00:00:00,000 --> 00:00:01,200");
    expect(exportSrt(words)).toContain("Hello world");
  });

  it("exports ASS with expected headers and dialogue", () => {
    const ass = exportAss(words);
    expect(ass).toContain("[V4+ Styles]");
    expect(ass).toContain("Dialogue: 0,0:00:00.00,0:00:01.20");
  });
});
