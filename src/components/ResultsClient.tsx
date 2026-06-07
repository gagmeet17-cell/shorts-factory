"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { HighlightList } from "./HighlightList";
import { VideoPreview } from "./VideoPreview";
import type { AnalysisResult, GeneratedShort, TextOverlay } from "@/lib/types";

function downloadTimeLabel(seconds?: number) {
  if (!seconds) return "time unknown";
  return seconds <= 1 ? "~1 sec" : `~${seconds} sec`;
}

function audioPreviewUrl(videoId: string, seconds: number) {
  return `/api/audio-preview/${videoId}/${seconds.toFixed(2)}.m4a`;
}

export function ResultsClient({
  analysis,
  initialShorts,
  initialBurnCaptions,
  initialHasCaptions,
  initialTextOverlays,
  initialSoundtrackName,
}: {
  analysis: AnalysisResult;
  initialShorts: GeneratedShort[];
  initialBurnCaptions: boolean;
  initialHasCaptions: boolean;
  initialTextOverlays: TextOverlay[];
  initialSoundtrackName: string | null;
}) {
  const initialSelection = useMemo(
    () =>
      new Set(
        analysis.highlights
          .slice(0, analysis.settings.count)
          .map((highlight) => highlight.timestamp),
      ),
    [analysis.highlights, analysis.settings.count],
  );
  const [selected, setSelected] = useState(initialSelection);
  const [shorts, setShorts] = useState<GeneratedShort[]>(initialShorts);
  const [hasCaptions, setHasCaptions] = useState(initialHasCaptions);
  const [burnCaptions, setBurnCaptions] = useState(initialBurnCaptions);
  const [textOverlays, setTextOverlays] = useState<TextOverlay[]>(initialTextOverlays);
  const [textDirty, setTextDirty] = useState(false);
  const [soundtrackName, setSoundtrackName] = useState(initialSoundtrackName);
  const [soundtrackUploading, setSoundtrackUploading] = useState(false);
  const [textStatus, setTextStatus] = useState(
    initialTextOverlays.length
      ? `Ready: ${initialTextOverlays.length} custom text overlay${
          initialTextOverlays.length === 1 ? "" : "s"
        } will render on each Short.`
      : "No custom text overlays yet.",
  );
  const [transcribing, setTranscribing] = useState(false);
  const [captionStatus, setCaptionStatus] = useState(
    initialHasCaptions
      ? "Ready: captions are available for this project."
      : "Not started: transcribe with Local Whisper when you are ready.",
  );
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [audioStatus, setAudioStatus] = useState("Audio previews are preloading...");
  const [message, setMessage] = useState(
    initialShorts.length
      ? `Done: ${initialShorts.length} Shorts are ready to download.`
      : "Ready: choose moments, then render Shorts.",
  );

  const selectedHighlights = analysis.highlights.filter((highlight) =>
    selected.has(highlight.timestamp),
  );
  const audioWarning = analysis.audioDiagnostics?.warning;

  useEffect(() => {
    let cancelled = false;

    async function preloadAudio() {
      const previews = analysis.highlights.map((highlight) =>
        fetch(`${audioPreviewUrl(analysis.videoId, highlight.timestamp)}?v=${Date.now()}`).then(
          (response) => {
            if (!response.ok) {
              throw new Error("Preview failed.");
            }
          },
        ),
      );

      const results = await Promise.allSettled(previews);
      if (!cancelled) {
        const ready = results.filter((result) => result.status === "fulfilled").length;
        setAudioStatus(`Audio previews ready: ${ready}/${analysis.highlights.length}.`);
      }
    }

    void preloadAudio();

    return () => {
      cancelled = true;
    };
  }, [analysis.highlights, analysis.videoId]);

  function toggle(timestamp: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(timestamp)) {
        next.delete(timestamp);
      } else {
        next.add(timestamp);
      }
      return next;
    });
  }

  async function renderShorts() {
    if (selectedHighlights.length === 0) {
      setError("Select at least one moment.");
      return;
    }

    if (burnCaptions && !hasCaptions) {
      setError("Transcribe with Local Whisper first, or turn captions off.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage(`Rendering ${selectedHighlights.length} selected Shorts...`);

    try {
      const savedTextOverlays = await persistTextOverlays(textOverlays, {
        quiet: true,
      });
      const response = await fetch("/api/render", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          videoId: analysis.videoId,
          selectedHighlights,
          burnCaptions,
          customTextOverlays: savedTextOverlays,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Render failed.");
      setShorts(result.shorts);
      setMessage(`Done: ${result.shorts.length} Shorts are ready to download.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Render failed.");
      setMessage("Stopped: render needs your attention.");
    } finally {
      setBusy(false);
    }
  }

  async function saveBurnCaptions(nextValue: boolean) {
    const previousValue = burnCaptions;
    setBurnCaptions(nextValue);
    setError("");

    try {
      const response = await fetch("/api/project-edits", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          videoId: analysis.videoId,
          burnCaptions: nextValue,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save captions setting.");
      setBurnCaptions(Boolean(result.edits.burnCaptions));
      setCaptionStatus(
        nextValue
          ? hasCaptions
            ? "Ready: captions will be burned into rendered Shorts."
            : "Captions are on, but you still need to transcribe this video."
          : hasCaptions
            ? "Ready: captions are saved, but burn-in is off."
            : "Not started: transcribe with Local Whisper when you are ready.",
      );
    } catch (caught) {
      setBurnCaptions(previousValue);
      setError(
        caught instanceof Error ? caught.message : "Could not save captions setting.",
      );
    }
  }

  async function persistTextOverlays(
    overlaysToSave = textOverlays,
    options: { quiet?: boolean } = {},
  ) {
    const cleanOverlays = overlaysToSave.filter((overlay) => overlay.text.trim());
    if (!options.quiet) {
      setTextStatus("Saving custom text overlays...");
    }
    setError("");

    try {
      const response = await fetch("/api/project-edits", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          videoId: analysis.videoId,
          customTextOverlays: cleanOverlays,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save text overlays.");
      const saved = result.edits.customTextOverlays as TextOverlay[];
      setTextOverlays(saved);
      setTextDirty(false);
      setTextStatus(
        saved.length
          ? `Ready: ${saved.length} custom text overlay${
              saved.length === 1 ? "" : "s"
            } will render on each Short.`
          : "No custom text overlays yet.",
      );
      return saved;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save text overlays.");
      setTextStatus("Stopped: custom text overlays were not saved.");
      throw caught;
    }
  }

  function addTextOverlay() {
    setTextDirty(true);
    setTextStatus("Editing: add text, choose when it appears, then save or render.");
    setTextOverlays([
      ...textOverlays,
      {
        id: `text-${Date.now()}`,
        text: "",
        startSeconds: 0,
        durationSeconds: 3,
        position: "middle",
      },
    ]);
  }

  function updateTextOverlay(id: string, patch: Partial<TextOverlay>) {
    setTextDirty(true);
    setTextStatus("Editing: custom text changes will be used when you render.");
    setTextOverlays(
      textOverlays.map((overlay) =>
        overlay.id === id ? { ...overlay, ...patch } : overlay,
      ),
    );
  }

  function removeTextOverlay(id: string) {
    setTextDirty(true);
    setTextStatus("Editing: custom text changes will be used when you render.");
    setTextOverlays(textOverlays.filter((overlay) => overlay.id !== id));
  }

  async function uploadSoundtrack(file: File | null) {
    if (!file) return;

    setSoundtrackUploading(true);
    setError("");
    setAudioStatus("Saving replacement audio...");

    try {
      const formData = new FormData();
      formData.append("videoId", analysis.videoId);
      formData.append("soundtrack", file);
      const response = await fetch("/api/project-audio", {
        method: "POST",
        body: formData,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Replacement audio failed.");
      setSoundtrackName(result.soundtrack.originalName);
      setAudioStatus("Replacement audio ready. Rendered Shorts will use it.");
      setMessage("Replacement audio saved. Render again to get sound.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Replacement audio failed.");
      setAudioStatus("Stopped: replacement audio was not saved.");
    } finally {
      setSoundtrackUploading(false);
    }
  }

  async function transcribeVideo() {
    setTranscribing(true);
    setError("");
    setCaptionStatus("Extracting audio and running Local Whisper...");

    try {
      const response = await fetch("/api/transcribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ videoId: analysis.videoId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Transcription failed.");
      setHasCaptions(true);
      setCaptionStatus(
        `Ready: ${result.captions.cueCount} caption cues saved for this project.`,
      );
      setMessage("Captions are ready. Render with captions on when you want burn-in.");
    } catch (caught) {
      setCaptionStatus("Failed: Local Whisper needs your attention.");
      setError(caught instanceof Error ? caught.message : "Transcription failed.");
    } finally {
      setTranscribing(false);
    }
  }

  async function saveShorts(shortId?: string) {
    setSaving(true);
    setError("");
    setMessage(shortId ? "Saving Short to Downloads..." : "Saving all Shorts to Downloads...");

    try {
      const response = await fetch("/api/save-download", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          videoId: analysis.videoId,
          shortId,
          all: !shortId,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Save failed.");
      setMessage(
        `Saved ${result.saved.length} Short${result.saved.length === 1 ? "" : "s"} to your Downloads folder.`,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Save failed.");
      setMessage("Stopped: saving needs your attention.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="shell">
      <section className="hero compact">
        <p className="eyebrow">Analysis complete</p>
        <h1>Detected best moments</h1>
        <p className="lede">
          Review the highlights, skip anything you do not want, then render MP4
          Shorts locally.
        </p>
      </section>

      <aside
        className={`statusWindow ${busy || saving || transcribing ? "working" : ""}`}
        aria-live="polite"
      >
        <strong>Status</strong>
        <span>{message}</span>
      </aside>

      {audioWarning ? (
        <section className="panel warningPanel">
          <div>
            <h2>Audio warning</h2>
            <p className="muted">{audioWarning}</p>
            <p className="muted">
              Shorts Factory will not alter or boost the source audio. Add audio
              below only if you want to replace the silent track.
            </p>
          </div>
          <span className="pill danger">No usable sound</span>
        </section>
      ) : null}

      <section className="panel soundPanel">
        <div className="sectionHeader">
          <div>
            <h2>Sound</h2>
            <p className="muted">
              {soundtrackName
                ? `Replacement audio ready: ${soundtrackName}`
                : "Add music or audio here when the source video is silent."}
            </p>
          </div>
          <label className="button secondary uploadButton">
            {soundtrackUploading ? "Uploading..." : "Add audio"}
            <input
              type="file"
              accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac"
              disabled={soundtrackUploading}
              onChange={(event) => void uploadSoundtrack(event.target.files?.item(0) ?? null)}
            />
          </label>
        </div>
      </section>

      <section className="panel textPanel">
        <div className="sectionHeader">
          <div>
            <h2>Custom text</h2>
            <p className="muted">{textStatus}</p>
          </div>
          <button className="button secondary" type="button" onClick={addTextOverlay}>
            Add text
          </button>
        </div>
        {textOverlays.length ? (
          <div className="textOverlayList">
            {textOverlays.map((overlay) => (
              <div className="textOverlayRow" key={overlay.id}>
                <label className="field textInput">
                  <span>Text</span>
                  <input
                    type="text"
                    placeholder="Text to show on the Short"
                    value={overlay.text}
                    onChange={(event) =>
                      updateTextOverlay(overlay.id, { text: event.target.value })
                    }
                  />
                </label>
                <label className="field">
                  <span>Starts</span>
                  <input
                    min="0"
                    step="0.1"
                    type="number"
                    value={overlay.startSeconds}
                    onChange={(event) =>
                      updateTextOverlay(overlay.id, {
                        startSeconds: Number(event.target.value),
                      })
                    }
                  />
                </label>
                <label className="field">
                  <span>Length</span>
                  <input
                    min="0.1"
                    step="0.1"
                    type="number"
                    value={overlay.durationSeconds}
                    onChange={(event) =>
                      updateTextOverlay(overlay.id, {
                        durationSeconds: Number(event.target.value),
                      })
                    }
                  />
                </label>
                <label className="field">
                  <span>Position</span>
                  <select
                    value={overlay.position}
                    onChange={(event) =>
                      updateTextOverlay(overlay.id, {
                        position: event.target.value as TextOverlay["position"],
                      })
                    }
                  >
                    <option value="top">Top</option>
                    <option value="middle">Middle</option>
                    <option value="bottom">Bottom</option>
                  </select>
                </label>
                <button
                  className="button secondary"
                  type="button"
                  onClick={() => removeTextOverlay(overlay.id)}
                >
                  Remove
                </button>
              </div>
            ))}
            <button
              className="button primary inline"
              type="button"
              disabled={!textDirty}
              onClick={() => void persistTextOverlays()}
            >
              {textDirty ? "Save text" : "Text saved"}
            </button>
          </div>
        ) : (
          <div className="empty small">Add text that appears at a chosen time in every rendered Short.</div>
        )}
      </section>

      <section className="panel captionsPanel">
        <div className="sectionHeader">
          <div>
            <h2>Captions</h2>
            <p className="muted">{captionStatus}</p>
          </div>
          <span className={`pill ${hasCaptions ? "success" : "neutral"}`}>
            {hasCaptions ? "Transcript ready" : "No transcript"}
          </span>
        </div>
        <div className="captionControls">
          <button
            className="button primary"
            type="button"
            disabled={transcribing || busy}
            onClick={transcribeVideo}
          >
            {transcribing ? "Transcribing..." : "Transcribe with Local Whisper"}
          </button>
          <label className="toggleControl">
            <input
              type="checkbox"
              checked={burnCaptions}
              onChange={(event) => saveBurnCaptions(event.target.checked)}
            />
            <span>Burn captions into rendered Shorts</span>
          </label>
        </div>
      </section>

      <section className="resultsGrid">
        <div className="panel">
          <div className="sectionHeader">
            <div>
              <h2>Highlights</h2>
              <p className="muted">
                {analysis.highlights.length} candidates from a{" "}
                {Math.round(analysis.duration)}s video
              </p>
              <p className="muted">{audioStatus}</p>
            </div>
            <span className="pill">{selected.size} selected</span>
          </div>
          <HighlightList
            videoId={analysis.videoId}
            highlights={analysis.highlights}
            selected={selected}
            onToggle={toggle}
          />
          {error ? <p className="error">{error}</p> : null}
          <button
            className="button primary"
            type="button"
            disabled={busy}
            onClick={renderShorts}
          >
            {busy ? "Rendering..." : "Render selected Shorts"}
          </button>
          <Link className="button secondary" href="/">
            Upload another video
          </Link>
        </div>

        <div className="panel">
          <div className="sectionHeader">
            <div>
              <h2>Generated Shorts</h2>
              <p className="muted">
                {shorts.length
                  ? "These MP4s are saved locally and ready."
                  : "Previews appear here after rendering."}
              </p>
            </div>
          </div>
          {shorts.length ? (
            <div className="downloadStrip">
              <button
                className="button primary"
                type="button"
                disabled={saving}
                onClick={() => saveShorts()}
              >
                {saving ? "Saving..." : "Save all to Downloads"}
              </button>
              {shorts.map((item, index) => (
                <a
                  className="button secondary"
                  href={`${item.downloadUrl}?download=1`}
                  download
                  key={item.id}
                >
                  Browser download {index + 1} -{" "}
                  {downloadTimeLabel(item.estimatedDownloadSeconds)}
                </a>
              ))}
            </div>
          ) : null}
          <div className="shortGrid">
            {shorts.length ? (
              shorts.map((item) => (
                <VideoPreview
                  item={item}
                  key={item.id}
                  saving={saving}
                  onSave={() => saveShorts(item.id)}
                />
              ))
            ) : (
              <div className="empty">No MP4s rendered yet.</div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
