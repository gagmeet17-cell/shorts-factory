import { mkdir } from "node:fs/promises";
import path from "node:path";

import {
  ffmpegEscapePath,
  ffmpegPath,
  ffprobePath,
  getVideoDuration,
  runCommand,
} from "@/lib/ffmpeg";
import { assertInside, exportDir, exportsRoot } from "@/lib/paths";

const x264QualityArgs = [
  "-c:v",
  "libx264",
  "-preset",
  "slow",
  "-crf",
  "17",
  "-profile:v",
  "high",
  "-x264-params",
  "aq-mode=3:aq-strength=0.9:psy-rd=1.0",
];

type SourceColorMetadata = {
  colorRange?: string;
  colorSpace?: string;
  colorTransfer?: string;
  colorPrimaries?: string;
};

const knownColorValues = new Set([
  "bt709",
  "bt470m",
  "bt470bg",
  "smpte170m",
  "smpte240m",
  "film",
  "bt2020nc",
  "bt2020c",
  "smpte2084",
  "arib-std-b67",
  "iec61966-2-1",
  "pc",
  "tv",
]);

function usableColorValue(value: unknown) {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim();
  if (!normalized || normalized === "unknown" || normalized === "unspecified") {
    return undefined;
  }
  return knownColorValues.has(normalized) ? normalized : undefined;
}

async function readSourceColorMetadata(sourcePath: string): Promise<SourceColorMetadata> {
  const result = await runCommand(
    ffprobePath,
    [
      "-v",
      "error",
      "-select_streams",
      "v:0",
      "-show_entries",
      "stream=color_range,color_space,color_transfer,color_primaries",
      "-of",
      "json",
      sourcePath,
    ],
    { timeoutMs: 30000 },
  ).catch(() => null);

  if (!result) return {};

  const parsed = JSON.parse(result.stdout || "{}") as {
    streams?: Array<{
      color_range?: string;
      color_space?: string;
      color_transfer?: string;
      color_primaries?: string;
    }>;
  };
  const stream = parsed.streams?.[0];

  return {
    colorRange: usableColorValue(stream?.color_range),
    colorSpace: usableColorValue(stream?.color_space),
    colorTransfer: usableColorValue(stream?.color_transfer),
    colorPrimaries: usableColorValue(stream?.color_primaries),
  };
}

function colorMetadataArgs(metadata: SourceColorMetadata) {
  const args: string[] = [];
  if (metadata.colorRange) args.push("-color_range", metadata.colorRange);
  if (metadata.colorSpace) args.push("-colorspace", metadata.colorSpace);
  if (metadata.colorTransfer) args.push("-color_trc", metadata.colorTransfer);
  if (metadata.colorPrimaries) args.push("-color_primaries", metadata.colorPrimaries);
  return args;
}

export function dynamicLyricsDir(videoId: string) {
  return path.join(exportDir(videoId), "dynamic-lyrics");
}

export function timingDir(videoId: string) {
  return path.join(dynamicLyricsDir(videoId), "timing");
}

export function subtitleDir(videoId: string) {
  return path.join(dynamicLyricsDir(videoId), "subtitles");
}

export function enhancedDir(videoId: string) {
  return path.join(dynamicLyricsDir(videoId), "enhanced");
}

export function lyricShortsDir(videoId: string) {
  return path.join(dynamicLyricsDir(videoId), "shorts");
}

export async function ensureDynamicLyricsDirs(videoId: string) {
  const dirs = [
    dynamicLyricsDir(videoId),
    timingDir(videoId),
    subtitleDir(videoId),
    enhancedDir(videoId),
    lyricShortsDir(videoId),
  ];
  for (const dir of dirs) {
    assertInside(exportsRoot, dir);
    await mkdir(dir, { recursive: true });
  }
}

export async function extractCleanAlignmentWav({
  videoId,
  sourcePath,
}: {
  videoId: string;
  sourcePath: string;
}) {
  await ensureDynamicLyricsDirs(videoId);
  const outputPath = path.join(timingDir(videoId), "alignment_48khz.wav");
  assertInside(exportsRoot, outputPath);

  await runCommand(
    ffmpegPath,
    [
      "-y",
      "-i",
      sourcePath,
      "-vn",
      "-ac",
      "1",
      "-ar",
      "48000",
      "-c:a",
      "pcm_s16le",
      outputPath,
    ],
    { timeoutMs: 180000 },
  );

  return outputPath;
}

function enhancementFilters(options: {
  width?: number;
  height?: number;
  mildSharpen?: boolean;
  contrastBoost?: boolean;
  cinematicColorGrade?: boolean;
  backgroundBlur?: boolean;
}) {
  const filters: string[] = [];
  if (options.width && options.height) {
    filters.push(
      `scale=${options.width}:${options.height}:force_original_aspect_ratio=increase`,
      `crop=${options.width}:${options.height}`,
    );
  }
  if (options.contrastBoost) filters.push("eq=contrast=1.08:saturation=1.12");
  if (options.cinematicColorGrade) filters.push("curves=preset=medium_contrast");
  if (options.mildSharpen) filters.push("unsharp=5:5:0.55:3:3:0.2");
  if (options.backgroundBlur) filters.push("drawbox=x=0:y=0:w=iw:h=ih:color=black@0.18:t=fill");
  filters.push("setsar=1", "format=yuv420p");
  return filters.join(",");
}

export async function exportEnhancedVideo({
  sourcePath,
  outputPath,
  aspect,
  normalizeAudio,
  enhancements,
  metadataSourcePath,
}: {
  sourcePath: string;
  outputPath: string;
  aspect: "original" | "16:9" | "9:16";
  normalizeAudio: boolean;
  metadataSourcePath?: string;
  enhancements: {
    mildSharpen?: boolean;
    contrastBoost?: boolean;
    cinematicColorGrade?: boolean;
    backgroundBlur?: boolean;
  };
}) {
  const dimensions =
    aspect === "16:9"
      ? { width: 1920, height: 1080 }
      : aspect === "9:16"
        ? { width: 1080, height: 1920 }
        : {};
  const filter = enhancementFilters({ ...enhancements, ...dimensions });
  const sourceColorMetadata = await readSourceColorMetadata(metadataSourcePath ?? sourcePath);
  const args = ["-y", "-i", sourcePath, "-vf", filter];

  if (normalizeAudio) {
    args.push("-af", "loudnorm=I=-16:TP=-1.5:LRA=11");
  }

  args.push(
    ...x264QualityArgs,
    "-map_metadata",
    "0",
    ...colorMetadataArgs(sourceColorMetadata),
    "-c:a",
    "aac",
    "-b:a",
    "256k",
    "-movflags",
    "+faststart",
    outputPath,
  );

  assertInside(exportsRoot, outputPath);
  await runCommand(ffmpegPath, args, { timeoutMs: 600000 });
  return outputPath;
}

export async function exportShortClip({
  sourcePath,
  outputPath,
  start,
  duration,
}: {
  sourcePath: string;
  outputPath: string;
  start: number;
  duration: number;
}) {
  assertInside(exportsRoot, outputPath);
  const sourceColorMetadata = await readSourceColorMetadata(sourcePath);
  await runCommand(
    ffmpegPath,
    [
      "-y",
      "-ss",
      start.toFixed(2),
      "-t",
      duration.toFixed(2),
      "-i",
      sourcePath,
      "-vf",
      "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,format=yuv420p",
      ...x264QualityArgs,
      "-map_metadata",
      "0",
      ...colorMetadataArgs(sourceColorMetadata),
      "-c:a",
      "aac",
      "-b:a",
      "256k",
      "-movflags",
      "+faststart",
      outputPath,
    ],
    { timeoutMs: 420000 },
  );
  return outputPath;
}

export function subtitleFilterPath(filePath: string) {
  return `subtitles=filename='${ffmpegEscapePath(filePath)}'`;
}

export async function getSafeSourceDuration(sourcePath: string) {
  return getVideoDuration(sourcePath).catch(() => 0);
}

export async function getVideoDimensions(sourcePath: string) {
  const result = await runCommand(
    ffprobePath,
    [
      "-v",
      "error",
      "-select_streams",
      "v:0",
      "-show_entries",
      "stream=width,height",
      "-of",
      "csv=s=x:p=0",
      sourcePath,
    ],
    { timeoutMs: 30000 },
  );
  const [width, height] = result.stdout
    .trim()
    .split("x")
    .map((value) => Number.parseInt(value, 10));

  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: 1920, height: 1080 };
  }

  return { width, height };
}
