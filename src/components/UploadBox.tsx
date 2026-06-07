"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { ShortTypeSelector } from "./ShortTypeSelector";
import type { ShortType, TextOverlay, VideoStyle, ViralStrength } from "@/lib/types";

const counts = [1, 3, 5, 10] as const;
const shortDurations = [10, 15, 20, 30, 45, 60] as const;
const previewDurations = [5, 10, 15, 20, 30] as const;
const styles: VideoStyle[] = [
  "Music Video",
  "Anime Song",
  "Podcast",
  "Gaming",
  "Talking Head",
];
const strengths: ViralStrength[] = ["Clean", "Strong", "Extreme"];

export function UploadBox() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [soundtrack, setSoundtrack] = useState<File | null>(null);
  const [assets, setAssets] = useState<File[]>([]);
  const [count, setCount] = useState<(typeof counts)[number]>(3);
  const [shortDurationSeconds, setShortDurationSeconds] =
    useState<(typeof shortDurations)[number]>(20);
  const [audioPreviewSeconds, setAudioPreviewSeconds] =
    useState<(typeof previewDurations)[number]>(10);
  const [shortTypes, setShortTypes] = useState<ShortType[]>([
    "hook",
    "beatDrop",
    "commentBait",
  ]);
  const [style, setStyle] = useState<VideoStyle>("Music Video");
  const [viralStrength, setViralStrength] = useState<ViralStrength>("Strong");
  const [textOverlays, setTextOverlays] = useState<TextOverlay[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const fileLabel = useMemo(() => {
    if (!file) return "Drop a video here, or click to choose";
    const size = `${(file.size / 1024 / 1024).toFixed(1)} MB`;
    return `${file.name} (${size})`;
  }, [file]);
  const coverLabel = useMemo(() => {
    if (!cover) return "Optional cover image";
    return cover.name;
  }, [cover]);
  const soundtrackLabel = useMemo(() => {
    if (!soundtrack) return "Optional replacement audio";
    return soundtrack.name;
  }, [soundtrack]);
  const assetLabel = useMemo(() => {
    if (!assets.length) return "Optional extra images or videos";
    return `${assets.length} extra asset${assets.length === 1 ? "" : "s"} selected`;
  }, [assets.length]);

  async function createShorts() {
    if (!file) {
      setError("Choose a video first.");
      return;
    }

    setBusy(true);
    setError("");

    try {
      setStatus("Uploading video...");
      const formData = new FormData();
      formData.append("video", file);
      if (cover) {
        formData.append("cover", cover);
      }
      if (soundtrack) {
        formData.append("soundtrack", soundtrack);
      }
      for (const asset of assets) {
        formData.append("assets", asset);
      }
      const uploadResponse = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const upload = await uploadResponse.json();
      if (!uploadResponse.ok) throw new Error(upload.error || "Upload failed.");

      const customTextOverlays = textOverlays.filter((overlay) =>
        overlay.text.trim(),
      );

      if (customTextOverlays.length) {
        setStatus("Saving custom text...");
        const editsResponse = await fetch("/api/project-edits", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            videoId: upload.videoId,
            customTextOverlays,
          }),
        });
        const edits = await editsResponse.json();
        if (!editsResponse.ok) {
          throw new Error(edits.error || "Custom text could not be saved.");
        }
      }

      setStatus("Analyzing loudness, beats, bass, and scene changes...");
      const analyzeResponse = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          videoId: upload.videoId,
          count,
          shortTypes,
          style,
          viralStrength,
          shortDurationSeconds,
          audioPreviewSeconds,
        }),
      });
      const analysis = await analyzeResponse.json();
      if (!analyzeResponse.ok) {
        throw new Error(analysis.error || "Analysis failed.");
      }

      setStatus("Opening detected moments...");
      router.push(`/results/${upload.videoId}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
      setStatus("");
      setBusy(false);
    }
  }

  function addTextOverlay() {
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
    setTextOverlays(
      textOverlays.map((overlay) =>
        overlay.id === id ? { ...overlay, ...patch } : overlay,
      ),
    );
  }

  function removeTextOverlay(id: string) {
    setTextOverlays(textOverlays.filter((overlay) => overlay.id !== id));
  }

  return (
    <section className="panel uploadPanel">
      <label
        className="dropzone"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          setFile(event.dataTransfer.files.item(0));
        }}
      >
        <input
          type="file"
          accept="video/*,.mp4,.mov,.m4v,.webm,.mkv,.avi"
          onChange={(event) => setFile(event.target.files?.item(0) ?? null)}
        />
        <span>{fileLabel}</span>
      </label>

      <div className="assetPickers">
        <label className="assetPicker">
          <span>{coverLabel}</span>
          <small>Used as the first-second intro overlay.</small>
          <input
            type="file"
            accept="image/*,.jpg,.jpeg,.png,.webp"
            onChange={(event) => setCover(event.target.files?.item(0) ?? null)}
          />
        </label>
        <label className="assetPicker">
          <span>{soundtrackLabel}</span>
          <small>Used when source video has no usable sound.</small>
          <input
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac"
            onChange={(event) => setSoundtrack(event.target.files?.item(0) ?? null)}
          />
        </label>
        <label className="assetPicker">
          <span>{assetLabel}</span>
          <small>Saved locally for editing/B-roll assets.</small>
          <input
            type="file"
            multiple
            accept="image/*,video/*,.jpg,.jpeg,.png,.webp,.mp4,.mov,.m4v,.webm,.mkv,.avi"
            onChange={(event) =>
              setAssets(Array.from(event.target.files ?? []))
            }
          />
        </label>
      </div>

      <fieldset className="field">
        <legend>Number of Shorts</legend>
        <div className="segmented">
          {counts.map((item) => (
            <button
              className={count === item ? "selected" : ""}
              type="button"
              key={item}
              onClick={() => setCount(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="twoCol">
        <label className="field">
          <span>Short/song length</span>
          <select
            value={shortDurationSeconds}
            onChange={(event) =>
              setShortDurationSeconds(
                Number(event.target.value) as (typeof shortDurations)[number],
              )
            }
          >
            {shortDurations.map((seconds) => (
              <option value={seconds} key={seconds}>
                {seconds} seconds
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Beat/audio preview length</span>
          <select
            value={audioPreviewSeconds}
            onChange={(event) =>
              setAudioPreviewSeconds(
                Number(event.target.value) as (typeof previewDurations)[number],
              )
            }
          >
            {previewDurations.map((seconds) => (
              <option value={seconds} key={seconds}>
                {seconds} seconds
              </option>
            ))}
          </select>
        </label>
      </div>

      <ShortTypeSelector value={shortTypes} onChange={setShortTypes} />

      <section className="textSetup">
        <div className="sectionHeader compactHeader">
          <div>
            <h2>Custom text</h2>
            <p className="muted">
              Add text at a chosen timestamp inside every rendered Short.
            </p>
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
          </div>
        ) : null}
      </section>

      <div className="twoCol">
        <label className="field">
          <span>Style</span>
          <select value={style} onChange={(event) => setStyle(event.target.value as VideoStyle)}>
            {styles.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Viral strength</span>
          <select
            value={viralStrength}
            onChange={(event) => setViralStrength(event.target.value as ViralStrength)}
          >
            {strengths.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
      </div>

      {error ? <p className="error">{error}</p> : null}
      {status ? <p className="status">{status}</p> : null}

      <button className="button primary" type="button" disabled={busy} onClick={createShorts}>
        {busy ? "Working..." : "Create Shorts"}
      </button>
    </section>
  );
}
