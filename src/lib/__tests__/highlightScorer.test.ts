import { describe, expect, it } from "vitest";

import { scoreHighlights } from "../highlightScorer";
import type { AnalysisSettings, AudioWindow } from "../types";

const settings: AnalysisSettings = {
  count: 3,
  shortTypes: ["hook", "beatDrop", "commentBait"],
  style: "Music Video",
  viralStrength: "Strong",
  shortDurationSeconds: 30,
  audioPreviewSeconds: 30,
};

describe("scoreHighlights", () => {
  it("spreads fallback candidates across flat videos", () => {
    const audioWindows: AudioWindow[] = Array.from({ length: 655 }, (_, index) => ({
      timestamp: Number((index * 0.5).toFixed(2)),
      loudness: 0,
      energyJump: 0,
      bassImpact: 0,
    }));

    const highlights = scoreHighlights(audioWindows, [], settings, 327.356);

    expect(highlights).toHaveLength(12);
    expect(highlights[0].timestamp).toBe(2);
    expect(highlights.at(-1)?.timestamp).toBeGreaterThan(290);
    expect(highlights[0].reason).toContain("evenly spaced fallback");
  });
});
