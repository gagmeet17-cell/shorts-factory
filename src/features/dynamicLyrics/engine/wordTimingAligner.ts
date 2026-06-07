import type { AlignerAdapter, WordTiming } from "../types";
import { applyConfidenceFlags, parseLyricTokens, repairWordTimings } from "./confidenceScorer";

export type EstimatedTimingOptions = {
  durationSeconds?: number;
  markEstimated?: boolean;
  startAt?: number;
};

export function createEstimatedWordTiming(
  lyricsText: string,
  options: EstimatedTimingOptions = {},
) {
  const words = parseLyricTokens(lyricsText);
  const startAt = options.startAt ?? 0;
  const duration = Math.max(options.durationSeconds ?? words.length * 0.42, 1);
  const average = duration / Math.max(words.length, 1);

  return applyConfidenceFlags(
    words.map<WordTiming>((token, index) => {
      const start = startAt + index * average;
      const end = index === words.length - 1 ? startAt + duration : start + average * 0.82;

      return {
        id: `w-${index}`,
        word: token.word,
        start: Number(start.toFixed(3)),
        end: Number(Math.max(end, start + 0.08).toFixed(3)),
        confidence: options.markEstimated === false ? 0.5 : 0.35,
        originalIndex: index,
        lineIndex: -1,
        sectionIndex: -1,
        lyricLineIndex: token.lyricLineIndex,
        alignmentSource: options.markEstimated === false ? "interpolated" : "estimated",
        alignmentIssue: "missing_audio_match",
        estimated: options.markEstimated !== false,
      };
    }),
  );
}

export async function generateWordTiming({
  adapter,
  audioPath,
  lyricsText,
  allowEstimatedFallback = false,
  estimatedDurationSeconds,
}: {
  adapter: AlignerAdapter;
  audioPath: string;
  lyricsText: string;
  allowEstimatedFallback?: boolean;
  estimatedDurationSeconds?: number;
}) {
  try {
    return repairWordTimings(await adapter.generateWordTiming(audioPath, lyricsText));
  } catch (error) {
    if (!allowEstimatedFallback) {
      throw error;
    }

    return createEstimatedWordTiming(lyricsText, {
      durationSeconds: estimatedDurationSeconds,
      markEstimated: true,
    });
  }
}
