export const shortTypes = [
  "hook",
  "beatDrop",
  "lyric",
  "character",
  "commentBait",
] as const;

export type ShortType = (typeof shortTypes)[number];

export type VideoStyle =
  | "Music Video"
  | "Anime Song"
  | "Podcast"
  | "Gaming"
  | "Talking Head";

export type ViralStrength = "Clean" | "Strong" | "Extreme";

export type AudioWindow = {
  timestamp: number;
  loudness: number;
  energyJump: number;
  bassImpact: number;
};

export type SceneChange = {
  timestamp: number;
  score: number;
};

export type Highlight = {
  timestamp: number;
  type: ShortType;
  score: number;
  reason: string;
  features?: {
    loudness: number;
    energyJump: number;
    bassImpact: number;
    sceneChange: number;
    motion: number;
  };
};

export type AudioDiagnostics = {
  hasAudioStream: boolean;
  isAudible: boolean;
  meanVolumeDb?: number;
  maxVolumeDb?: number;
  warning?: string;
};

export type AnalysisSettings = {
  count: 1 | 3 | 5 | 10;
  shortTypes: ShortType[];
  style: VideoStyle;
  viralStrength: ViralStrength;
  shortDurationSeconds: number;
  audioPreviewSeconds: number;
};

export type AnalysisResult = {
  videoId: string;
  duration: number;
  settings: AnalysisSettings;
  highlights: Highlight[];
  audioDiagnostics?: AudioDiagnostics;
};

export type GeneratedShort = {
  id: string;
  type: ShortType;
  highlightTimestamp: number;
  score: number;
  path: string;
  downloadUrl: string;
  fileSizeBytes?: number;
  estimatedDownloadSeconds?: number;
};

export type CaptionCue = {
  id: number;
  start: number;
  end: number;
  text: string;
};

export type CaptionsFile = {
  videoId: string;
  generatedAt: string;
  engine: "local-whisper";
  sourceAudioPath: string;
  text: string;
  cues: CaptionCue[];
  srtPath: string;
  vttPath: string;
};

export type ProjectEdits = {
  videoId: string;
  updatedAt: string;
  burnCaptions: boolean;
  customTextOverlays: TextOverlay[];
};

export type TextOverlay = {
  id: string;
  text: string;
  startSeconds: number;
  durationSeconds: number;
  position: "top" | "middle" | "bottom";
};

export type UploadAsset = {
  kind: "source" | "cover" | "asset" | "soundtrack";
  originalName: string;
  storedAs: string;
  mimeType: string;
  size: number;
};

export type UploadMetadata = {
  videoId: string;
  uploadedAt: string;
  source: UploadAsset;
  cover?: UploadAsset;
  soundtrack?: UploadAsset;
  assets: UploadAsset[];
};
