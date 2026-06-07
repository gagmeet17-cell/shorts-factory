import { describe, expect, it } from "vitest";

import { createFastRapLayout } from "../engine/fastRapLayoutEngine";
import { createLyricLine } from "../engine/lyricLineGrouper";
import type { WordTiming } from "../types";

function words(count: number): WordTiming[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `w-${index}`,
    word: `word${index}`,
    start: index * 0.14,
    end: index * 0.14 + 0.1,
    confidence: 0.9,
    originalIndex: index,
    lineIndex: -1,
    sectionIndex: -1,
  }));
}

describe("createFastRapLayout", () => {
  it("packetizes fast words into stable safe-zone lanes", () => {
    const layout = createFastRapLayout({
      lines: [createLyricLine(words(18), 0)],
      width: 1080,
      height: 1920,
    });

    expect(layout.lanes).toBeGreaterThanOrEqual(2);
    expect(layout.lanes).toBeLessThanOrEqual(3);
    expect(layout.packets.length).toBeGreaterThan(2);
    expect(Math.min(...layout.packets.map((packet) => packet.fontSize))).toBeGreaterThanOrEqual(30);
    expect(layout.packets.every((packet) => packet.x >= 1080 * layout.safeZone.left)).toBe(true);
    expect(
      layout.packets.every(
        (packet) => packet.y >= 1920 * layout.safeZone.top && packet.y <= 1920 * (1 - layout.safeZone.bottom),
      ),
    ).toBe(true);
  });
});
