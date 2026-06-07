import { describe, expect, it } from "vitest";

import {
  alignWordsToLyrics,
  alignmentCoverage,
  applyConfidenceFlags,
  repairWordTimings,
  scoreWordMatch,
} from "../engine/confidenceScorer";

describe("confidenceScorer", () => {
  it("scores exact and fuzzy word matches", () => {
    expect(scoreWordMatch("Thunder!", "thunder")).toBe(1);
    expect(scoreWordMatch("remember", "rember")).toBeGreaterThan(0.7);
  });

  it("flags estimated or low-confidence words", () => {
    const [word] = applyConfidenceFlags([
      {
        id: "w-0",
        word: "soft",
        start: 0,
        end: 1,
        confidence: 0.4,
        originalIndex: 0,
        lineIndex: 0,
        sectionIndex: 0,
      },
    ]);
    expect(word.lowConfidence).toBe(true);
  });

  it("aligns pasted lyrics to recognized words", () => {
    const aligned = alignWordsToLyrics({
      lyricsText: "Hold the light",
      recognizedWords: [
        { word: "hold", start: 0, end: 0.4, confidence: 0.95 },
        { word: "a", start: 0.42, end: 0.48, confidence: 0.4 },
        { word: "light", start: 0.5, end: 0.9, confidence: 0.95 },
      ],
    });

    expect(aligned[0].confidence).toBeGreaterThan(0.9);
    expect(aligned[1].lowConfidence).toBe(true);
  });

  it("returns every pasted lyric word when WhisperX misses words", () => {
    const aligned = alignWordsToLyrics({
      lyricsText: "Hold the golden light",
      recognizedWords: [
        { word: "hold", start: 0, end: 0.34, confidence: 0.95 },
        { word: "light", start: 0.9, end: 1.2, confidence: 0.95 },
      ],
    });

    expect(aligned.map((word) => word.word)).toEqual(["Hold", "the", "golden", "light"]);
    expect(aligned).toHaveLength(4);
    expect(aligned[1].alignmentSource).toBe("interpolated");
    expect(aligned[2].lowConfidence).toBe(true);
  });

  it("keeps extra recognized filler words from shifting lyric order", () => {
    const aligned = alignWordsToLyrics({
      lyricsText: "run the night",
      recognizedWords: [
        { word: "run", start: 0, end: 0.2, confidence: 0.9 },
        { word: "uh", start: 0.22, end: 0.3, confidence: 0.2 },
        { word: "the", start: 0.32, end: 0.42, confidence: 0.9 },
        { word: "night", start: 0.48, end: 0.8, confidence: 0.9 },
      ],
    });

    expect(aligned.map((word) => word.matchedWord)).toEqual(["run", "the", "night"]);
    expect(aligned.every((word, index) => index === 0 || word.start >= aligned[index - 1].start)).toBe(true);
  });

  it("aligns repeated hook words to the later repeated occurrence in order", () => {
    const aligned = alignWordsToLyrics({
      lyricsText: "go high go high",
      recognizedWords: [
        { word: "go", start: 0, end: 0.2, confidence: 0.9 },
        { word: "high", start: 0.24, end: 0.5, confidence: 0.9 },
        { word: "go", start: 1, end: 1.2, confidence: 0.9 },
        { word: "high", start: 1.24, end: 1.5, confidence: 0.9 },
      ],
    });

    expect(aligned.map((word) => word.start)).toEqual([0, 0.24, 1, 1.24]);
  });

  it("repairs timing into a strictly increasing render-safe sequence", () => {
    const repaired = repairWordTimings([
      {
        id: "w-0",
        word: "a",
        start: 1,
        end: 1,
        confidence: 0.9,
        originalIndex: 0,
        lineIndex: -1,
        sectionIndex: -1,
        alignmentSource: "whisperx",
      },
      {
        id: "w-1",
        word: "b",
        start: 1,
        end: 1.01,
        confidence: 0.3,
        originalIndex: 1,
        lineIndex: -1,
        sectionIndex: -1,
        alignmentSource: "interpolated",
      },
    ]);

    expect(repaired[0].end).toBeGreaterThan(repaired[0].start);
    expect(repaired[1].start).toBeGreaterThan(repaired[0].start);
    expect(repaired[1].timeAdjusted).toBe(true);
  });

  it("summarizes alignment coverage for reports", () => {
    const coverage = alignmentCoverage([
      {
        id: "w-0",
        word: "real",
        start: 0,
        end: 0.2,
        confidence: 0.9,
        originalIndex: 0,
        lineIndex: -1,
        sectionIndex: -1,
        alignmentSource: "whisperx",
      },
      {
        id: "w-1",
        word: "filled",
        start: 0.3,
        end: 0.5,
        confidence: 0.3,
        originalIndex: 1,
        lineIndex: -1,
        sectionIndex: -1,
        alignmentSource: "interpolated",
        alignmentIssue: "missing_audio_match",
      },
    ]);

    expect(coverage.pastedWordCount).toBe(2);
    expect(coverage.whisperxWordCount).toBe(1);
    expect(coverage.interpolatedWordCount).toBe(1);
    expect(coverage.missingLyricWordCount).toBe(1);
  });
});
