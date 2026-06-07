import { spawn } from "node:child_process";

const sep = process.platform === "win32" ? "\\" : "/";

function localFfmpegPath() {
  const binary = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  return `${process.cwd()}${sep}node_modules${sep}ffmpeg-static${sep}${binary}`;
}

function localFfprobePath() {
  const platform =
    process.platform === "win32"
      ? "win32"
      : process.platform === "darwin"
        ? "darwin"
        : "linux";
  const arch = process.arch === "arm64" ? "arm64" : "x64";
  const binary = process.platform === "win32" ? "ffprobe.exe" : "ffprobe";
  return `${process.cwd()}${sep}node_modules${sep}ffprobe-static${sep}bin${sep}${platform}${sep}${arch}${sep}${binary}`;
}

export const ffmpegPath = process.env.FFMPEG_PATH || localFfmpegPath();
export const ffprobePath = process.env.FFPROBE_PATH || localFfprobePath();

export type CommandResult = {
  stdout: string;
  stderr: string;
};

export type AudioDiagnostics = {
  hasAudioStream: boolean;
  isAudible: boolean;
  meanVolumeDb?: number;
  maxVolumeDb?: number;
  warning?: string;
};

export function assertMediaBinaries() {
  if (!ffmpegPath) {
    throw new Error("FFmpeg binary was not found. Run npm install again.");
  }

  if (!ffprobePath) {
    throw new Error("FFprobe binary was not found. Run npm install again.");
  }
}

export function runCommand(
  command: string,
  args: string[],
  options: { timeoutMs?: number; env?: Record<string, string | undefined> } = {},
) {
  return new Promise<CommandResult>((resolve, reject) => {
    const child = spawn(command, args, {
      env: options.env ? { ...process.env, ...options.env } : process.env,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });

    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    const timeout = options.timeoutMs
      ? setTimeout(() => {
          child.kill("SIGKILL");
          reject(new Error(`Command timed out: ${command}`));
        }, options.timeoutMs)
      : null;

    child.stdout.on("data", (chunk) => stdout.push(Buffer.from(chunk)));
    child.stderr.on("data", (chunk) => stderr.push(Buffer.from(chunk)));
    child.on("error", reject);
    child.on("close", (code) => {
      if (timeout) {
        clearTimeout(timeout);
      }

      const result = {
        stdout: Buffer.concat(stdout).toString("utf8"),
        stderr: Buffer.concat(stderr).toString("utf8"),
      };

      if (code === 0) {
        resolve(result);
      } else {
        reject(
          new Error(
            result.stderr.trim() || `Command failed with exit code ${code}.`,
          ),
        );
      }
    });
  });
}

export async function getVideoDuration(inputPath: string) {
  assertMediaBinaries();
  const result = await runCommand(
    ffprobePath,
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      inputPath,
    ],
    { timeoutMs: 30000 },
  );

  const duration = Number.parseFloat(result.stdout.trim());
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error("Could not read video duration.");
  }

  return duration;
}

function parseVolumeDb(output: string, label: "mean_volume" | "max_volume") {
  const match = output.match(new RegExp(`${label}:\\s*(-?\\d+(?:\\.\\d+)?)\\s*dB`));
  if (!match) return undefined;
  const value = Number.parseFloat(match[1]);
  return Number.isFinite(value) ? value : undefined;
}

export async function analyzeAudioDiagnostics(
  inputPath: string,
): Promise<AudioDiagnostics> {
  assertMediaBinaries();

  const streamResult = await runCommand(
    ffprobePath,
    [
      "-v",
      "error",
      "-select_streams",
      "a:0",
      "-show_entries",
      "stream=codec_name",
      "-of",
      "json",
      inputPath,
    ],
    { timeoutMs: 30000 },
  ).catch(() => null);
  const streams = streamResult
    ? (JSON.parse(streamResult.stdout || "{}") as { streams?: unknown[] }).streams
    : [];

  if (!streams?.length) {
    return {
      hasAudioStream: false,
      isAudible: false,
      warning: "No audio stream was found in the uploaded video.",
    };
  }

  const volumeResult = await runCommand(
    ffmpegPath,
    [
      "-hide_banner",
      "-i",
      inputPath,
      "-af",
      "volumedetect",
      "-vn",
      "-sn",
      "-dn",
      "-f",
      "null",
      "-",
    ],
    { timeoutMs: 120000 },
  ).catch(() => null);
  const output = `${volumeResult?.stdout ?? ""}\n${volumeResult?.stderr ?? ""}`;
  const meanVolumeDb = parseVolumeDb(output, "mean_volume");
  const maxVolumeDb = parseVolumeDb(output, "max_volume");
  const isAudible = typeof maxVolumeDb === "number" && maxVolumeDb > -55;

  return {
    hasAudioStream: true,
    isAudible,
    meanVolumeDb,
    maxVolumeDb,
    warning: isAudible
      ? undefined
      : `Audio stream is present but too quiet to hear clearly${
          typeof maxVolumeDb === "number" ? ` (max ${maxVolumeDb.toFixed(1)} dB)` : ""
        }.`,
  };
}

export function ffmpegEscapeText(text: string) {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/:/g, "\\:")
    .replace(/'/g, "\\'")
    .replace(/\[/g, "\\[")
    .replace(/\]/g, "\\]")
    .replace(/,/g, "\\,");
}

export function ffmpegEscapePath(filePath: string) {
  return filePath.replace(/\\/g, "/").replace(/:/g, "\\:");
}
