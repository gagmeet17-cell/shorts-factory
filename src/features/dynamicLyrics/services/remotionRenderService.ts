import path from "node:path";
import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import type { AddressInfo } from "node:net";

import type {
  DynamicLyricsPresetConfig,
  LyricIntelligenceResult,
} from "../types";

type RuntimeImport = <T = unknown>(specifier: string) => Promise<T>;

const runtimeImport = new Function(
  "specifier",
  "return import(specifier)",
) as RuntimeImport;

async function createLocalMediaUrl(filePath: string) {
  const sourceStats = await stat(filePath);
  const extension = path.extname(filePath).toLowerCase();
  const contentType =
    extension === ".mov"
      ? "video/quicktime"
      : extension === ".webm"
        ? "video/webm"
        : extension === ".mkv"
          ? "video/x-matroska"
          : "video/mp4";

  const server = createServer((request, response) => {
    if (!request.url?.startsWith("/source")) {
      response.statusCode = 404;
      response.end("Not found");
      return;
    }

    const rangeHeader = request.headers.range;
    const commonHeaders = {
      "accept-ranges": "bytes",
      "cache-control": "no-store",
      "content-type": contentType,
    };

    if (!rangeHeader) {
      response.writeHead(200, {
        ...commonHeaders,
        "content-length": sourceStats.size,
      });
      if (request.method === "HEAD") {
        response.end();
        return;
      }
      createReadStream(filePath).pipe(response);
      return;
    }

    const [startRaw, endRaw] = rangeHeader.replace(/bytes=/i, "").split("-");
    const start = Number.parseInt(startRaw || "0", 10);
    const end = endRaw ? Number.parseInt(endRaw, 10) : sourceStats.size - 1;
    const safeStart = Number.isFinite(start) ? Math.max(0, start) : 0;
    const safeEnd = Number.isFinite(end)
      ? Math.min(sourceStats.size - 1, end)
      : sourceStats.size - 1;
    const chunkLength = safeEnd - safeStart + 1;

    response.writeHead(206, {
      ...commonHeaders,
      "content-length": chunkLength,
      "content-range": `bytes ${safeStart}-${safeEnd}/${sourceStats.size}`,
    });
    if (request.method === "HEAD") {
      response.end();
      return;
    }
    createReadStream(filePath, { start: safeStart, end: safeEnd }).pipe(response);
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });

  const address = server.address() as AddressInfo;
  const mediaUrl = `http://127.0.0.1:${address.port}/source.mp4`;

  return {
    mediaUrl,
    close: async () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}

export async function renderDynamicLyricsVideo({
  outputPath,
  intelligence,
  preset,
  sourceVideoPath,
  trimStartSeconds = 0,
  durationSeconds,
  fit = "cover",
  width = 1080,
  height = 1920,
  fps = 30,
}: {
  outputPath: string;
  intelligence: LyricIntelligenceResult;
  preset: DynamicLyricsPresetConfig;
  sourceVideoPath?: string;
  trimStartSeconds?: number;
  durationSeconds?: number;
  fit?: "cover" | "contain";
  width?: number;
  height?: number;
  fps?: 30 | 60;
}) {
  const [{ bundle }, { renderMedia, selectComposition }] = await Promise.all([
    runtimeImport<typeof import("@remotion/bundler")>("@remotion/bundler"),
    runtimeImport<typeof import("@remotion/renderer")>("@remotion/renderer"),
  ]);
  const entryPoint = path.join(
    process.cwd(),
    "src",
    "features",
    "dynamicLyrics",
    "render",
    "entry.tsx",
  );
  const serveUrl = await bundle({
    entryPoint,
    webpackOverride: (config) => config,
  });
  const renderDurationSeconds = durationSeconds ?? Math.max(
    1,
    ...intelligence.words.map((word) => word.end + 0.8),
  );

  const localSource = sourceVideoPath
    ? await createLocalMediaUrl(sourceVideoPath)
    : null;

  const inputProps = {
    intelligence,
    preset,
    background: sourceVideoPath ? ("transparent" as const) : ("preview" as const),
    sourceVideoPath: localSource?.mediaUrl,
    trimStartSeconds,
    durationSeconds: renderDurationSeconds,
    fit,
  };
  const composition = await selectComposition({
    serveUrl,
    id: "DynamicLyrics",
    inputProps,
  });

  try {
    await renderMedia({
      composition: {
        ...composition,
        durationInFrames: Math.ceil(renderDurationSeconds * fps),
        fps,
        width,
        height,
      },
      serveUrl,
      codec: "h264",
      crf: 16,
      x264Preset: "slow",
      audioBitrate: "256k",
      outputLocation: outputPath,
      inputProps,
    });
  } finally {
    await localSource?.close();
  }

  return outputPath;
}

export const renderDynamicLyricOverlay = renderDynamicLyricsVideo;
