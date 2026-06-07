import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

import {
  normalizeWhisperJson,
  saveCaptions,
  transcriptionAudioPath,
} from "@/lib/captions";
import { ffmpegPath, runCommand } from "@/lib/ffmpeg";
import {
  assertInside,
  ensureBaseDirs,
  exportsRoot,
  findSourceVideo,
  transcriptionDir,
} from "@/lib/paths";

export const runtime = "nodejs";

function whisperCommand() {
  if (process.env.WHISPER_COMMAND) {
    return process.env.WHISPER_COMMAND;
  }

  const localCommand = path.join(
    process.cwd(),
    ".venv",
    process.platform === "win32" ? "Scripts" : "bin",
    process.platform === "win32" ? "whisper.exe" : "whisper",
  );

  return existsSync(localCommand) ? localCommand : "whisper";
}

function whisperModelDir() {
  return process.env.WHISPER_MODEL_DIR || path.join(process.cwd(), "models", "whisper");
}

function whisperArgs(audioPath: string, outputDir: string) {
  const model = process.env.WHISPER_MODEL || "base";

  return [
    audioPath,
    "--model",
    model,
    "--model_dir",
    whisperModelDir(),
    "--output_dir",
    outputDir,
    "--output_format",
    "json",
    "--verbose",
    "False",
  ];
}

function whisperEnv() {
  const ffmpegDir = path.dirname(ffmpegPath);
  const pathKey = Object.keys(process.env).find(
    (key) => key.toLowerCase() === "path",
  );
  const currentPath = pathKey ? process.env[pathKey] : process.env.PATH;

  return {
    PYTHONIOENCODING: "utf-8",
    PATH: currentPath ? `${ffmpegDir}${path.delimiter}${currentPath}` : ffmpegDir,
  };
}

async function findWhisperJson(outputDir: string) {
  const files = await readdir(outputDir);
  const preferred = path.join(outputDir, "audio.json");
  const candidates = [
    preferred,
    ...files
      .filter((file) => file.toLowerCase().endsWith(".json"))
      .map((file) => path.join(outputDir, file)),
  ];

  for (const candidate of candidates) {
    try {
      assertInside(outputDir, candidate);
      await stat(candidate);
      return candidate;
    } catch {
      // Try the next candidate.
    }
  }

  throw new Error("Whisper did not create a JSON transcript.");
}

function friendlyWhisperError(error: unknown) {
  const message = error instanceof Error ? error.message : "Whisper transcription failed.";

  if (
    message.includes("ENOENT") ||
    message.toLowerCase().includes("not recognized") ||
    message.toLowerCase().includes("command not found")
  ) {
    return "Local Whisper was not found. Install the Whisper CLI, or set WHISPER_COMMAND to the full path, then try again.";
  }

  return message;
}

export async function POST(request: Request) {
  try {
    await ensureBaseDirs();
    const body = (await request.json()) as { videoId?: string };

    if (!body.videoId) {
      return NextResponse.json({ error: "Missing video id." }, { status: 400 });
    }

    const sourcePath = await findSourceVideo(body.videoId);
    const outputDir = transcriptionDir(body.videoId);
    const audioPath = transcriptionAudioPath(body.videoId);
    assertInside(exportsRoot, outputDir);
    assertInside(exportsRoot, audioPath);
    await mkdir(outputDir, { recursive: true });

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
        "16000",
        "-c:a",
        "pcm_s16le",
        audioPath,
      ],
      { timeoutMs: 120000 },
    );

    try {
      await runCommand(whisperCommand(), whisperArgs(audioPath, outputDir), {
        timeoutMs: 900000,
        env: whisperEnv(),
      });
    } catch (error) {
      throw new Error(friendlyWhisperError(error));
    }

    const whisperJsonPath = await findWhisperJson(outputDir);
    const whisperJson = JSON.parse(
      await readFile(whisperJsonPath, "utf8"),
    ) as Parameters<typeof normalizeWhisperJson>[1];
    const captions = normalizeWhisperJson(body.videoId, whisperJson);
    await saveCaptions(captions);

    return NextResponse.json({
      captions: {
        generatedAt: captions.generatedAt,
        cueCount: captions.cues.length,
        text: captions.text,
        srtPath: captions.srtPath,
        vttPath: captions.vttPath,
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Transcription could not be completed.",
      },
      { status: 500 },
    );
  }
}
