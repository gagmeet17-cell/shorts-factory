"use client";

import type { GeneratedShort } from "@/lib/types";

const typeLabel: Record<GeneratedShort["type"], string> = {
  hook: "Hook",
  beatDrop: "Beat Drop",
  lyric: "Lyric",
  character: "Character",
  commentBait: "Comment Bait",
};

function formatSize(bytes?: number) {
  if (!bytes) return "size unknown";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function formatTime(seconds?: number) {
  if (!seconds) return "time unknown";
  if (seconds <= 1) return "about 1 sec";
  return `about ${seconds} sec`;
}

export function VideoPreview({
  item,
  onSave,
  saving,
}: {
  item: GeneratedShort;
  onSave: (item: GeneratedShort) => void;
  saving: boolean;
}) {
  const downloadUrl = `${item.downloadUrl}?download=1`;
  const scoreLabel = item.score <= 0.2 ? "Fallback pick" : `Score ${Math.round(item.score * 100)}%`;

  return (
    <article className="shortCard">
      <video controls playsInline src={item.downloadUrl} />
      <div>
        <h3>{typeLabel[item.type]} Short</h3>
        <p className="muted">
          Highlight at {item.highlightTimestamp.toFixed(1)}s. {scoreLabel}.
        </p>
        <p className="downloadMeta">
          {formatSize(item.fileSizeBytes)} - estimated download{" "}
          {formatTime(item.estimatedDownloadSeconds)}
        </p>
        <div className="buttonRow">
          <button
            className="button primary inline"
            type="button"
            disabled={saving}
            onClick={() => onSave(item)}
          >
            {saving ? "Saving..." : "Save to Downloads"}
          </button>
          <a className="button secondary inline" href={downloadUrl} download>
            Browser download
          </a>
        </div>
      </div>
    </article>
  );
}
