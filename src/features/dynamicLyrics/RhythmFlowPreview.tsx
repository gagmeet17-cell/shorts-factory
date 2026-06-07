"use client";

import type { LyricIntelligenceResult } from "./types";

export function RhythmFlowPreview({
  intelligence,
}: {
  intelligence: LyricIntelligenceResult | null;
}) {
  if (!intelligence) {
    return <div className="empty">Detected rhythm and flow sections appear here.</div>;
  }

  return (
    <div className="flowList">
      {intelligence.sections.map((section) => (
        <div className="flowRow" key={section.id}>
          <div>
            <strong>{section.type}</strong>
            <span>
              {section.start.toFixed(1)}s - {section.end.toFixed(1)}s
            </span>
          </div>
          <div>
            <small>{section.recommendedDisplayMode}</small>
            <small>{section.wordDensity.toFixed(1)} w/s</small>
          </div>
        </div>
      ))}
    </div>
  );
}
