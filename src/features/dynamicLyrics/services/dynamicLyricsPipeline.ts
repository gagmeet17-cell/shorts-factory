import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { analyzeAudio } from "@/lib/analyzeAudio";
import { assertInside, exportsRoot, findSourceVideo } from "@/lib/paths";
import { createLyricIntelligence } from "../engine/lyricIntelligenceEngine";
import { generateWordTiming } from "../engine/wordTimingAligner";
import type {
  DynamicLyricsJobResult,
  EnhancedVideoLyricsSettings,
  LyricIntelligenceResult,
  LyricSection,
  ShortsLyricsSettings,
} from "../types";
import {
  enhancedDir,
  ensureDynamicLyricsDirs,
  exportEnhancedVideo,
  extractCleanAlignmentWav,
  getSafeSourceDuration,
  getVideoDimensions,
  lyricShortsDir,
  subtitleDir,
  timingDir,
} from "./ffmpegDynamicLyricsService";
import { renderDynamicLyricsVideo } from "./remotionRenderService";
import { writeRenderReport } from "./renderReportService";
import { exportAss, exportSrt, wordsToTimedJson } from "./subtitleExportService";
import { whisperXAdapter } from "./whisperxAdapter";
import { resolveLyricPreset } from "../presets/presetRegistry";

function downloadUrl(videoId: string, filePath: string) {
  const relative = path.relative(path.join(exportsRoot, videoId), filePath).replace(/\\/g, "/");
  return `/api/exports/${videoId}/${relative}`;
}

function outputFile(videoId: string, label: string, filePath: string) {
  return {
    label,
    path: filePath,
    downloadUrl: downloadUrl(videoId, filePath),
  };
}

function allowEstimatedFallback(explicit?: boolean) {
  return Boolean(explicit || process.env.DYNAMIC_LYRICS_ALLOW_ESTIMATED === "1");
}

function applySyncOffset(words: LyricIntelligenceResult["words"], offsetSeconds = 0) {
  if (!offsetSeconds) return words;
  return words.map((word) => ({
    ...word,
    start: Number(Math.max(0, word.start + offsetSeconds).toFixed(3)),
    end: Number(Math.max(0.06, word.end + offsetSeconds).toFixed(3)),
    timeAdjusted: true,
  }));
}

function shiftedIntelligence(
  intelligence: LyricIntelligenceResult,
  clipStart: number,
  clipDuration: number,
): LyricIntelligenceResult {
  const clipEnd = clipStart + clipDuration;
  const words = intelligence.words
    .filter((word) => word.end > clipStart && word.start < clipEnd)
    .map((word) => ({
      ...word,
      start: Number(Math.max(0, word.start - clipStart).toFixed(3)),
      end: Number(Math.min(clipDuration, word.end - clipStart).toFixed(3)),
    }))
    .filter((word) => word.end > word.start);
  const fresh = createLyricIntelligence(words, { width: 1080, height: 1920 });

  return {
    ...fresh,
    estimatedTiming: intelligence.estimatedTiming,
    warnings: [...fresh.warnings, ...intelligence.warnings],
  };
}

function sectionClipScore(section: LyricSection, clipType: ShortsLyricsSettings["clipType"]) {
  const hasFastRap = section.lines.some(
    (line) => line.flowType === "fast_rap" || line.flowType === "ultra_fast_rap",
  );
  const hasSlowLine = section.lines.some((line) => line.flowType === "slow_emotional");
  const base = section.energyScore * 0.55 + Math.min(1, section.wordDensity / 7) * 0.45;

  switch (clipType) {
    case "hook":
      return base + (section.type === "chorus" ? 2 : 0) + (section.wordDensity >= 2 ? 0.25 : 0);
    case "chorus":
      return base + (section.type === "chorus" ? 3 : -1);
    case "beat_drop":
      return base + (section.type === "drop" ? 3 : 0) + section.energyScore * 1.4;
    case "fast_rap_verse":
      return base + (section.type === "rap" ? 2 : 0) + (hasFastRap ? 2 : -1);
    case "emotional_line":
      return base + (hasSlowLine ? 2 : -0.5) + (1 - Math.min(1, section.wordDensity / 5));
    case "auto_best_moments":
    default:
      return base;
  }
}

function outputTypeForSection(
  section: LyricSection,
  clipType: ShortsLyricsSettings["clipType"],
) {
  if (clipType !== "auto_best_moments") {
    return clipType
      .replace("beat_drop", "drop")
      .replace("fast_rap_verse", "rap_verse")
      .replace("emotional_line", "emotional");
  }

  return section.type === "rap" ? "rap_verse" : section.type;
}

function resolveEnhancedAspects(aspectRatio: EnhancedVideoLyricsSettings["aspectRatio"]) {
  return aspectRatio === "both"
    ? (["16:9", "9:16"] as const)
    : ([aspectRatio] as const);
}

export async function generateTimingArtifacts({
  videoId,
  lyricsText,
  allowEstimated,
  syncOffsetSeconds,
  strictSync,
}: {
  videoId: string;
  lyricsText: string;
  allowEstimated?: boolean;
  syncOffsetSeconds?: number;
  strictSync?: boolean;
}): Promise<DynamicLyricsJobResult> {
  await ensureDynamicLyricsDirs(videoId);
  const sourcePath = await findSourceVideo(videoId);
  const [audioPath, audioWindows, duration] = await Promise.all([
    extractCleanAlignmentWav({ videoId, sourcePath }),
    analyzeAudio(sourcePath).catch(() => []),
    getSafeSourceDuration(sourcePath),
  ]);
  const words = applySyncOffset(await generateWordTiming({
    adapter: whisperXAdapter,
    audioPath,
    lyricsText,
    allowEstimatedFallback: strictSync ? false : allowEstimatedFallback(allowEstimated),
    estimatedDurationSeconds: duration || undefined,
  }), syncOffsetSeconds);
  const intelligence = createLyricIntelligence(words, { audioWindows });
  const timingPath = path.join(timingDir(videoId), "word_timing.json");
  const srtPath = path.join(subtitleDir(videoId), "lyrics.srt");
  const assPath = path.join(subtitleDir(videoId), "lyrics.ass");

  for (const filePath of [timingPath, srtPath, assPath]) {
    assertInside(exportsRoot, filePath);
    await mkdir(path.dirname(filePath), { recursive: true });
  }

  await Promise.all([
    writeFile(timingPath, wordsToTimedJson(intelligence.words)),
    writeFile(srtPath, exportSrt(intelligence.words)),
    writeFile(assPath, exportAss(intelligence.words)),
  ]);

  const result: DynamicLyricsJobResult = {
    videoId,
    mode: "timing",
    intelligence,
    outputs: [
      outputFile(videoId, "word_timing.json", timingPath),
      outputFile(videoId, "lyrics.srt", srtPath),
      outputFile(videoId, "lyrics.ass", assPath),
    ],
  };
  const reportPath = path.join(timingDir(videoId), "render_report.json");
  const resultWithReport: DynamicLyricsJobResult = {
    ...result,
    reportPath,
    outputs: [...result.outputs, outputFile(videoId, "render_report.json", reportPath)],
  };
  await writeRenderReport(reportPath, resultWithReport);
  return resultWithReport;
}

export async function runEnhancedLyrics(settings: EnhancedVideoLyricsSettings) {
  const timing = await generateTimingArtifacts({
    videoId: settings.videoId,
    lyricsText: settings.lyricsText,
    allowEstimated: settings.allowEstimatedFallback,
    syncOffsetSeconds: settings.syncOffsetSeconds,
    strictSync: settings.strictSync,
  });
  const sourcePath = await findSourceVideo(settings.videoId);
  const outputDir = enhancedDir(settings.videoId);
  await mkdir(outputDir, { recursive: true });
  const [sourceDimensions, sourceDuration] = await Promise.all([
    getVideoDimensions(sourcePath),
    getSafeSourceDuration(sourcePath),
  ]);
  const aspects = resolveEnhancedAspects(settings.aspectRatio);
  const outputs = [...timing.outputs];
  const resolvedPreset = resolveLyricPreset(settings.preset, timing.intelligence);
  const clipStartSeconds = Math.max(0, settings.clipStartSeconds ?? 0);
  const hasRequestedDuration =
    typeof settings.clipDurationSeconds === "number" &&
    Number.isFinite(settings.clipDurationSeconds) &&
    settings.clipDurationSeconds > 0;
  const clipDurationSeconds = hasRequestedDuration
    ? Math.max(1, settings.clipDurationSeconds!)
    : undefined;
  const renderDurationSeconds = clipDurationSeconds
    ?? sourceDuration
    ?? Math.max(...timing.intelligence!.words.map((word) => word.end + 0.8), 1);
  const renderIntelligence = clipDurationSeconds
    ? shiftedIntelligence(timing.intelligence!, clipStartSeconds, renderDurationSeconds)
    : timing.intelligence!;

  for (const aspect of aspects) {
    const fileName =
      aspect === "16:9"
        ? "enhanced_video_16x9.mp4"
        : aspect === "9:16"
          ? "enhanced_video_9x16.mp4"
          : "enhanced_video.mp4";
    const outputPath = path.join(outputDir, fileName);
    const dimensions =
      aspect === "16:9"
        ? { width: 1920, height: 1080, fit: "cover" as const }
        : aspect === "9:16"
          ? { width: 1080, height: 1920, fit: "cover" as const }
          : { ...sourceDimensions, fit: "contain" as const };
    const remotionPath = path.join(outputDir, `_remotion_${fileName}`);
    await renderDynamicLyricsVideo({
      outputPath: remotionPath,
      intelligence: renderIntelligence,
      preset: resolvedPreset,
      sourceVideoPath: sourcePath,
      trimStartSeconds: clipStartSeconds,
      durationSeconds: renderDurationSeconds,
      width: dimensions.width,
      height: dimensions.height,
      fit: dimensions.fit,
      fps: settings.fps,
    });
    await exportEnhancedVideo({
      sourcePath: remotionPath,
      outputPath,
      aspect,
      normalizeAudio: settings.enhancements.audioNormalization,
      metadataSourcePath: sourcePath,
      enhancements: settings.enhancements,
    });
    outputs.unshift(outputFile(settings.videoId, fileName, outputPath));
  }

  const result: DynamicLyricsJobResult = {
    videoId: settings.videoId,
    mode: "enhanced",
    outputs,
    intelligence: timing.intelligence,
    preset: resolvedPreset.id,
  };
  const reportPath = path.join(outputDir, "render_report.json");
  const resultWithReport: DynamicLyricsJobResult = {
    ...result,
    reportPath,
    outputs: [...result.outputs, outputFile(settings.videoId, "render_report.json", reportPath)],
  };
  await writeRenderReport(reportPath, resultWithReport);
  return resultWithReport;
}

export async function runEnhancedPreview(settings: EnhancedVideoLyricsSettings) {
  const timing = await generateTimingArtifacts({
    videoId: settings.videoId,
    lyricsText: settings.lyricsText,
    allowEstimated: settings.allowEstimatedFallback,
    syncOffsetSeconds: settings.syncOffsetSeconds,
    strictSync: settings.strictSync,
  });
  const sourcePath = await findSourceVideo(settings.videoId);
  const outputDir = enhancedDir(settings.videoId);
  await mkdir(outputDir, { recursive: true });
  const sourceDuration = await getSafeSourceDuration(sourcePath);

  const aspect = resolveEnhancedAspects(settings.aspectRatio)[0];
  const dimensions =
    aspect === "16:9"
      ? { width: 1280, height: 720, fit: "cover" as const }
      : aspect === "9:16"
        ? { width: 720, height: 1280, fit: "cover" as const }
        : { width: 960, height: 540, fit: "contain" as const };

  const previewDuration = Math.min(
    settings.clipDurationSeconds ?? 20,
    sourceDuration || 20,
  );
  const previewStart = Math.max(
    0,
    Math.min(
      settings.clipStartSeconds ?? 0,
      Math.max(0, sourceDuration - previewDuration),
    ),
  );
  const resolvedPreset = resolveLyricPreset(settings.preset, timing.intelligence);
  const previewIntelligence = shiftedIntelligence(
    timing.intelligence!,
    previewStart,
    previewDuration,
  );
  const previewPath = path.join(outputDir, "enhanced_preview.mp4");

  await renderDynamicLyricsVideo({
    outputPath: previewPath,
    intelligence: previewIntelligence,
    preset: resolvedPreset,
    sourceVideoPath: sourcePath,
    trimStartSeconds: previewStart,
    durationSeconds: previewDuration,
    width: dimensions.width,
    height: dimensions.height,
    fit: dimensions.fit,
    fps: 30,
  });

  return {
    videoId: settings.videoId,
    mode: "enhanced" as const,
    preset: resolvedPreset.id,
    intelligence: timing.intelligence,
    outputs: [outputFile(settings.videoId, "enhanced_preview.mp4", previewPath)],
    previewUrl: `${downloadUrl(settings.videoId, previewPath)}?download=0`,
  };
}

export async function runShortsLyrics(settings: ShortsLyricsSettings) {
  const timing = await generateTimingArtifacts({
    videoId: settings.videoId,
    lyricsText: settings.lyricsText,
    allowEstimated: settings.allowEstimatedFallback,
    syncOffsetSeconds: settings.syncOffsetSeconds,
    strictSync: settings.strictSync,
  });
  const sourcePath = await findSourceVideo(settings.videoId);
  const sourceDuration = await getSafeSourceDuration(sourcePath);
  const outputDir = lyricShortsDir(settings.videoId);
  await mkdir(outputDir, { recursive: true });
  const intelligence = timing.intelligence;
  const count = settings.count === "auto" ? 3 : settings.count;
  const ranked = (intelligence?.sections ?? [])
    .slice()
    .sort(
      (a, b) =>
        sectionClipScore(b, settings.clipType) - sectionClipScore(a, settings.clipType),
    )
    .slice(0, count);
  const outputs = [...timing.outputs];
  const resolvedPreset = resolveLyricPreset(settings.preset, timing.intelligence);

  for (let index = 0; index < ranked.length; index += 1) {
    const section = ranked[index];
    const start = Math.max(0, Math.min(section.start, Math.max(0, sourceDuration - 1)));
    const duration = Math.min(settings.durationSeconds, Math.max(4, sourceDuration - start));
    const type = outputTypeForSection(section, settings.clipType);
    const fileName = `short_${String(index + 1).padStart(2, "0")}_${type}_9x16.mp4`;
    const outputPath = path.join(outputDir, fileName);
    await renderDynamicLyricsVideo({
      outputPath,
      sourceVideoPath: sourcePath,
      trimStartSeconds: start,
      durationSeconds: duration,
      intelligence: shiftedIntelligence(intelligence!, start, duration),
      preset: resolvedPreset,
      width: 1080,
      height: 1920,
      fps: settings.fps,
    });
    outputs.unshift(outputFile(settings.videoId, fileName, outputPath));
  }

  const result: DynamicLyricsJobResult = {
    videoId: settings.videoId,
    mode: "shorts",
    outputs,
    intelligence,
    preset: resolvedPreset.id,
    requestedClipType: settings.clipType,
  };
  const reportPath = path.join(outputDir, "shorts_report.json");
  const resultWithReport: DynamicLyricsJobResult = {
    ...result,
    reportPath,
    outputs: [...result.outputs, outputFile(settings.videoId, "shorts_report.json", reportPath)],
  };
  await writeRenderReport(reportPath, resultWithReport);
  return resultWithReport;
}
