import { describe, expect, it } from "vitest";

import { groupWordsIntoLines } from "../engine/lyricLineGrouper";
import type { WordTiming } from "../types";

function word(index: number, start: number, end: number, text = `w${index}`): WordTiming {
  return {
    id: `w-${index}`,
    word: text,
    start,
    end,
    confidence: 0.95,
    originalIndex: index,
    lineIndex: -1,
    sectionIndex: -1,
  };
}

describe("groupWordsIntoLines", () => {
  it("breaks lines on long pauses", () => {
    const lines = groupWordsIntoLines([
      word(0, 0, 0.4, "Hold"),
      word(1, 0.45, 0.8, "on"),
      word(2, 1.7, 2.1, "Run"),
    ]);

    expect(lines).toHaveLength(2);
    expect(lines[0].text).toBe("Hold on");
    expect(lines[1].text).toBe("Run");
  });

  it("classifies dense lyric lines as fast rap", () => {
    const words = Array.from({ length: 9 }, (_, index) =>
      word(index, index * 0.12, index * 0.12 + 0.08),
    );
    const [line] = groupWordsIntoLines(words, { maxWords: 12 });

    expect(line.flowType).toBe("ultra_fast_rap");
    expect(line.wordsPerSecond).toBeGreaterThan(6);
  });

  it("uses pasted lyric line breaks as strong grouping hints", () => {
    const lines = groupWordsIntoLines([
      { ...word(0, 0, 0.2, "first"), lyricLineIndex: 0 },
      { ...word(1, 0.22, 0.42, "line"), lyricLineIndex: 0 },
      { ...word(2, 0.44, 0.64, "second"), lyricLineIndex: 1 },
      { ...word(3, 0.66, 0.86, "line"), lyricLineIndex: 1 },
    ]);

    expect(lines.map((line) => line.text)).toEqual(["first line", "second line"]);
  });
});
