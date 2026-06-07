import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  assertInside,
  captionsPath,
  editsPath,
  exportsRoot,
  transcriptionDir,
} from "./paths";
import type { CaptionCue, CaptionsFile, ProjectEdits, TextOverlay } from "./types";

type WhisperSegment = {
  id?: number;
  start?: number;
  end?: number;
  text?: string;
};

type WhisperJson = {
  text?: string;
  segments?: WhisperSegment[];
};

export function srtPath(videoId: string) {
  return path.join(transcriptionDir(videoId), "captions.srt");
}

export function vttPath(videoId: string) {
  return path.join(transcriptionDir(videoId), "captions.vtt");
}

export function transcriptionAudioPath(videoId: string) {
  return path.join(transcriptionDir(videoId), "audio.wav");
}

export function shortCaptionPath(videoId: string, shortId: string) {
  return path.join(transcriptionDir(videoId), `${shortId}.srt`);
}

export async function readProjectEdits(videoId: string): Promise<ProjectEdits> {
  try {
    const filePath = editsPath(videoId);
    assertInside(exportsRoot, filePath);
    const raw = await readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<ProjectEdits>;

    return {
      videoId,
      updatedAt:
        typeof parsed.updatedAt === "string"
          ? parsed.updatedAt
          : new Date(0).toISOString(),
      burnCaptions: Boolean(parsed.burnCaptions),
      customTextOverlays: normalizeTextOverlays(parsed.customTextOverlays),
    };
  } catch {
    return {
      videoId,
      updatedAt: new Date(0).toISOString(),
      burnCaptions: false,
      customTextOverlays: [],
    };
  }
}

export function normalizeTextOverlays(value: unknown): TextOverlay[] {
  if (!Array.isArray(value)) return [];

  return value
    .map<TextOverlay | null>((item, index) => {
      if (!item || typeof item !== "object") return null;
      const overlay = item as Partial<TextOverlay>;
      const text = String(overlay.text ?? "").trim().slice(0, 90);
      const startSeconds = Number(overlay.startSeconds);
      const durationSeconds = Number(overlay.durationSeconds);
      const position = overlay.position;

      if (!text) return null;

      return {
        id:
          typeof overlay.id === "string" && overlay.id.trim()
            ? overlay.id.trim().slice(0, 48)
            : `text-${index + 1}`,
        text,
        startSeconds:
          Number.isFinite(startSeconds) && startSeconds >= 0
            ? Math.min(600, Number(startSeconds.toFixed(2)))
            : 0,
        durationSeconds:
          Number.isFinite(durationSeconds) && durationSeconds > 0
            ? Math.min(120, Number(durationSeconds.toFixed(2)))
            : 3,
        position:
          position === "top" || position === "middle" || position === "bottom"
            ? position
            : "middle",
      };
    })
    .filter((item): item is TextOverlay => item !== null)
    .slice(0, 20);
}

export async function saveProjectEdits(
  videoId: string,
  updates: Partial<Pick<ProjectEdits, "burnCaptions" | "customTextOverlays">>,
) {
  const current = await readProjectEdits(videoId);
  const next: ProjectEdits = {
    ...current,
    ...updates,
    customTextOverlays: updates.customTextOverlays
      ? normalizeTextOverlays(updates.customTextOverlays)
      : current.customTextOverlays,
    videoId,
    updatedAt: new Date().toISOString(),
  };
  const filePath = editsPath(videoId);
  assertInside(exportsRoot, filePath);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(next, null, 2));
  return next;
}

function timestamp(seconds: number, decimal: "," | ".") {
  const safe = Math.max(0, seconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const wholeSeconds = Math.floor(safe % 60);
  const millis = Math.round((safe - Math.floor(safe)) * 1000);
  const pad = (value: number, length = 2) => String(value).padStart(length, "0");

  return `${pad(hours)}:${pad(minutes)}:${pad(wholeSeconds)}${decimal}${pad(
    millis,
    3,
  )}`;
}

export function captionsToSrt(cues: CaptionCue[]) {
  return cues
    .map(
      (cue, index) =>
        `${index + 1}\n${timestamp(cue.start, ",")} --> ${timestamp(
          cue.end,
          ",",
        )}\n${cue.text.trim()}\n`,
    )
    .join("\n");
}

export function captionsToVtt(cues: CaptionCue[]) {
  return `WEBVTT\n\n${cues
    .map(
      (cue) =>
        `${timestamp(cue.start, ".")} --> ${timestamp(cue.end, ".")}\n${cue.text.trim()}\n`,
    )
    .join("\n")}`;
}

export function normalizeWhisperJson(videoId: string, json: WhisperJson) {
  const cues = (json.segments ?? [])
    .map<CaptionCue | null>((segment, index) => {
      const start = Number(segment.start);
      const end = Number(segment.end);
      const text = String(segment.text ?? "").trim();

      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || !text) {
        return null;
      }

      return {
        id: Number.isInteger(segment.id) ? Number(segment.id) : index,
        start,
        end,
        text,
      };
    })
    .filter((cue): cue is CaptionCue => cue !== null);

  if (!cues.length) {
    throw new Error("Whisper finished, but no timed caption segments were found.");
  }

  return {
    videoId,
    generatedAt: new Date().toISOString(),
    engine: "local-whisper" as const,
    sourceAudioPath: transcriptionAudioPath(videoId),
    text: String(json.text ?? cues.map((cue) => cue.text).join(" ")).trim(),
    cues,
    srtPath: srtPath(videoId),
    vttPath: vttPath(videoId),
  } satisfies CaptionsFile;
}

export async function saveCaptions(captions: CaptionsFile) {
  const captionFile = captionsPath(captions.videoId);
  const srtFile = srtPath(captions.videoId);
  const vttFile = vttPath(captions.videoId);
  assertInside(exportsRoot, captionFile);
  assertInside(exportsRoot, srtFile);
  assertInside(exportsRoot, vttFile);
  await mkdir(path.dirname(captionFile), { recursive: true });
  await writeFile(captionFile, JSON.stringify(captions, null, 2));
  await writeFile(srtFile, captionsToSrt(captions.cues));
  await writeFile(vttFile, captionsToVtt(captions.cues));
}

export async function readCaptions(videoId: string) {
  const filePath = captionsPath(videoId);
  assertInside(exportsRoot, filePath);
  const raw = await readFile(filePath, "utf8");
  return JSON.parse(raw) as CaptionsFile;
}

export async function captionsExist(videoId: string) {
  try {
    await stat(captionsPath(videoId));
    return true;
  } catch {
    return false;
  }
}

export async function writeShortCaptions({
  videoId,
  shortId,
  clipStart,
  clipDuration,
}: {
  videoId: string;
  shortId: string;
  clipStart: number;
  clipDuration: number;
}) {
  const captions = await readCaptions(videoId);
  const clipEnd = clipStart + clipDuration;
  const cues = captions.cues
    .filter((cue) => cue.end > clipStart && cue.start < clipEnd)
    .map((cue, index) => ({
      ...cue,
      id: index + 1,
      start: Math.max(0, cue.start - clipStart),
      end: Math.min(clipDuration, cue.end - clipStart),
    }))
    .filter((cue) => cue.end > cue.start && cue.text.trim());

  if (!cues.length) {
    return null;
  }

  const filePath = shortCaptionPath(videoId, shortId);
  assertInside(exportsRoot, filePath);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, captionsToSrt(cues));
  return filePath;
}
