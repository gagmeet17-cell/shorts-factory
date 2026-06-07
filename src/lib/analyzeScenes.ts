import { ffmpegPath, runCommand, assertMediaBinaries } from "./ffmpeg";
import type { SceneChange } from "./types";

export async function analyzeScenes(inputPath: string): Promise<SceneChange[]> {
  assertMediaBinaries();

  try {
    const result = await runCommand(
      ffmpegPath,
      [
        "-i",
        inputPath,
        "-vf",
        "select='gt(scene,0.25)',metadata=print",
        "-an",
        "-f",
        "null",
        "-",
      ],
      { timeoutMs: 120000 },
    );

    const combined = `${result.stdout}\n${result.stderr}`;
    const ptsMatches = [...combined.matchAll(/pts_time:([0-9.]+)/g)];
    const scoreMatches = [
      ...combined.matchAll(/lavfi\.scene_score=([0-9.]+)/g),
    ];

    return ptsMatches.slice(0, 500).map((match, index) => ({
      timestamp: Number.parseFloat(match[1]),
      score: Number.parseFloat(scoreMatches[index]?.[1] ?? "0.6"),
    }));
  } catch {
    return [];
  }
}
