import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

import {
  assertInside,
  readUploadMetadata,
  saveUploadMetadata,
  uploadDir,
  uploadsRoot,
} from "@/lib/paths";
import type { UploadAsset } from "@/lib/types";

export const runtime = "nodejs";

const allowedAudioExtensions = new Set([".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac"]);

async function saveSoundtrack({
  videoId,
  file,
}: {
  videoId: string;
  file: File;
}): Promise<UploadAsset> {
  const extension = path.extname(file.name).toLowerCase();
  const looksLikeAudio =
    file.type.startsWith("audio/") || allowedAudioExtensions.has(extension);

  if (!looksLikeAudio || !allowedAudioExtensions.has(extension)) {
    throw new Error("Soundtrack must be MP3, WAV, M4A, AAC, OGG, or FLAC.");
  }

  const dir = uploadDir(videoId);
  assertInside(uploadsRoot, dir);
  await mkdir(dir, { recursive: true });
  const storedAs = `soundtrack${extension}`;
  const filePath = path.join(dir, storedAs);
  assertInside(dir, filePath);
  const bytes = Buffer.from(await file.arrayBuffer());
  await writeFile(filePath, bytes);

  return {
    kind: "soundtrack",
    originalName: file.name || storedAs,
    storedAs,
    mimeType: file.type || "application/octet-stream",
    size: bytes.length,
  };
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const videoId = String(formData.get("videoId") || "");
    const file = formData.get("soundtrack");

    if (!videoId) {
      return NextResponse.json({ error: "Missing video id." }, { status: 400 });
    }

    if (!(file instanceof File) || file.size <= 0) {
      return NextResponse.json({ error: "Choose an audio file first." }, { status: 400 });
    }

    const metadata = await readUploadMetadata(videoId);
    const soundtrack = await saveSoundtrack({ videoId, file });
    const next = { ...metadata, soundtrack };
    await saveUploadMetadata(next);

    return NextResponse.json({ soundtrack });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Soundtrack could not be saved.",
      },
      { status: 500 },
    );
  }
}
