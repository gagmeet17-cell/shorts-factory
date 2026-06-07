import type {
  AnalysisSettings,
  AudioWindow,
  Highlight,
  SceneChange,
  ShortType,
} from "./types";

function nearestSceneScore(timestamp: number, scenes: SceneChange[]) {
  const scene = scenes.reduce<SceneChange | null>((best, item) => {
    const distance = Math.abs(item.timestamp - timestamp);
    const bestDistance = best ? Math.abs(best.timestamp - timestamp) : Infinity;
    return distance < bestDistance ? item : best;
  }, null);

  if (!scene || Math.abs(scene.timestamp - timestamp) > 1.5) {
    return 0;
  }

  return Math.min(1, scene.score || 0.5);
}

function pickType(
  features: Highlight["features"],
  allowed: ShortType[],
): ShortType {
  if (!features) {
    return allowed[0] ?? "hook";
  }

  const ranked: ShortType[] = [];
  if (features.energyJump + features.bassImpact > 1.2) ranked.push("beatDrop");
  if (features.sceneChange > 0.45) ranked.push("character");
  if (features.loudness > 0.65) ranked.push("hook");
  if (features.loudness > 0.55) ranked.push("lyric");
  ranked.push("commentBait", "hook");

  return ranked.find((type) => allowed.includes(type)) ?? allowed[0] ?? "hook";
}

function reasonFor(features: NonNullable<Highlight["features"]>, type: ShortType) {
  const reasons: string[] = [];
  if (features.energyJump > 0.55) reasons.push("large energy jump");
  if (features.bassImpact > 0.55) reasons.push("bass spike");
  if (features.sceneChange > 0.45) reasons.push("scene change");
  if (features.loudness > 0.65) reasons.push("high loudness");
  if (features.motion > 0.35) reasons.push("visual motion");

  if (reasons.length === 0) {
    reasons.push(type === "lyric" ? "strong vocal section" : "steady high energy");
  }

  return reasons.join(" + ");
}

export function scoreHighlights(
  audioWindows: AudioWindow[],
  scenes: SceneChange[],
  settings: AnalysisSettings,
  durationSeconds?: number,
) {
  const allowed: ShortType[] = settings.shortTypes.length
    ? settings.shortTypes
    : ["hook"];
  const strengthBoost =
    settings.viralStrength === "Extreme"
      ? 1.15
      : settings.viralStrength === "Strong"
        ? 1.06
        : 1;

  const scored = audioWindows.map<Highlight>((window) => {
    const sceneChange = nearestSceneScore(window.timestamp, scenes);
    const motion = sceneChange * 0.35;
    const features = {
      loudness: window.loudness,
      energyJump: window.energyJump,
      bassImpact: window.bassImpact,
      sceneChange,
      motion,
    };
    const weighted =
      window.loudness * 0.28 +
      window.energyJump * 0.3 +
      window.bassImpact * 0.24 +
      sceneChange * 0.14 +
      motion * 0.04;
    const type = pickType(features, allowed);

    return {
      timestamp: window.timestamp,
      type,
      score: Number(Math.min(0.99, weighted * strengthBoost).toFixed(4)),
      reason: reasonFor(features, type),
      features,
    };
  });

  const sorted = scored
    .filter((item) => item.timestamp >= 2)
    .sort((a, b) => b.score - a.score);

  const targetCount = Math.max(settings.count * 3, 12);
  const strongestScore = sorted[0]?.score ?? 0;

  if (strongestScore <= 0.001 && durationSeconds && durationSeconds > 3) {
    const end = Math.max(2, durationSeconds - Math.max(1, settings.shortDurationSeconds));
    const span = Math.max(0, end - 2);
    const count = Math.max(1, Math.min(targetCount, Math.floor(span / 8) + 1));

    return Array.from({ length: count }, (_, index) => {
      const timestamp = count === 1 ? 2 : 2 + (span * index) / (count - 1);
      const type = allowed[index % allowed.length] ?? "hook";

      return {
        timestamp: Number(timestamp.toFixed(2)),
        type,
        score: Number(Math.max(0.08, 0.18 - index * 0.005).toFixed(4)),
        reason:
          "evenly spaced fallback: scanner found minimal audio or scene changes",
        features: {
          loudness: 0,
          energyJump: 0,
          bassImpact: 0,
          sceneChange: 0,
          motion: 0,
        },
      };
    });
  }

  const selected: Highlight[] = [];

  for (const highlight of sorted) {
    if (selected.every((item) => Math.abs(item.timestamp - highlight.timestamp) > 8)) {
      selected.push(highlight);
    }

    if (selected.length >= targetCount) {
      break;
    }
  }

  return selected;
}
