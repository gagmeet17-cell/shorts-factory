"use client";

import type { LyricPreviewProps } from "./types";

export function LyricTimingPreview({ intelligence, emptyState }: LyricPreviewProps) {
  if (!intelligence) {
    return <div className="empty">{emptyState ?? "Generate timing to preview sync confidence."}</div>;
  }

  return (
    <div className="timingPreview">
      <div className="confidenceBar">
        <strong>{Math.round(intelligence.confidenceSummary.average * 100)}%</strong>
        <span>average word confidence</span>
      </div>
      <div className="coverageGrid">
        <span>{intelligence.alignmentCoverage.timedWordCount}/{intelligence.alignmentCoverage.pastedWordCount} timed</span>
        <span>{intelligence.alignmentCoverage.whisperxWordCount} WhisperX</span>
        <span>{intelligence.alignmentCoverage.interpolatedWordCount} interpolated</span>
      </div>
      <div className="timingWords">
        {intelligence.words.slice(0, 80).map((word) => (
          <span
            className={`timingWord ${word.lowConfidence ? "low" : "ok"} ${word.alignmentSource ?? ""}`}
            title={`${word.start.toFixed(2)}s - ${word.end.toFixed(2)}s | ${word.alignmentSource ?? "unknown"}${word.alignmentIssue ? ` | ${word.alignmentIssue}` : ""}`}
            key={word.id}
          >
            {word.word}
          </span>
        ))}
      </div>
      {intelligence.estimatedTiming ? (
        <p className="error">Estimated development timing is present. This is not accurate sync.</p>
      ) : null}
    </div>
  );
}
