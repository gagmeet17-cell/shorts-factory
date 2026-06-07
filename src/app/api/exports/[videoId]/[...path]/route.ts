import { readFile } from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

import { assertInside, exportDir } from "@/lib/paths";

export const runtime = "nodejs";

const contentTypes: Record<string, string> = {
  ".mp4": "video/mp4",
  ".json": "application/json",
  ".srt": "application/x-subrip",
  ".ass": "text/plain; charset=utf-8",
  ".wav": "audio/wav",
};

export async function GET(
  request: Request,
  context: { params: Promise<{ videoId: string; path: string[] }> },
) {
  try {
    const params = await context.params;
    const dir = exportDir(params.videoId);
    const filePath = path.join(dir, ...params.path);
    assertInside(dir, filePath);
    const bytes = await readFile(filePath);
    const extension = path.extname(filePath).toLowerCase();
    const disposition = new URL(request.url).searchParams.get("download") === "1"
      ? "attachment"
      : "inline";

    return new NextResponse(bytes, {
      headers: {
        "content-type": contentTypes[extension] ?? "application/octet-stream",
        "content-disposition": `${disposition}; filename="${path.basename(filePath)}"`,
        "content-length": String(bytes.length),
      },
    });
  } catch {
    return NextResponse.json({ error: "Export not found." }, { status: 404 });
  }
}
