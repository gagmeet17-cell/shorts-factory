import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

import { getVideoDuration } from "@/lib/ffmpeg";
import { assertInside, ensureBaseDirs, uploadDir, uploadsRoot } from "@/lib/paths";
import type { UploadAsset, UploadMetadata } from "@/lib/types";

export const runtime = "nodejs";

const allowedVideoExtensions = new Set([
  ".mp4",
  ".mov",
  ".m4v",
  ".webm",
  ".mkv",
  ".avi",
]);
const allowedImageExtensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const allowedAudioExtensions = new Set([".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac"]);
const allowedAssetExtensions = new Set([
  ...allowedVideoExtensions,
  ...allowedImageExtensions,
]);

async function saveUploadedFile({
  file,
  dir,
  storedAs,
  kind,
}: {
  file: File;
  dir: string;
  storedAs: string;
  kind: UploadAsset["kind"];
}) {
  const filePath = path.join(dir, storedAs);
  assertInside(dir, filePath);
  const bytes = Buffer.from(await file.arrayBuffer());
  await writeFile(filePath, bytes, { flag: "wx" });

  return {
    kind,
    originalName: file.name,
    storedAs,
    mimeType: file.type || "application/octet-stream",
    size: bytes.length,
  } satisfies UploadAsset;
}

export async function POST(request: Request) {
  try {
    await ensureBaseDirs();
    const formData = await request.formData();
    const file = formData.get("video");
    const cover = formData.get("cover");
    const soundtrack = formData.get("soundtrack");
    const assets = formData
      .getAll("assets")
      .filter((item): item is File => item instanceof File && item.size > 0)
      .slice(0, 20);

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Choose a video file first." }, { status: 400 });
    }

    const originalName = file.name || "upload.mp4";
    const extension = path.extname(originalName).toLowerCase() || ".mp4";
    const looksLikeVideo =
      file.type.startsWith("video/") || allowedVideoExtensions.has(extension);

    if (!looksLikeVideo || !allowedVideoExtensions.has(extension)) {
      return NextResponse.json(
        { error: "Unsupported file type. Use a common video file like MP4 or MOV." },
        { status: 400 },
      );
    }

    const videoId = randomUUID().replace(/-/g, "").slice(0, 16);
    const dir = uploadDir(videoId);
    assertInside(uploadsRoot, dir);
    await mkdir(dir, { recursive: true });

    const source = await saveUploadedFile({
      file,
      dir,
      storedAs: `source${extension}`,
      kind: "source",
    });
    const sourcePath = path.join(dir, source.storedAs);

    let savedCover: UploadAsset | undefined;
    if (cover instanceof File && cover.size > 0) {
      const coverExtension = path.extname(cover.name).toLowerCase();
      const looksLikeImage =
        cover.type.startsWith("image/") || allowedImageExtensions.has(coverExtension);

      if (!looksLikeImage || !allowedImageExtensions.has(coverExtension)) {
        return NextResponse.json(
          { error: "Cover must be a JPG, PNG, or WebP image." },
          { status: 400 },
        );
      }

      savedCover = await saveUploadedFile({
        file: cover,
        dir,
        storedAs: `cover${coverExtension}`,
        kind: "cover",
      });
    }

    let savedSoundtrack: UploadAsset | undefined;
    if (soundtrack instanceof File && soundtrack.size > 0) {
      const soundtrackExtension = path.extname(soundtrack.name).toLowerCase();
      const looksLikeAudio =
        soundtrack.type.startsWith("audio/") ||
        allowedAudioExtensions.has(soundtrackExtension);

      if (!looksLikeAudio || !allowedAudioExtensions.has(soundtrackExtension)) {
        return NextResponse.json(
          { error: "Soundtrack must be MP3, WAV, M4A, AAC, OGG, or FLAC." },
          { status: 400 },
        );
      }

      savedSoundtrack = await saveUploadedFile({
        file: soundtrack,
        dir,
        storedAs: `soundtrack${soundtrackExtension}`,
        kind: "soundtrack",
      });
    }

    const assetDir = path.join(dir, "assets");
    assertInside(dir, assetDir);
    await mkdir(assetDir, { recursive: true });

    const savedAssets: UploadAsset[] = [];
    for (let index = 0; index < assets.length; index += 1) {
      const asset = assets[index];
      const assetExtension = path.extname(asset.name).toLowerCase();
      const looksLikeAsset =
        asset.type.startsWith("image/") ||
        asset.type.startsWith("video/") ||
        allowedAssetExtensions.has(assetExtension);

      if (!looksLikeAsset || !allowedAssetExtensions.has(assetExtension)) {
        return NextResponse.json(
          {
            error:
              "Extra assets must be common images or videos, like JPG, PNG, MP4, or MOV.",
          },
          { status: 400 },
        );
      }

      savedAssets.push(
        await saveUploadedFile({
          file: asset,
          dir: assetDir,
          storedAs: `asset-${index + 1}${assetExtension}`,
          kind: "asset",
        }),
      );
    }

    const metadata: UploadMetadata = {
      videoId,
      uploadedAt: new Date().toISOString(),
      source,
      cover: savedCover,
      soundtrack: savedSoundtrack,
      assets: savedAssets,
    };

    await writeFile(
      path.join(dir, "upload.json"),
      JSON.stringify(metadata, null, 2),
    );

    let duration: number | undefined;
    try {
      duration = await getVideoDuration(sourcePath);
    } catch {
      duration = undefined;
    }

    return NextResponse.json({
      videoId,
      fileName: originalName,
      duration,
      cover: savedCover,
      soundtrack: savedSoundtrack,
      assets: savedAssets,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Upload failed." },
      { status: 500 },
    );
  }
}
