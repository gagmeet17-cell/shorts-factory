import { NextResponse } from "next/server";

import { runShortsLyrics } from "@/features/dynamicLyrics/services/dynamicLyricsPipeline";
import type { ShortsLyricsSettings } from "@/features/dynamicLyrics/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ShortsLyricsSettings & {
      allowEstimatedFallback?: boolean;
      syncOffsetSeconds?: number;
      strictSync?: boolean;
    };

    if (!body.videoId) {
      return NextResponse.json({ error: "Missing video id." }, { status: 400 });
    }

    if (!body.lyricsText?.trim()) {
      return NextResponse.json({ error: "Paste lyrics before exporting Shorts." }, { status: 400 });
    }

    const result = await runShortsLyrics({
      ...body,
      count: body.count ?? 3,
      durationSeconds: body.durationSeconds ?? 30,
      clipType: body.clipType ?? "auto_best_moments",
      preset: body.preset ?? "auto",
      allowEstimatedFallback: Boolean(body.allowEstimatedFallback),
      syncOffsetSeconds: Number(body.syncOffsetSeconds ?? 0),
      strictSync: Boolean(body.strictSync),
      fps: body.fps ?? 30,
    });

    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Dynamic lyric Shorts export failed." },
      { status: 500 },
    );
  }
}
