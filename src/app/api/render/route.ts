import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

import { captionsExist, normalizeTextOverlays, readProjectEdits } from "@/lib/captions";
import { getVideoDuration } from "@/lib/ffmpeg";
import { generateShorts } from "@/lib/generateShorts";
import {
  ensureBaseDirs,
  exportDir,
  findCoverImage,
  findSoundtrackAudio,
  findSourceVideo,
  readAnalysis,
} from "@/lib/paths";
import type { Highlight } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    await ensureBaseDirs();
    const body = (await request.json()) as {
      videoId?: string;
      selectedHighlights?: Highlight[];
      burnCaptions?: boolean;
      customTextOverlays?: unknown;
    };

    if (!body.videoId) {
      return NextResponse.json({ error: "Missing video id." }, { status: 400 });
    }

    const analysis = await readAnalysis(body.videoId);
    const edits = await readProjectEdits(body.videoId);
    const burnCaptions =
      typeof body.burnCaptions === "boolean" ? body.burnCaptions : edits.burnCaptions;

    if (burnCaptions && !(await captionsExist(body.videoId))) {
      return NextResponse.json(
        { error: "Transcribe with Local Whisper first, or turn captions off." },
        { status: 400 },
      );
    }

    const sourcePath = await findSourceVideo(body.videoId);
    const coverPath = await findCoverImage(body.videoId);
    const soundtrackPath = await findSoundtrackAudio(body.videoId);
    const sourceDuration = await getVideoDuration(sourcePath);
    const selectedHighlights =
      Array.isArray(body.selectedHighlights) && body.selectedHighlights.length
        ? body.selectedHighlights
        : analysis.highlights;
    const customTextOverlays = Array.isArray(body.customTextOverlays)
      ? normalizeTextOverlays(body.customTextOverlays)
      : edits.customTextOverlays;

    const shorts = await generateShorts({
      videoId: body.videoId,
      sourcePath,
      coverPath,
      soundtrackPath,
      highlights: selectedHighlights,
      settings: analysis.settings,
      sourceDuration,
      burnCaptions,
      textOverlays: customTextOverlays,
    });

    const manifestPath = path.join(exportDir(body.videoId), "shorts.json");
    await mkdir(path.dirname(manifestPath), { recursive: true });
    await writeFile(manifestPath, JSON.stringify({ videoId: body.videoId, shorts }, null, 2));

    return NextResponse.json({ videoId: body.videoId, shorts });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Render failed." },
      { status: 500 },
    );
  }
}
