import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

import type { DynamicLyricsPresetConfig, FastRapLayout } from "../types";
import { strictIncreasingRange } from "./interpolateUtils";
import { MovingHighlightText } from "./MovingHighlightText";

export function FastRapFlowLine({
  layout,
  preset,
}: {
  layout: FastRapLayout;
  preset: DynamicLyricsPresetConfig;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const time = frame / fps;

  return (
    <>
      {layout.packets.map((packet) => {
        const nearby = time >= packet.start - 0.7 && time <= packet.end + 0.7;
        const active = time >= packet.start && time <= packet.end;
        const opacity = interpolate(
          frame,
          strictIncreasingRange([
            (packet.start - 0.55) * fps,
            packet.start * fps,
            packet.end * fps,
            (packet.end + 0.55) * fps,
          ]),
          [0, active ? 1 : 0.62, 1, nearby ? 0.42 : 0],
          {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.bezier(0.16, 1, 0.3, 1),
          },
        );
        const slide = interpolate(
          frame,
          strictIncreasingRange([(packet.start - 0.2) * fps, (packet.end + 0.2) * fps]),
          [42, -42],
          { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
        );

        return (
          <div
            key={packet.id}
            style={{
              position: "absolute",
              left: packet.x,
              top: packet.y,
              width: packet.width,
              opacity,
              transform: `translateX(${slide}px)`,
              fontFamily: preset.fontFamily,
              fontSize: packet.fontSize,
              fontWeight: 900,
              lineHeight: 1.05,
              textAlign: "center",
              textShadow: `0 10px 26px ${preset.shadowColor}`,
              whiteSpace: "normal",
            }}
          >
            <MovingHighlightText words={packet.words} preset={preset} />
          </div>
        );
      })}
    </>
  );
}
