import { NextResponse } from "next/server";

import { generateTimingArtifacts } from "@/features/dynamicLyrics/services/dynamicLyricsPipeline";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      videoId?: string;
      lyricsText?: string;
      allowEstimatedFallback?: boolean;
      syncOffsetSeconds?: number;
      strictSync?: boolean;
    };

    if (!body.videoId) {
      return NextResponse.json({ error: "Missing video id." }, { status: 400 });
    }

    if (!body.lyricsText?.trim()) {
      return NextResponse.json({ error: "Paste lyrics before generating timing." }, { status: 400 });
    }

    const result = await generateTimingArtifacts({
      videoId: body.videoId,
      lyricsText: body.lyricsText,
      allowEstimated: body.allowEstimatedFallback,
      syncOffsetSeconds: Number(body.syncOffsetSeconds ?? 0),
      strictSync: Boolean(body.strictSync),
    });

    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Dynamic lyric timing failed." },
      { status: 500 },
    );
  }
}
