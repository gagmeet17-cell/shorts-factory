import { NextResponse } from "next/server";

import { normalizeTextOverlays, readProjectEdits, saveProjectEdits } from "@/lib/captions";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      videoId?: string;
      burnCaptions?: boolean;
      customTextOverlays?: unknown;
    };

    if (!body.videoId) {
      return NextResponse.json({ error: "Missing video id." }, { status: 400 });
    }

    const edits = await saveProjectEdits(body.videoId, {
      ...(typeof body.burnCaptions === "boolean"
        ? { burnCaptions: body.burnCaptions }
        : {}),
      ...(Array.isArray(body.customTextOverlays)
        ? { customTextOverlays: normalizeTextOverlays(body.customTextOverlays) }
        : {}),
    });

    return NextResponse.json({ edits });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Project settings could not be saved.",
      },
      { status: 500 },
    );
  }
}

export async function GET(request: Request) {
  try {
    const videoId = new URL(request.url).searchParams.get("videoId");

    if (!videoId) {
      return NextResponse.json({ error: "Missing video id." }, { status: 400 });
    }

    return NextResponse.json({ edits: await readProjectEdits(videoId) });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Project settings could not be loaded.",
      },
      { status: 500 },
    );
  }
}
