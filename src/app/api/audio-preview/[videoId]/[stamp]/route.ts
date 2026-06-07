import { mkdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

import { ffmpegPath, getVideoDuration, runCommand } from "@/lib/ffmpeg";
import {
  assertInside,
  exportsRoot,
  findSoundtrackAudio,
  findSourceVideo,
  previewsDir,
  readAnalysis,
} from "@/lib/paths";

export const runtime = "nodejs";

function parseStamp(stamp: string) {
  const normalized = stamp.replace(/\.m4a$/i, "");
  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    throw new Error("Invalid preview timestamp.");
  }

  const timestamp = Number.parseFloat(normalized);
  if (!Number.isFinite(timestamp) || timestamp < 0) {
    throw new Error("Invalid preview timestamp.");
  }

  return timestamp;
}

function previewFileName(timestamp: number, seconds: number, sourceKind: "source" | "soundtrack") {
  return `highlight-${timestamp.toFixed(2).replace(".", "-")}-${seconds}s-${sourceKind}.m4a`;
}

async function fileExists(filePath: string) {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ videoId: string; stamp: string }> },
) {
  try {
    const { videoId, stamp } = await context.params;
    const timestamp = parseStamp(stamp);
    const sourcePath = await findSourceVideo(videoId);
    const soundtrackPath = await findSoundtrackAudio(videoId);
    const previewSourcePath = soundtrackPath ?? sourcePath;
    const [duration, analysis] = await Promise.all([
      getVideoDuration(previewSourcePath),
      readAnalysis(videoId).catch(() => null),
    ]);
    const requestedPreviewDuration =
      analysis?.settings.audioPreviewSeconds && analysis.settings.audioPreviewSeconds > 0
        ? analysis.settings.audioPreviewSeconds
        : 10;
    const previewDirectory = previewsDir(videoId);
    const outputPath = path.join(
      previewDirectory,
      previewFileName(timestamp, requestedPreviewDuration, soundtrackPath ? "soundtrack" : "source"),
    );
    assertInside(exportsRoot, outputPath);

    if (!(await fileExists(outputPath))) {
      await mkdir(previewDirectory, { recursive: true });
      const previewDuration = Math.min(requestedPreviewDuration, duration);
      const start = soundtrackPath
        ? 0
        : Math.max(
            0,
            Math.min(duration - previewDuration, timestamp - previewDuration * 0.4),
          );

      await runCommand(
        ffmpegPath,
        [
          "-y",
          "-ss",
          start.toFixed(2),
          "-t",
          previewDuration.toFixed(2),
          "-i",
          previewSourcePath,
          "-vn",
          "-c:a",
          "aac",
          "-b:a",
          "128k",
          "-movflags",
          "+faststart",
          outputPath,
        ],
        { timeoutMs: 120000 },
      );
    }

    const bytes = await readFile(outputPath);
    return new NextResponse(bytes, {
      headers: {
        "content-type": "audio/mp4",
        "content-length": String(bytes.length),
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Audio preview could not be created.",
      },
      { status: 500 },
    );
  }
}
