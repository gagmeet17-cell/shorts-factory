"use client";

import { useState } from "react";

import { LyricStyleSelector } from "./LyricStyleSelector";
import { LyricTimingPreview } from "./LyricTimingPreview";
import { RhythmFlowPreview } from "./RhythmFlowPreview";
import type {
  AspectRatioOption,
  DynamicLyricsJobResult,
  LyricIntelligenceResult,
  LyricStylePreset,
} from "./types";

const aspectRatios: AspectRatioOption[] = ["original", "16:9", "9:16", "both"];

export function EnhancedVideoLyricsPanel() {
  const [file, setFile] = useState<File | null>(null);
  const [videoId, setVideoId] = useState<string | null>(null);
  const [lyricsText, setLyricsText] = useState("");
  const [aspectRatio, setAspectRatio] = useState<AspectRatioOption>("original");
  const [preset, setPreset] = useState<LyricStylePreset>("auto");
  const [fps, setFps] = useState<30 | 60>(30);
  const [applyTrimToExport, setApplyTrimToExport] = useState(false);
  const [clipStartSeconds, setClipStartSeconds] = useState(0);
  const [clipDurationSeconds, setClipDurationSeconds] = useState(20);
  const [syncOffsetSeconds, setSyncOffsetSeconds] = useState(0);
  const [strictSync, setStrictSync] = useState(true);
  const [intelligence, setIntelligence] = useState<LyricIntelligenceResult | null>(null);
  const [result, setResult] = useState<DynamicLyricsJobResult | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [allowEstimatedFallback, setAllowEstimatedFallback] = useState(false);
  const [enhancements, setEnhancements] = useState({
    mildSharpen: false,
    contrastBoost: false,
    cinematicColorGrade: false,
    audioNormalization: true,
    backgroundBlur: false,
  });

  function updateEnhancement(key: keyof typeof enhancements, value: boolean) {
    setEnhancements((current) => ({ ...current, [key]: value }));
  }

  async function uploadVideo() {
    if (!file) throw new Error("Choose a video first.");
    if (videoId) return videoId;
    const formData = new FormData();
    formData.append("video", file);
    const response = await fetch("/api/upload", { method: "POST", body: formData });
    const upload = await response.json();
    if (!response.ok) throw new Error(upload.error || "Upload failed.");
    const nextVideoId = String(upload.videoId);
    setVideoId(nextVideoId);
    return nextVideoId;
  }

  async function previewTiming() {
    setBusy(true);
    setError("");
    setStatus("Uploading and aligning lyrics...");

    try {
      const videoId = await uploadVideo();
      const response = await fetch("/api/dynamic-lyrics/timing", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          videoId,
          lyricsText,
          allowEstimatedFallback: strictSync ? false : allowEstimatedFallback,
          strictSync,
          syncOffsetSeconds,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Timing failed.");
      setIntelligence(data.intelligence);
      setResult(data);
      setPreviewUrl(null);
      setStatus("Timing preview is ready.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Timing failed.");
      setStatus("");
    } finally {
      setBusy(false);
    }
  }

  async function exportEnhanced() {
    setBusy(true);
    setError("");
    setStatus("Exporting enhanced video with dynamic lyric assets...");

    try {
      const videoId = await uploadVideo();
      const response = await fetch("/api/dynamic-lyrics/enhance", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          videoId,
          lyricsText,
          aspectRatio,
          preset,
          allowEstimatedFallback: strictSync ? false : allowEstimatedFallback,
          strictSync,
          syncOffsetSeconds,
          fps,
          clipStartSeconds: applyTrimToExport ? clipStartSeconds : undefined,
          clipDurationSeconds: applyTrimToExport ? clipDurationSeconds : undefined,
          enhancements,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Export failed.");
      setIntelligence(data.intelligence);
      setResult(data);
      setPreviewUrl(null);
      setStatus("Enhanced export finished.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Export failed.");
      setStatus("");
    } finally {
      setBusy(false);
    }
  }

  async function generatePreview() {
    setBusy(true);
    setError("");
    setStatus("Rendering enhanced preview...");

    try {
      const ensuredVideoId = await uploadVideo();
      const response = await fetch("/api/dynamic-lyrics/enhance-preview", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          videoId: ensuredVideoId,
          lyricsText,
          aspectRatio,
          preset,
          allowEstimatedFallback: strictSync ? false : allowEstimatedFallback,
          strictSync,
          syncOffsetSeconds,
          clipStartSeconds,
          clipDurationSeconds,
          fps,
          enhancements,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Preview failed.");
      setPreviewUrl(data.previewUrl ?? null);
      setIntelligence(data.intelligence ?? null);
      setResult(data);
      setStatus("Enhanced preview is ready.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Preview failed.");
      setStatus("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel dynamicModePanel">
      <div className="sectionHeader">
        <div>
          <h2>Enhanced Video with Dynamic Lyrics</h2>
          <p className="muted">Full-video enhancement, word timing, subtitles, reports, and MP4 exports.</p>
        </div>
      </div>
      <label className="dropzone compactDrop">
        <input
          type="file"
          accept="video/*,.mp4,.mov,.m4v,.webm,.mkv,.avi"
          onChange={(event) => {
            setFile(event.target.files?.item(0) ?? null);
            setVideoId(null);
            setPreviewUrl(null);
            setResult(null);
            setIntelligence(null);
            setError("");
          }}
        />
        <span>{file ? file.name : "Upload full video"}</span>
      </label>
      <label className="field">
        <span>Pasted lyrics</span>
        <textarea value={lyricsText} onChange={(event) => setLyricsText(event.target.value)} placeholder="Paste the final lyrics here..." />
      </label>
      <div className="twoCol">
        <label className="field">
          <span>Output aspect ratio</span>
          <select value={aspectRatio} onChange={(event) => setAspectRatio(event.target.value as AspectRatioOption)}>
            {aspectRatios.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <LyricStyleSelector value={preset} onChange={setPreset} />
      </div>
      <div className="threeCol">
        <label className="field">
          <span>FPS</span>
          <select value={fps} onChange={(event) => setFps(Number(event.target.value) as 30 | 60)}>
            <option value={30}>30 fps</option>
            <option value={60}>60 fps</option>
          </select>
        </label>
        <label className="field">
          <span>Clip start (seconds)</span>
          <input
            type="number"
            min={0}
            step={0.5}
            value={clipStartSeconds}
            onChange={(event) => setClipStartSeconds(Math.max(0, Number(event.target.value) || 0))}
          />
        </label>
        <label className="field">
          <span>Clip duration (seconds)</span>
          <input
            type="number"
            min={3}
            step={1}
            value={clipDurationSeconds}
            onChange={(event) => setClipDurationSeconds(Math.max(3, Number(event.target.value) || 20))}
          />
        </label>
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={applyTrimToExport}
          onChange={(event) => setApplyTrimToExport(event.target.checked)}
        />
        <span>Trim final enhanced export to this clip window</span>
      </label>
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
      <div className="checkGrid">
        {Object.entries(enhancements).map(([key, value]) => (
          <label className="check" key={key}>
            <input type="checkbox" checked={value} onChange={(event) => updateEnhancement(key as keyof typeof enhancements, event.target.checked)} />
            <span>{key.replace(/[A-Z]/g, (match) => ` ${match.toLowerCase()}`)}</span>
          </label>
        ))}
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
      <div className="buttonRow">
        <button className="button secondary" type="button" disabled={busy || !lyricsText.trim()} onClick={previewTiming}>
          Preview lyric sync
        </button>
        <button className="button secondary" type="button" disabled={busy || !lyricsText.trim()} onClick={generatePreview}>
          Generate enhanced preview
        </button>
        <button className="button primary" type="button" disabled={busy || !lyricsText.trim()} onClick={exportEnhanced}>
          {busy ? "Working..." : "Export enhanced video"}
        </button>
      </div>
      {status ? <p className="status">{status}</p> : null}
      {error ? <p className="error">{error}</p> : null}
      <RhythmFlowPreview intelligence={intelligence} />
      <LyricTimingPreview intelligence={intelligence} />
      {previewUrl ? (
        <div className="panel previewPanel">
          <div className="sectionHeader">
            <div>
              <h3>Enhanced preview</h3>
              <p className="muted">Review this render before final export.</p>
            </div>
          </div>
          <video className="previewVideo" controls src={previewUrl} />
        </div>
      ) : null}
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
