import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

import type { DynamicLyricsPresetConfig, LyricLine } from "../types";
import { strictIncreasingRange } from "./interpolateUtils";
import { MovingHighlightText } from "./MovingHighlightText";
import { readableFontSize } from "./lyricRenderConfig";

export function KaraokeLine({
  line,
  preset,
  chorus = false,
}: {
  line: LyricLine;
  preset: DynamicLyricsPresetConfig;
  chorus?: boolean;
}) {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const opacity = interpolate(
    frame,
    strictIncreasingRange([
      (line.start - 0.22) * fps,
      line.start * fps,
      line.end * fps,
      (line.end + 0.22) * fps,
    ]),
    [0, 1, 1, 0],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.bezier(0.16, 1, 0.3, 1),
    },
  );
  const y = interpolate(
    frame,
    strictIncreasingRange([(line.start - 0.18) * fps, line.start * fps]),
    [24, 0],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    },
  );

  return (
    <div
      style={{
        opacity,
        transform: `translateY(${y}px)`,
        fontFamily: preset.fontFamily,
        fontSize: readableFontSize(width, chorus ? "chorus" : "normal"),
        fontWeight: 900,
        lineHeight: 1.08,
        maxWidth: "90%",
        textAlign: "center",
        textShadow: `0 12px 34px ${preset.shadowColor}`,
      }}
    >
      <MovingHighlightText words={line.words} preset={preset} />
    </div>
  );
}
