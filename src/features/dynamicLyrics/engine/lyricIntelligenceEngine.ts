import type { AudioEnergyWindow, LyricIntelligenceResult, WordTiming } from "../types";
import { alignmentCoverage, confidenceSummary } from "./confidenceScorer";
import { groupWordsIntoLines } from "./lyricLineGrouper";
import { createLyricAnimationPlan } from "./lyricAnimationPlanner";
import { analyzeRhythmFlow } from "./rhythmFlowAnalyzer";

export function createLyricIntelligence(
  wordTimings: WordTiming[],
  options: {
    audioWindows?: AudioEnergyWindow[];
    width?: number;
    height?: number;
  } = {},
): LyricIntelligenceResult {
  const lines = groupWordsIntoLines(wordTimings);
  const sections = analyzeRhythmFlow(lines, options.audioWindows);
  const plan = createLyricAnimationPlan({
    sections,
    width: options.width,
    height: options.height,
  });

  return {
    ...plan,
    generatedAt: new Date().toISOString(),
    estimatedTiming: plan.words.some((word) => word.estimated),
    alignmentCoverage: alignmentCoverage(plan.words),
    confidenceSummary: confidenceSummary(plan.words),
  };
}
