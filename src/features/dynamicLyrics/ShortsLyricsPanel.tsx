"use client";

import { useState } from "react";

import { LyricStyleSelector } from "./LyricStyleSelector";
import { LyricTimingPreview } from "./LyricTimingPreview";
import { RhythmFlowPreview } from "./RhythmFlowPreview";
import type {
  DynamicLyricsJobResult,
  LyricIntelligenceResult,
  LyricStylePreset,
  ShortsLyricsSettings,
} from "./types";

const counts: ShortsLyricsSettings["count"][] = [1, 3, 5, "auto"];
const durations: ShortsLyricsSettings["durationSeconds"][] = [15, 30, 45, 60];
const clipTypes: ShortsLyricsSettings["clipType"][] = [
  "auto_best_moments",
  "hook",
  "chorus",
  "beat_drop",
  "fast_rap_verse",
  "emotional_line",
];

export function ShortsLyricsPanel() {
  const [file, setFile] = useState<File | null>(null);
  const [lyricsText, setLyricsText] = useState("");
  const [count, setCount] = useState<ShortsLyricsSettings["count"]>(3);
  const [durationSeconds, setDurationSeconds] = useState<ShortsLyricsSettings["durationSeconds"]>(30);
  const [clipType, setClipType] = useState<ShortsLyricsSettings["clipType"]>("auto_best_moments");
  const [preset, setPreset] = useState<LyricStylePreset>("auto");
  const [intelligence, setIntelligence] = useState<LyricIntelligenceResult | null>(null);
  const [result, setResult] = useState<DynamicLyricsJobResult | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [syncOffsetSeconds, setSyncOffsetSeconds] = useState(0);
  const [strictSync, setStrictSync] = useState(true);
  const [allowEstimatedFallback, setAllowEstimatedFallback] = useState(false);

  async function uploadVideo() {
    if (!file) throw new Error("Choose a video first.");
    const formData = new FormData();
    formData.append("video", file);
    const response = await fetch("/api/upload", { method: "POST", body: formData });
    const upload = await response.json();
    if (!response.ok) throw new Error(upload.error || "Upload failed.");
    return String(upload.videoId);
  }

  async function exportShorts() {
    setBusy(true);
    setError("");
    setStatus("Finding lyric moments and rendering Shorts...");

    try {
      const videoId = await uploadVideo();
      const response = await fetch("/api/dynamic-lyrics/shorts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          videoId,
          lyricsText,
          count,
          durationSeconds,
          clipType,
          preset,
          allowEstimatedFallback: strictSync ? false : allowEstimatedFallback,
          strictSync,
          syncOffsetSeconds,
          fps: 30,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Shorts export failed.");
      setResult(data);
      setIntelligence(data.intelligence);
      setStatus("Dynamic lyric Shorts are ready.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Shorts export failed.");
      setStatus("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel dynamicModePanel">
      <div className="sectionHeader">
        <div>
          <h2>Shorts Conversion with Dynamic Lyrics</h2>
          <p className="muted">Find hooks, choruses, drops, rap verses, and emotional lines for 9:16 Shorts.</p>
        </div>
      </div>
      <label className="dropzone compactDrop">
        <input type="file" accept="video/*,.mp4,.mov,.m4v,.webm,.mkv,.avi" onChange={(event) => setFile(event.target.files?.item(0) ?? null)} />
        <span>{file ? file.name : "Upload full video or song"}</span>
      </label>
      <label className="field">
        <span>Pasted lyrics</span>
        <textarea value={lyricsText} onChange={(event) => setLyricsText(event.target.value)} placeholder="Paste the final lyrics here..." />
      </label>
      <div className="twoCol">
        <label className="field">
          <span>Number of Shorts</span>
          <select value={String(count)} onChange={(event) => setCount(event.target.value === "auto" ? "auto" : (Number(event.target.value) as 1 | 3 | 5))}>
            {counts.map((item) => (
              <option key={item} value={item}>
                {item === "auto" ? "Auto" : item}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Short duration</span>
          <select value={durationSeconds} onChange={(event) => setDurationSeconds(Number(event.target.value) as ShortsLyricsSettings["durationSeconds"])}>
            {durations.map((item) => (
              <option key={item} value={item}>
                {item}s
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="twoCol">
        <label className="field">
          <span>Clip type</span>
          <select value={clipType} onChange={(event) => setClipType(event.target.value as ShortsLyricsSettings["clipType"])}>
            {clipTypes.map((item) => (
              <option key={item} value={item}>
                {item.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        </label>
        <LyricStyleSelector value={preset} onChange={setPreset} />
      </div>
      <div className="twoCol">
        <label className="field">
          <span>Lyric sync offset (seconds)</span>
          <input
            type="number"
            step={0.05}
            value={syncOffsetSeconds}
            onChange={(event) => setSyncOffsetSeconds(Number(event.target.value) || 0)}
          />
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={strictSync}
            onChange={(event) => setStrictSync(event.target.checked)}
          />
          <span>Strict WhisperX sync for highest accuracy</span>
        </label>
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={allowEstimatedFallback}
          disabled={strictSync}
          onChange={(event) => setAllowEstimatedFallback(event.target.checked)}
        />
        <span>Allow development estimated timing if WhisperX is missing</span>
      </label>
      <button className="button primary" type="button" disabled={busy || !lyricsText.trim()} onClick={exportShorts}>
        {busy ? "Working..." : "Export dynamic lyric Shorts"}
      </button>
      {status ? <p className="status">{status}</p> : null}
      {error ? <p className="error">{error}</p> : null}
      <RhythmFlowPreview intelligence={intelligence} />
      <LyricTimingPreview intelligence={intelligence} />
      {result?.outputs.length ? (
        <div className="outputList">
          {result.outputs.map((output) => (
            <a className="button secondary" href={`${output.downloadUrl}?download=1`} key={output.path}>
              {output.label}
            </a>
          ))}
        </div>
      ) : null}
    </section>
  );
}
