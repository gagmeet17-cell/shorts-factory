import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";

import { ffmpegPath, runCommand } from "@/lib/ffmpeg";
import type { AlignerAdapter } from "../types";
import { alignWordsToLyrics } from "../engine/confidenceScorer";

type WhisperXWord = {
  word?: string;
  start?: number;
  end?: number;
  score?: number;
  confidence?: number;
};

type WhisperXJson = {
  word_segments?: WhisperXWord[];
  segments?: Array<{ words?: WhisperXWord[] }>;
};

function whisperXCommand() {
  if (process.env.WHISPERX_COMMAND) return process.env.WHISPERX_COMMAND;
  const localCommand = path.join(
    process.cwd(),
    ".venv",
    process.platform === "win32" ? "Scripts" : "bin",
    process.platform === "win32" ? "whisperx.exe" : "whisperx",
  );
  return existsSync(localCommand) ? localCommand : "whisperx";
}

function whisperXEnv() {
  const ffmpegDir = path.dirname(ffmpegPath);
  const pathKey = Object.keys(process.env).find((key) => key.toLowerCase() === "path");
  const currentPath = pathKey ? process.env[pathKey] : process.env.PATH;

  return {
    PYTHONIOENCODING: "utf-8",
    PATH: currentPath ? `${ffmpegDir}${path.delimiter}${currentPath}` : ffmpegDir,
  };
}

async function findJson(outputDir: string) {
  const files = await readdir(outputDir);
  const candidates = files
    .filter((file) => file.toLowerCase().endsWith(".json"))
    .map((file) => path.join(outputDir, file));

  for (const candidate of candidates) {
    await stat(candidate);
    return candidate;
  }

  throw new Error("WhisperX finished, but no JSON timing file was created.");
}

function friendlyWhisperXError(error: unknown) {
  const message = error instanceof Error ? error.message : "WhisperX alignment failed.";
  const lower = message.toLowerCase();
  if (
    lower.includes("enoent") ||
    lower.includes("not recognized") ||
    lower.includes("command not found")
  ) {
    return "WhisperX was not found. Install it in the local Python environment or set WHISPERX_COMMAND to the full executable path. To continue without WhisperX, enable the 'Allow development estimated timing' option in Dynamic Lyrics.";
  }
  return message;
}

function parseWordSegments(json: WhisperXJson) {
  const words =
    json.word_segments ??
    json.segments?.flatMap((segment) => segment.words ?? []) ??
    [];

  return words
    .map((word) => ({
      word: String(word.word ?? "").trim(),
      start: Number(word.start),
      end: Number(word.end),
      confidence: Number(word.score ?? word.confidence ?? 0.9),
    }))
    .filter(
      (word) =>
        word.word &&
        Number.isFinite(word.start) &&
        Number.isFinite(word.end) &&
        word.end > word.start,
    );
}

export const whisperXAdapter: AlignerAdapter = {
  name: "whisperx",
  async generateWordTiming(audioPath, lyricsText) {
    const outputDir = path.join(path.dirname(audioPath), "whisperx");
    await mkdir(outputDir, { recursive: true });

    try {
      await runCommand(
        whisperXCommand(),
        [
          audioPath,
          "--output_dir",
          outputDir,
          "--output_format",
          "json",
          "--align_model",
          process.env.WHISPERX_ALIGN_MODEL || "WAV2VEC2_ASR_LARGE_LV60K_960H",
          "--compute_type",
          process.env.WHISPERX_COMPUTE_TYPE || "int8",
        ],
        { timeoutMs: 1200000, env: whisperXEnv() },
      );
    } catch (error) {
      throw new Error(friendlyWhisperXError(error));
    }

    const jsonPath = await findJson(outputDir);
    const json = JSON.parse(await readFile(jsonPath, "utf8")) as WhisperXJson;
    const recognizedWords = parseWordSegments(json);
    if (!recognizedWords.length) {
      throw new Error("WhisperX did not return usable word-level timestamps.");
    }

    return alignWordsToLyrics({ lyricsText, recognizedWords });
  },
};
