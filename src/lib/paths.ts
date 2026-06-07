import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import type { AnalysisResult, UploadMetadata } from "./types";

export const projectRoot = process.env.SHORTS_FACTORY_DATA_DIR || process.cwd();
export const uploadsRoot = path.join(projectRoot, "uploads");
export const exportsRoot = path.join(projectRoot, "exports");

export async function ensureBaseDirs() {
  await mkdir(uploadsRoot, { recursive: true });
  await mkdir(exportsRoot, { recursive: true });
}

export function assertSafeId(id: string) {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
    throw new Error("Invalid video id.");
  }
}

export function assertInside(parent: string, child: string) {
  const parentResolved = path.resolve(parent);
  const childResolved = path.resolve(child);
  const parentWithSep = parentResolved.endsWith(path.sep)
    ? parentResolved
    : `${parentResolved}${path.sep}`;

  if (
    childResolved !== parentResolved &&
    !childResolved.toLowerCase().startsWith(parentWithSep.toLowerCase())
  ) {
    throw new Error("Invalid file path.");
  }

  return childResolved;
}

export function uploadDir(videoId: string) {
  assertSafeId(videoId);
  return path.join(uploadsRoot, videoId);
}

export function exportDir(videoId: string) {
  assertSafeId(videoId);
  return path.join(exportsRoot, videoId);
}

export function shortsDir(videoId: string) {
  return path.join(exportDir(videoId), "shorts");
}

export function previewsDir(videoId: string) {
  return path.join(exportDir(videoId), "previews");
}

export function transcriptionDir(videoId: string) {
  return path.join(exportDir(videoId), "transcription");
}

export function analysisPath(videoId: string) {
  return path.join(exportDir(videoId), "analysis.json");
}

export function captionsPath(videoId: string) {
  return path.join(exportDir(videoId), "captions.json");
}

export function editsPath(videoId: string) {
  return path.join(exportDir(videoId), "edits.json");
}

export async function findSourceVideo(videoId: string) {
  const dir = uploadDir(videoId);
  assertInside(uploadsRoot, dir);
  const files = await readdir(dir);
  const source = files.find((file) => file.startsWith("source."));

  if (!source) {
    throw new Error("Uploaded source video was not found.");
  }

  const fullPath = path.join(dir, source);
  assertInside(dir, fullPath);
  await stat(fullPath);
  return fullPath;
}

export async function readUploadMetadata(videoId: string) {
  const dir = uploadDir(videoId);
  const metadataPath = path.join(dir, "upload.json");
  assertInside(dir, metadataPath);
  const raw = await readFile(metadataPath, "utf8");
  return JSON.parse(raw) as UploadMetadata;
}

export async function findCoverImage(videoId: string) {
  const metadata = await readUploadMetadata(videoId).catch(() => null);
  if (!metadata?.cover) {
    return null;
  }

  const dir = uploadDir(videoId);
  const coverPath = path.join(dir, metadata.cover.storedAs);
  assertInside(dir, coverPath);
  await stat(coverPath);
  return coverPath;
}

export async function findSoundtrackAudio(videoId: string) {
  const metadata = await readUploadMetadata(videoId).catch(() => null);
  if (!metadata?.soundtrack) {
    return null;
  }

  const dir = uploadDir(videoId);
  const audioPath = path.join(dir, metadata.soundtrack.storedAs);
  assertInside(dir, audioPath);
  await stat(audioPath);
  return audioPath;
}

export async function saveUploadMetadata(metadata: UploadMetadata) {
  const dir = uploadDir(metadata.videoId);
  const metadataPath = path.join(dir, "upload.json");
  assertInside(dir, metadataPath);
  await mkdir(dir, { recursive: true });
  await writeFile(metadataPath, JSON.stringify(metadata, null, 2));
}

export async function saveAnalysis(result: AnalysisResult) {
  const dir = exportDir(result.videoId);
  await mkdir(dir, { recursive: true });
  const filePath = analysisPath(result.videoId);
  assertInside(exportsRoot, filePath);
  await writeFile(filePath, JSON.stringify(result, null, 2));
}

export async function readAnalysis(videoId: string) {
  const filePath = analysisPath(videoId);
  assertInside(exportsRoot, filePath);
  const raw = await readFile(filePath, "utf8");
  return JSON.parse(raw) as AnalysisResult;
}
