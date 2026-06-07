import { AbsoluteFill, Composition, OffthreadVideo, useVideoConfig } from "remotion";

import type {
  DynamicLyricsPresetConfig,
  LyricIntelligenceResult,
} from "../types";
import { DynamicLyricLayer } from "./DynamicLyricLayer";
import { defaultPreset } from "./lyricRenderConfig";

export type RemotionLyricCompositionProps = {
  intelligence: LyricIntelligenceResult;
  preset?: DynamicLyricsPresetConfig;
  background?: "transparent" | "preview";
  sourceVideoPath?: string;
  trimStartSeconds?: number;
  durationSeconds?: number;
  fit?: "cover" | "contain";
};

export function RemotionLyricComposition({
  intelligence,
  preset = defaultPreset,
  background = "transparent",
  sourceVideoPath,
  trimStartSeconds = 0,
  durationSeconds,
  fit = "cover",
}: RemotionLyricCompositionProps) {
  const { fps } = useVideoConfig();
  const trimBefore = Math.max(0, Math.round(trimStartSeconds * fps));
  const trimAfter = durationSeconds
    ? trimBefore + Math.max(1, Math.round(durationSeconds * fps))
    : undefined;

  return (
    <AbsoluteFill
      style={{
        background:
          background === "preview"
            ? "linear-gradient(180deg, #111827 0%, #030712 100%)"
            : "transparent",
      }}
    >
      {sourceVideoPath ? (
        <OffthreadVideo
          src={sourceVideoPath}
          trimBefore={trimBefore}
          trimAfter={trimAfter}
          style={{
            height: "100%",
            objectFit: fit,
            width: "100%",
          }}
        />
      ) : null}
      <DynamicLyricLayer intelligence={intelligence} preset={preset} />
    </AbsoluteFill>
  );
}

const defaultIntelligence: LyricIntelligenceResult = {
  generatedAt: "1970-01-01T00:00:00.000Z",
  estimatedTiming: true,
  alignmentCoverage: {
    pastedWordCount: 0,
    timedWordCount: 0,
    whisperxWordCount: 0,
    interpolatedWordCount: 0,
    estimatedWordCount: 0,
    missingLyricWordCount: 0,
    adjustedWordCount: 0,
  },
  confidenceSummary: { average: 0, lowConfidenceWords: 0, totalWords: 0 },
  sections: [],
  lines: [],
  words: [],
  impactWords: [],
  fastRapLayouts: {},
  warnings: [],
};

export function DynamicLyricsRemotionRoot() {
  return (
    <Composition
      id="DynamicLyrics"
      component={RemotionLyricComposition}
      durationInFrames={300}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{
        intelligence: defaultIntelligence,
        preset: defaultPreset,
        background: "transparent",
        fit: "cover",
      }}
    />
  );
}
