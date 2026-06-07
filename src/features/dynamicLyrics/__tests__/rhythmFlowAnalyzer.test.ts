import { describe, expect, it } from "vitest";

import { createLyricLine } from "../engine/lyricLineGrouper";
import { analyzeRhythmFlow } from "../engine/rhythmFlowAnalyzer";
import type { WordTiming } from "../types";

function line(index: number, text: string, start: number, step = 0.4) {
  const words = text.split(" ").map<WordTiming>((word, wordIndex) => ({
    id: `w-${index}-${wordIndex}`,
    word,
    start: start + wordIndex * step,
    end: start + wordIndex * step + step * 0.65,
    confidence: 0.9,
    originalIndex: wordIndex,
    lineIndex: -1,
    sectionIndex: -1,
  }));
  return createLyricLine(words, index);
}

describe("analyzeRhythmFlow", () => {
  it("marks repeated lines as chorus sections", () => {
    const repeated = "This is the chorus";
    const sections = analyzeRhythmFlow([
      line(0, repeated, 0),
      line(1, repeated, 3),
    ]);

    expect(sections.some((section) => section.type === "chorus")).toBe(true);
  });

  it("recommends fast display modes for rap sections", () => {
    const fast = line(0, "one two three four five six seven eight", 0, 0.1);
    const [section] = analyzeRhythmFlow([fast]);

    expect(section.type).toBe("rap");
    expect(["fast_rap_packets", "horizontal_flow_scroll"]).toContain(section.recommendedDisplayMode);
  });
});
