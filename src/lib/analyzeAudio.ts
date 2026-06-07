import { spawn } from "node:child_process";

import { ffmpegPath, assertMediaBinaries } from "./ffmpeg";
import type { AudioWindow } from "./types";

const sampleRate = 44100;
const windowSeconds = 0.5;
const samplesPerWindow = sampleRate * windowSeconds;

function normalize(values: number[]) {
  const max = Math.max(...values, 0.000001);
  return values.map((value) => Math.min(1, value / max));
}

export function analyzeAudio(inputPath: string) {
  assertMediaBinaries();

  return new Promise<AudioWindow[]>((resolve, reject) => {
    const child = spawn(
      ffmpegPath,
      [
        "-i",
        inputPath,
        "-vn",
        "-ac",
        "1",
        "-ar",
        String(sampleRate),
        "-f",
        "f32le",
        "pipe:1",
      ],
      { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
    );

    const windows: Array<{ sum: number; bassSum: number; count: number }> = [];
    let pending = Buffer.alloc(0);
    let sampleIndex = 0;
    let lowPass = 0;
    const cutoff = 150;
    const rc = 1 / (2 * Math.PI * cutoff);
    const dt = 1 / sampleRate;
    const alpha = dt / (rc + dt);
    const stderr: Buffer[] = [];

    child.stderr.on("data", (chunk) => stderr.push(Buffer.from(chunk)));
    child.stdout.on("data", (chunk) => {
      const buffer = Buffer.concat([pending, Buffer.from(chunk)]);
      const usableLength = buffer.length - (buffer.length % 4);
      pending = buffer.subarray(usableLength);

      for (let offset = 0; offset < usableLength; offset += 4) {
        const sample = buffer.readFloatLE(offset);
        lowPass += alpha * (sample - lowPass);
        const windowIndex = Math.floor(sampleIndex / samplesPerWindow);
        windows[windowIndex] ??= { sum: 0, bassSum: 0, count: 0 };
        windows[windowIndex].sum += sample * sample;
        windows[windowIndex].bassSum += lowPass * lowPass;
        windows[windowIndex].count += 1;
        sampleIndex += 1;
      }
    });

    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) {
        reject(
          new Error(
            Buffer.concat(stderr).toString("utf8").trim() ||
              "Audio analysis failed.",
          ),
        );
        return;
      }

      const loudRaw = windows.map((item) =>
        item.count ? Math.sqrt(item.sum / item.count) : 0,
      );
      const bassRaw = windows.map((item) =>
        item.count ? Math.sqrt(item.bassSum / item.count) : 0,
      );
      const loudness = normalize(loudRaw);
      const bassImpact = normalize(bassRaw);
      const jumps = loudRaw.map((value, index) =>
        index === 0 ? 0 : Math.max(0, value - loudRaw[index - 1]),
      );
      const energyJump = normalize(jumps);

      resolve(
        windows.map((_, index) => ({
          timestamp: Number((index * windowSeconds).toFixed(2)),
          loudness: Number(loudness[index].toFixed(4)),
          energyJump: Number(energyJump[index].toFixed(4)),
          bassImpact: Number(bassImpact[index].toFixed(4)),
        })),
      );
    });
  });
}
