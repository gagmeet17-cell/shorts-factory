import { NextResponse } from "next/server";

import { runEnhancedPreview } from "@/features/dynamicLyrics/services/dynamicLyricsPipeline";
import type { EnhancedVideoLyricsSettings } from "@/features/dynamicLyrics/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as EnhancedVideoLyricsSettings & {
      allowEstimatedFallback?: boolean;
      syncOffsetSeconds?: number;
      strictSync?: boolean;
      clipStartSeconds?: number;
      clipDurationSeconds?: number;
    };

    if (!body.videoId) {
      return NextResponse.json({ error: "Missing video id." }, { status: 400 });
    }

    if (!body.lyricsText?.trim()) {
      return NextResponse.json({ error: "Paste lyrics before generating preview." }, { status: 400 });
    }

    const result = await runEnhancedPreview({
      ...body,
      aspectRatio: body.aspectRatio ?? "original",
      preset: body.preset ?? "auto",
      allowEstimatedFallback: Boolean(body.allowEstimatedFallback),
      syncOffsetSeconds: Number(body.syncOffsetSeconds ?? 0),
      strictSync: Boolean(body.strictSync),
      clipStartSeconds: Number(body.clipStartSeconds ?? 0),
      clipDurationSeconds: Number(body.clipDurationSeconds ?? 20),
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
      { error: error instanceof Error ? error.message : "Enhanced preview failed." },
      { status: 500 },
    );
  }
}
