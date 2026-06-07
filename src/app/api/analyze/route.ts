import { NextResponse } from "next/server";

import { analyzeAudio } from "@/lib/analyzeAudio";
import { analyzeScenes } from "@/lib/analyzeScenes";
import { analyzeAudioDiagnostics, getVideoDuration } from "@/lib/ffmpeg";
import { scoreHighlights } from "@/lib/highlightScorer";
import { ensureBaseDirs, findSourceVideo, saveAnalysis } from "@/lib/paths";
import {
  shortTypes,
  type AnalysisResult,
  type AnalysisSettings,
  type ShortType,
  type VideoStyle,
  type ViralStrength,
} from "@/lib/types";

export const runtime = "nodejs";

const counts = new Set([1, 3, 5, 10]);
const shortDurations = new Set([10, 15, 20, 30, 45, 60]);
const previewDurations = new Set([5, 10, 15, 20, 30]);
const styles: VideoStyle[] = [
  "Music Video",
  "Anime Song",
  "Podcast",
  "Gaming",
  "Talking Head",
];
const strengths: ViralStrength[] = ["Clean", "Strong", "Extreme"];

function parseSettings(body: Record<string, unknown>): AnalysisSettings {
  const count = Number(body.count);
  const shortDurationSeconds = Number(body.shortDurationSeconds);
  const audioPreviewSeconds = Number(body.audioPreviewSeconds);
  const requestedTypes = Array.isArray(body.shortTypes) ? body.shortTypes : [];
  const validTypes = requestedTypes.filter((type): type is ShortType =>
    shortTypes.includes(type as ShortType),
  );
  const style = styles.includes(body.style as VideoStyle)
    ? (body.style as VideoStyle)
    : "Music Video";
  const viralStrength = strengths.includes(body.viralStrength as ViralStrength)
    ? (body.viralStrength as ViralStrength)
    : "Strong";

  return {
    count: counts.has(count) ? (count as 1 | 3 | 5 | 10) : 3,
    shortTypes: validTypes.length ? validTypes : ["hook", "beatDrop"],
    style,
    viralStrength,
    shortDurationSeconds: shortDurations.has(shortDurationSeconds)
      ? shortDurationSeconds
      : 20,
    audioPreviewSeconds: previewDurations.has(audioPreviewSeconds)
      ? audioPreviewSeconds
      : 10,
  };
}

export async function POST(request: Request) {
  try {
    await ensureBaseDirs();
    const body = (await request.json()) as Record<string, unknown>;
    const videoId = String(body.videoId || "");

    if (!videoId) {
      return NextResponse.json({ error: "Missing video id." }, { status: 400 });
    }

    const settings = parseSettings(body);
    const sourcePath = await findSourceVideo(videoId);
    const [duration, audioWindows, scenes, audioDiagnostics] = await Promise.all([
      getVideoDuration(sourcePath),
      analyzeAudio(sourcePath),
      analyzeScenes(sourcePath),
      analyzeAudioDiagnostics(sourcePath),
    ]);
    const highlights = scoreHighlights(audioWindows, scenes, settings, duration);
    const result: AnalysisResult = {
      videoId,
      duration,
      settings,
      highlights,
      audioDiagnostics,
    };

    await saveAnalysis(result);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Analysis failed." },
      { status: 500 },
    );
  }
}
