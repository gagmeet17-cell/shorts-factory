import { NextResponse } from "next/server";

import { runEnhancedLyrics } from "@/features/dynamicLyrics/services/dynamicLyricsPipeline";
import type { EnhancedVideoLyricsSettings } from "@/features/dynamicLyrics/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as EnhancedVideoLyricsSettings & {
      allowEstimatedFallback?: boolean;
      syncOffsetSeconds?: number;
      strictSync?: boolean;
    };

    if (!body.videoId) {
      return NextResponse.json({ error: "Missing video id." }, { status: 400 });
    }

    if (!body.lyricsText?.trim()) {
      return NextResponse.json({ error: "Paste lyrics before exporting." }, { status: 400 });
    }

    const result = await runEnhancedLyrics({
      ...body,
      aspectRatio: body.aspectRatio ?? "original",
      preset: body.preset ?? "auto",
      allowEstimatedFallback: Boolean(body.allowEstimatedFallback),
      syncOffsetSeconds: Number(body.syncOffsetSeconds ?? 0),
      strictSync: Boolean(body.strictSync),
      clipStartSeconds: Number(body.clipStartSeconds ?? 0),
      clipDurationSeconds:
        body.clipDurationSeconds !== undefined
          ? Number(body.clipDurationSeconds)
          : undefined,
      fps: body.fps ?? 30,
      enhancements: {
        mildSharpen: Boolean(body.enhancements?.mildSharpen),
        contrastBoost: Boolean(body.enhancements?.contrastBoost),
        cinematicColorGrade: Boolean(body.enhancements?.cinematicColorGrade),
        audioNormalization: Boolean(body.enhancements?.audioNormalization),
        backgroundBlur: Boolean(body.enhancements?.backgroundBlur),
      },
    });

    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Enhanced dynamic lyric export failed." },
      { status: 500 },
    );
  }
}
