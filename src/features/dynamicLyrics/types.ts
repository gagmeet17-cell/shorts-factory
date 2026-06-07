import type { ReactNode } from "react";

export const flowTypes = [
  "slow_emotional",
  "normal_singing",
  "chorus_hook",
  "fast_rap",
  "ultra_fast_rap",
  "beat_drop",
  "instrumental",
] as const;

export type FlowType = (typeof flowTypes)[number];

export const displayModes = [
  "karaoke_line",
  "two_line_karaoke",
  "fast_rap_packets",
  "horizontal_flow_scroll",
  "vertical_flow_scroll",
  "impact_word_burst",
  "minimal_emotional",
] as const;

export type DisplayMode = (typeof displayModes)[number];

export type LyricSectionType =
  | "intro"
  | "verse"
  | "chorus"
  | "bridge"
  | "drop"
  | "outro"
  | "rap"
  | "unknown";

export type AspectRatioOption = "original" | "16:9" | "9:16" | "both";

export type LyricStylePreset =
  | "auto"
  | "cinematicClean"
  | "animeImpact"
  | "fastRapFluid"
  | "chorusGlow"
  | "emotionalSoft"
  | "gear5Freedom"
  | "zoroDarkSamurai"
  | "sanjiJazzNoir"
  | "usoppEastCoastRap";

export type WordTiming = {
  id: string;
  word: string;
  start: number;
  end: number;
  confidence: number;
  originalIndex: number;
  lineIndex: number;
  sectionIndex: number;
  lyricLineIndex?: number;
  alignmentSource?: "whisperx" | "interpolated" | "estimated";
  alignmentIssue?: "missing_audio_match" | "weak_match" | "repeated_section" | "timing_gap";
  matchedWord?: string;
  timeAdjusted?: boolean;
  estimated?: boolean;
  lowConfidence?: boolean;
};

export type LyricLine = {
  id: string;
  words: WordTiming[];
  start: number;
  end: number;
  text: string;
  duration: number;
  wordsPerSecond: number;
  flowType: FlowType;
};

export type LyricSection = {
  id: string;
  type: LyricSectionType;
  start: number;
  end: number;
  lines: LyricLine[];
  energyScore: number;
  wordDensity: number;
  recommendedDisplayMode: DisplayMode;
};

export type AudioEnergyWindow = {
  timestamp: number;
  loudness: number;
  energyJump: number;
  bassImpact: number;
};

export type ImpactWord = {
  wordId: string;
  word: string;
  start: number;
  end: number;
  intensity: number;
  reason: "repeat" | "emphasis" | "section_peak" | "held" | "punctuation";
};

export type FastRapPacket = {
  id: string;
  words: WordTiming[];
  start: number;
  end: number;
  lane: number;
  x: number;
  y: number;
  width: number;
  fontSize: number;
};

export type FastRapLayout = {
  packets: FastRapPacket[];
  lanes: number;
  safeZone: SafeZone;
  minFontSize: number;
};

export type SafeZone = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type LyricAnimationPlan = {
  sections: LyricSection[];
  lines: LyricLine[];
  words: WordTiming[];
  impactWords: ImpactWord[];
  fastRapLayouts: Record<string, FastRapLayout>;
  warnings: string[];
};

export type LyricIntelligenceResult = LyricAnimationPlan & {
  generatedAt: string;
  estimatedTiming: boolean;
  alignmentCoverage: {
    pastedWordCount: number;
    timedWordCount: number;
    whisperxWordCount: number;
    interpolatedWordCount: number;
    estimatedWordCount: number;
    missingLyricWordCount: number;
    adjustedWordCount: number;
  };
  confidenceSummary: {
    average: number;
    lowConfidenceWords: number;
    totalWords: number;
  };
};

export type AlignerAdapter = {
  name: string;
  generateWordTiming(
    audioPath: string,
    lyricsText: string,
  ): Promise<WordTiming[]>;
};

export type DynamicLyricsPresetConfig = {
  id: LyricStylePreset;
  label: string;
  description: string;
  fontFamily: string;
  primaryColor: string;
  accentColor: string;
  outlineColor: string;
  shadowColor: string;
  glow: number;
  motion: "minimal" | "smooth" | "punchy" | "fluid";
  safeZone: SafeZone;
  displayMode?: DisplayMode;
};

export type EnhancedVideoLyricsSettings = {
  videoId: string;
  lyricsText: string;
  aspectRatio: AspectRatioOption;
  preset: LyricStylePreset;
  allowEstimatedFallback?: boolean;
  syncOffsetSeconds?: number;
  strictSync?: boolean;
  clipStartSeconds?: number;
  clipDurationSeconds?: number;
  enhancements: {
    mildSharpen: boolean;
    contrastBoost: boolean;
    cinematicColorGrade: boolean;
    audioNormalization: boolean;
    backgroundBlur: boolean;
  };
  fps: 30 | 60;
};

export type ShortsLyricsSettings = {
  videoId: string;
  lyricsText: string;
  allowEstimatedFallback?: boolean;
  syncOffsetSeconds?: number;
  strictSync?: boolean;
  count: 1 | 3 | 5 | "auto";
  durationSeconds: 15 | 30 | 45 | 60;
  clipType:
    | "auto_best_moments"
    | "hook"
    | "chorus"
    | "beat_drop"
    | "fast_rap_verse"
    | "emotional_line";
  preset: LyricStylePreset;
  fps: 30 | 60;
};

export type DynamicLyricsOutputFile = {
  label: string;
  path: string;
  downloadUrl: string;
};

export type DynamicLyricsJobResult = {
  videoId: string;
  mode: "enhanced" | "shorts" | "timing";
  outputs: DynamicLyricsOutputFile[];
  reportPath?: string;
  intelligence?: LyricIntelligenceResult;
  preset?: LyricStylePreset;
  requestedClipType?: ShortsLyricsSettings["clipType"];
  previewUrl?: string;
};

export type LyricPreviewProps = {
  intelligence: LyricIntelligenceResult | null;
  emptyState?: ReactNode;
};
