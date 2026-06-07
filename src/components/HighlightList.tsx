"use client";

import type { Highlight } from "@/lib/types";

function timestamp(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0");
  return `${minutes}:${rest}`;
}

function previewUrl(videoId: string, seconds: number) {
  return `/api/audio-preview/${videoId}/${seconds.toFixed(2)}.m4a`;
}

function isFallback(highlight: Highlight) {
  return highlight.reason.toLowerCase().includes("fallback");
}

export function HighlightList({
  videoId,
  highlights,
  selected,
  onToggle,
}: {
  videoId: string;
  highlights: Highlight[];
  selected: Set<number>;
  onToggle: (timestamp: number) => void;
}) {
  return (
    <div className="highlightList">
      {highlights.map((highlight) => (
        <div className="highlightRow" key={`${highlight.timestamp}-${highlight.type}`}>
          <label className="highlightPick">
            <input
              type="checkbox"
              checked={selected.has(highlight.timestamp)}
              onChange={() => onToggle(highlight.timestamp)}
            />
            <span className="time">{timestamp(highlight.timestamp)}</span>
          </label>
          <div className="highlightBody">
            <div className="highlightText">
              <strong>{highlight.type}</strong>
              <small>{highlight.reason}</small>
            </div>
            <audio
              controls
              preload="auto"
              src={previewUrl(videoId, highlight.timestamp)}
            />
          </div>
          <span className={`score ${isFallback(highlight) ? "fallback" : ""}`}>
            {isFallback(highlight) ? "Fallback" : `${Math.round(highlight.score * 100)}%`}
          </span>
        </div>
      ))}
    </div>
  );
}
