import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

import type { DynamicLyricsPresetConfig, WordTiming } from "../types";
import { strictIncreasingRange } from "./interpolateUtils";
import { textStroke } from "./lyricRenderConfig";

export function MovingHighlightText({
  words,
  preset,
  justify = "center",
}: {
  words: WordTiming[];
  preset: DynamicLyricsPresetConfig;
  justify?: "center" | "flex-start";
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const time = frame / fps;

  return (
    <span
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: "0.34em",
        justifyContent: justify,
        alignItems: "baseline",
      }}
    >
      {words.map((word, index) => {
        const active = time >= word.start && time <= word.end;
        const previous = words[index - 1];
        const duration = Math.max(0.04, word.end - word.start);
        const gap = previous ? Math.max(0, word.start - previous.end) : 0.12;
        const leadInSeconds = Math.max(0.025, Math.min(0.12, duration * 0.38, gap + 0.04));
        const leadIn = interpolate(
          frame,
          strictIncreasingRange([
            (word.start - leadInSeconds) * fps,
            word.start * fps,
            word.end * fps,
          ]),
          [0.72, 1.08, 1],
          {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.bezier(0.16, 1, 0.3, 1),
          },
        );

        return (
          <span
            key={word.id}
            style={{
              color: active ? preset.accentColor : preset.primaryColor,
              filter: active
                ? `drop-shadow(0 0 ${Math.round(preset.glow * 22)}px ${preset.accentColor})`
                : "none",
              opacity: word.lowConfidence ? 0.68 : 1,
              transform: `translateY(${active ? "-0.04em" : "0"}) scale(${leadIn})`,
              transformOrigin: "center",
              ...textStroke(preset.outlineColor, active ? 3 : 2),
            }}
          >
            {word.word}
          </span>
        );
      })}
    </span>
  );
}
