import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

import type { DynamicLyricsPresetConfig, ImpactWord as ImpactWordType } from "../types";
import { strictIncreasingRange } from "./interpolateUtils";
import { readableFontSize, textStroke } from "./lyricRenderConfig";

export function ImpactWord({
  impact,
  preset,
}: {
  impact: ImpactWordType;
  preset: DynamicLyricsPresetConfig;
}) {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const opacity = interpolate(
    frame,
    strictIncreasingRange([
      (impact.start - 0.08) * fps,
      impact.start * fps,
      impact.end * fps,
      (impact.end + 0.12) * fps,
    ]),
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  const scale = interpolate(
    frame,
    strictIncreasingRange([
      (impact.start - 0.04) * fps,
      (impact.start + 0.08) * fps,
      impact.end * fps,
    ]),
    [0.8, 1.12 + impact.intensity * 0.12, 1],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.bezier(0.16, 1, 0.3, 1),
    },
  );
  const shake = Math.sin(frame * 1.7) * impact.intensity * 3;

  return (
    <div
      style={{
        position: "absolute",
        left: "50%",
        top: "22%",
        opacity,
        transform: `translateX(-50%) translateX(${shake}px) scale(${scale})`,
        color: preset.accentColor,
        fontFamily: preset.fontFamily,
        fontSize: readableFontSize(width, "chorus"),
        fontWeight: 950,
        filter: `drop-shadow(0 0 ${Math.round(28 * preset.glow)}px ${preset.accentColor})`,
        textShadow: `0 18px 38px ${preset.shadowColor}`,
        textTransform: "uppercase",
        ...textStroke(preset.outlineColor, 4),
      }}
    >
      {impact.word}
    </div>
  );
}
