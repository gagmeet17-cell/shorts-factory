import { existsSync } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import path from "node:path";

import {
  ffmpegEscapePath,
  ffmpegEscapeText,
  ffmpegPath,
  ffprobePath,
  runCommand,
} from "./ffmpeg";
import { writeShortCaptions } from "./captions";
import { assertInside, exportsRoot, shortsDir } from "./paths";
import type {
  AnalysisSettings,
  GeneratedShort,
  Highlight,
  ShortType,
  TextOverlay,
} from "./types";

const labels: Record<ShortType, string> = {
  hook: "WAIT FOR IT",
  beatDrop: "WAIT FOR IT",
  lyric: "WAIT FOR IT",
  character: "WAIT FOR IT",
  commentBait: "WAIT FOR IT",
};

const subLabels: Record<ShortType, string> = {
  hook: "Watch the next 20 seconds",
  beatDrop: "The payoff is coming",
  lyric: "Sing this line",
  character: "Cinematic moment",
  commentBait: "ZORO / SANJI / LAW / BLACKBEARD",
};

const estimatedMbps = 25;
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

type SourceColorMetadata = {
  colorRange?: string;
  colorSpace?: string;
  colorTransfer?: string;
  colorPrimaries?: string;
};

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

function estimateDownloadSeconds(fileSizeBytes: number) {
  const bits = fileSizeBytes * 8;
  const seconds = bits / (estimatedMbps * 1_000_000);
  return Math.max(1, Math.ceil(seconds));
}

function clipDuration(settings: AnalysisSettings) {
  return settings.shortDurationSeconds ?? 20;
}

function startOffset(type: ShortType) {
  if (type === "beatDrop") return 7;
  if (type === "hook") return 2;
  return 4;
}

function fontFile() {
  const candidates = [
    "C:/Windows/Fonts/arialbd.ttf",
    "C:/Windows/Fonts/segoeuib.ttf",
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
  ];

  return candidates.find((candidate) => existsSync(candidate));
}

function drawText({
  text,
  y,
  size,
  enable,
  color = "white",
}: {
  text: string;
  y: string;
  size: number;
  enable?: string;
  color?: string;
}) {
  const font = fontFile();
  const fontPart = font ? `fontfile='${ffmpegEscapePath(font)}':` : "";
  const enablePart = enable ? `:enable='${enable}'` : "";
  return `drawtext=${fontPart}text='${ffmpegEscapeText(
    text,
  )}':fontcolor=${color}:fontsize=${size}:line_spacing=16:borderw=5:bordercolor=black@0.72:x=(w-text_w)/2:y=${y}${enablePart}`;
}

function customOverlayY(position: TextOverlay["position"]) {
  if (position === "top") return "260";
  if (position === "bottom") return "h-570";
  return "(h-text_h)/2";
}

function customOverlayFilters(textOverlays: TextOverlay[], duration: number) {
  return textOverlays.map((overlay) => {
    const start = Math.max(0, Math.min(duration, overlay.startSeconds));
    const end = Math.max(start + 0.1, Math.min(duration, start + overlay.durationSeconds));

    return drawText({
      text: overlay.text,
      y: customOverlayY(overlay.position),
      size: overlay.text.length > 34 ? 48 : 62,
      enable: `between(t,${start.toFixed(2)},${end.toFixed(2)})`,
      color: "white",
    });
  });
}

function subtitleFilter(captionPath: string) {
  return `subtitles=filename='${ffmpegEscapePath(captionPath)}'`;
}

function buildVideoFilters(
  highlight: Highlight,
  duration: number,
  captionPath?: string | null,
  textOverlays: TextOverlay[] = [],
) {
  const cta =
    highlight.type === "commentBait"
      ? "COMMENT YOUR PICK"
      : "CHECK THE FULL SONG IN MY ACCOUNT";

  return [
    "scale=1080:1920:force_original_aspect_ratio=increase",
    "crop=1080:1920",
    "setsar=1",
    "format=yuv420p",
    drawText({
      text: labels[highlight.type],
      y: "150",
      size: highlight.type === "commentBait" ? 72 : 82,
      enable: "lt(t,3.2)",
      color: "white",
    }),
    drawText({
      text: subLabels[highlight.type],
      y: "h-430",
      size: 48,
      enable: "between(t,1.0,8.0)",
      color: "white",
    }),
    ...(highlight.type === "commentBait"
      ? [
          drawText({
            text: cta,
            y: "(h-text_h)/2",
            size: 70,
            enable: `gte(t,${(duration - 2.2).toFixed(2)})`,
            color: "white",
          }),
        ]
      : [
          drawText({
            text: "CHECK THE FULL SONG",
            y: "(h-text_h)/2-42",
            size: 58,
            enable: `gte(t,${(duration - 2.2).toFixed(2)})`,
            color: "white",
          }),
          drawText({
            text: "IN MY ACCOUNT",
            y: "(h-text_h)/2+42",
            size: 58,
            enable: `gte(t,${(duration - 2.2).toFixed(2)})`,
            color: "white",
          }),
        ]),
    ...(captionPath ? [subtitleFilter(captionPath)] : []),
    ...customOverlayFilters(textOverlays, duration),
  ].join(",");
}

function buildVideoFilterParts(
  highlight: Highlight,
  duration: number,
  captionPath?: string | null,
  textOverlays: TextOverlay[] = [],
) {
  const cta =
    highlight.type === "commentBait"
      ? "COMMENT YOUR PICK"
      : "CHECK THE FULL SONG IN MY ACCOUNT";

  const prep = [
    "scale=1080:1920:force_original_aspect_ratio=increase",
    "crop=1080:1920",
    "setsar=1",
    "format=rgba",
  ].join(",");

  const overlays = [
    drawText({
      text: labels[highlight.type],
      y: "150",
      size: highlight.type === "commentBait" ? 72 : 82,
      enable: "lt(t,3.2)",
      color: "white",
    }),
    drawText({
      text: subLabels[highlight.type],
      y: "h-430",
      size: 48,
      enable: "between(t,1.0,8.0)",
      color: "white",
    }),
    ...(highlight.type === "commentBait"
      ? [
          drawText({
            text: cta,
            y: "(h-text_h)/2",
            size: 70,
            enable: `gte(t,${(duration - 2.2).toFixed(2)})`,
            color: "white",
          }),
        ]
      : [
          drawText({
            text: "CHECK THE FULL SONG",
            y: "(h-text_h)/2-42",
            size: 58,
            enable: `gte(t,${(duration - 2.2).toFixed(2)})`,
            color: "white",
          }),
          drawText({
            text: "IN MY ACCOUNT",
            y: "(h-text_h)/2+42",
            size: 58,
            enable: `gte(t,${(duration - 2.2).toFixed(2)})`,
            color: "white",
          }),
        ]),
    ...(captionPath ? [subtitleFilter(captionPath)] : []),
    ...customOverlayFilters(textOverlays, duration),
    "format=yuv420p",
  ].join(",");

  return { prep, overlays };
}

function buildCoverFilter(
  highlight: Highlight,
  duration: number,
  captionPath?: string | null,
  textOverlays: TextOverlay[] = [],
) {
  const { prep, overlays } = buildVideoFilterParts(
    highlight,
    duration,
    captionPath,
    textOverlays,
  );

  return [
    `[0:v]${prep}[base]`,
    "[1:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,format=rgba,colorchannelmixer=aa=0.96[cover]",
    "[base][cover]overlay=0:0:enable='lt(t,1.35)'[covered]",
    `[covered]${overlays}[v]`,
  ].join(";");
}

export async function generateShorts({
  videoId,
  sourcePath,
  coverPath,
  soundtrackPath,
  highlights,
  settings,
  sourceDuration,
  burnCaptions = false,
  textOverlays = [],
}: {
  videoId: string;
  sourcePath: string;
  coverPath?: string | null;
  soundtrackPath?: string | null;
  highlights: Highlight[];
  settings: AnalysisSettings;
  sourceDuration: number;
  burnCaptions?: boolean;
  textOverlays?: TextOverlay[];
}) {
  const outputDir = shortsDir(videoId);
  await mkdir(outputDir, { recursive: true });

  const selected = highlights.slice(0, settings.count);
  const generated: GeneratedShort[] = [];
  const sourceColorMetadata = await readSourceColorMetadata(sourcePath);

  for (let index = 0; index < selected.length; index += 1) {
    const highlight = selected[index];
    const duration = Math.min(clipDuration(settings), Math.max(8, sourceDuration));
    const offset = startOffset(highlight.type);
    const start = Math.max(
      0,
      Math.min(sourceDuration - Math.min(duration, sourceDuration), highlight.timestamp - offset),
    );
    const actualDuration = Math.min(duration, sourceDuration - start);
    const shortId = `short-${index + 1}`;
    const outputPath = path.join(outputDir, `short-${index + 1}.mp4`);
    assertInside(exportsRoot, outputPath);
    const captionPath = burnCaptions
      ? await writeShortCaptions({
          videoId,
          shortId,
          clipStart: start,
          clipDuration: actualDuration,
        })
      : null;
    const args = [
      "-y",
      "-ss",
      start.toFixed(2),
      "-t",
      actualDuration.toFixed(2),
      "-i",
      sourcePath,
    ];

    if (coverPath) {
      args.push("-loop", "1", "-t", actualDuration.toFixed(2), "-i", coverPath);
    }

    if (soundtrackPath) {
      args.push("-stream_loop", "-1", "-i", soundtrackPath);
    }

    const audioInputIndex = soundtrackPath ? (coverPath ? 2 : 1) : 0;

    if (coverPath) {
      args.push(
        "-filter_complex",
        buildCoverFilter(highlight, actualDuration, captionPath, textOverlays),
        "-map",
        "[v]",
        "-map",
        `${audioInputIndex}:a:0?`,
      );
    } else {
      args.push(
        "-vf",
        buildVideoFilters(highlight, actualDuration, captionPath, textOverlays),
        "-map",
        "0:v:0",
        "-map",
        `${audioInputIndex}:a:0?`,
      );
    }

    await runCommand(
      ffmpegPath,
      [
        ...args,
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
        "-shortest",
        outputPath,
      ],
      { timeoutMs: 300000 },
    );

    const fileStats = await stat(outputPath);

    generated.push({
      id: shortId,
      type: highlight.type,
      highlightTimestamp: highlight.timestamp,
      score: highlight.score,
      path: outputPath,
      downloadUrl: `/api/exports/${videoId}/shorts/short-${index + 1}.mp4`,
      fileSizeBytes: fileStats.size,
      estimatedDownloadSeconds: estimateDownloadSeconds(fileStats.size),
    });
  }

  return generated;
}
