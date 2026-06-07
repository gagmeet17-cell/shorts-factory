import { copyFile, mkdir, readFile, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { NextResponse } from "next/server";

import { assertInside, exportDir, exportsRoot } from "@/lib/paths";
import type { GeneratedShort } from "@/lib/types";

export const runtime = "nodejs";

function downloadsDir() {
  return path.join(os.homedir(), "Downloads");
}

function safeName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "-");
}

async function readShorts(videoId: string) {
  const manifestPath = path.join(exportDir(videoId), "shorts.json");
  assertInside(exportsRoot, manifestPath);
  const raw = await readFile(manifestPath, "utf8");
  return (JSON.parse(raw).shorts ?? []) as GeneratedShort[];
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      videoId?: string;
      shortId?: string;
      all?: boolean;
    };

    if (!body.videoId) {
      return NextResponse.json({ error: "Missing video id." }, { status: 400 });
    }

    const shorts = await readShorts(body.videoId);
    const selected = body.all
      ? shorts
      : shorts.filter((item) => item.id === body.shortId);

    if (!selected.length) {
      return NextResponse.json({ error: "No Shorts found to save." }, { status: 404 });
    }

    const destinationDir = downloadsDir();
    await mkdir(destinationDir, { recursive: true });

    const saved = [];
    for (const item of selected) {
      const sourcePath = assertInside(exportsRoot, item.path);
      await stat(sourcePath);
      const destination = path.join(
        destinationDir,
        safeName(`Shorts-Factory-${body.videoId}-${path.basename(sourcePath)}`),
      );
      await copyFile(sourcePath, destination);
      const destinationStats = await stat(destination);
      saved.push({
        id: item.id,
        path: destination,
        fileSizeBytes: destinationStats.size,
      });
    }

    return NextResponse.json({ saved });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Save failed." },
      { status: 500 },
    );
  }
}
