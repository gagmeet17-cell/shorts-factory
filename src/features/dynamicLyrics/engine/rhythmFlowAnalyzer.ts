import type {
  AudioEnergyWindow,
  DisplayMode,
  FlowType,
  LyricLine,
  LyricSection,
  LyricSectionType,
} from "../types";

function displayModeFor(flowType: FlowType, sectionType: LyricSectionType): DisplayMode {
  if (sectionType === "drop") return "impact_word_burst";
  if (sectionType === "chorus") return "impact_word_burst";
  if (flowType === "ultra_fast_rap") return "horizontal_flow_scroll";
  if (flowType === "fast_rap") return "fast_rap_packets";
  if (flowType === "slow_emotional") return "minimal_emotional";
  return "two_line_karaoke";
}

function sectionTypeFor(lines: LyricLine[], textCounts: Map<string, number>): LyricSectionType {
  const text = lines.map((line) => line.text.toLowerCase()).join(" / ");
  const avgWps =
    lines.reduce((sum, line) => sum + line.wordsPerSecond, 0) / Math.max(lines.length, 1);
  const repeated = lines.some((line) => (textCounts.get(line.text.toLowerCase()) ?? 0) > 1);

  if (avgWps >= 4.2) return "rap";
  if (repeated) return "chorus";
  if (/\b(drop|bass|flash|boom)\b/i.test(text)) return "drop";
  if (lines[0]?.start < 2) return "intro";
  return "verse";
}

function energyFor(lines: LyricLine[], audioWindows: AudioEnergyWindow[]) {
  if (!audioWindows.length) {
    return Math.min(1, Math.max(...lines.map((line) => line.wordsPerSecond), 0) / 7);
  }

  const start = lines[0]?.start ?? 0;
  const end = lines[lines.length - 1]?.end ?? start;
  const windows = audioWindows.filter(
    (window) => window.timestamp >= start && window.timestamp <= end,
  );
  if (!windows.length) return 0.25;

  const average =
    windows.reduce(
      (sum, window) => sum + window.loudness * 0.45 + window.energyJump * 0.35 + window.bassImpact * 0.2,
      0,
    ) / windows.length;
  return Number(Math.min(1, average).toFixed(3));
}

export function analyzeRhythmFlow(
  lines: LyricLine[],
  audioWindows: AudioEnergyWindow[] = [],
) {
  const textCounts = new Map<string, number>();
  for (const line of lines) {
    const key = line.text.toLowerCase();
    textCounts.set(key, (textCounts.get(key) ?? 0) + 1);
  }

  const sections: LyricSection[] = [];
  let current: LyricLine[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const previous = current[current.length - 1];
    const changesFlow = previous && previous.flowType !== line.flowType;
    const longPause = previous && line.start - previous.end > 1.3;
    const sectionFull = current.length >= 4;

    if (current.length && (changesFlow || longPause || sectionFull)) {
      const type = sectionTypeFor(current, textCounts);
      const start = current[0].start;
      const end = current[current.length - 1].end;
      const wordCount = current.reduce((sum, item) => sum + item.words.length, 0);
      const density = wordCount / Math.max(0.01, end - start);
      const dominantFlow = current
        .slice()
        .sort((a, b) => b.wordsPerSecond - a.wordsPerSecond)[0].flowType;

      sections.push({
        id: `section-${sections.length}`,
        type,
        start,
        end,
        lines: current,
        energyScore: energyFor(current, audioWindows),
        wordDensity: Number(density.toFixed(3)),
        recommendedDisplayMode: displayModeFor(dominantFlow, type),
      });
      current = [];
    }

    current.push(line);
  }

  if (current.length) {
    const type = sectionTypeFor(current, textCounts);
    const start = current[0].start;
    const end = current[current.length - 1].end;
    const wordCount = current.reduce((sum, item) => sum + item.words.length, 0);
    const density = wordCount / Math.max(0.01, end - start);
    const dominantFlow = current
      .slice()
      .sort((a, b) => b.wordsPerSecond - a.wordsPerSecond)[0].flowType;

    sections.push({
      id: `section-${sections.length}`,
      type,
      start,
      end,
      lines: current,
      energyScore: energyFor(current, audioWindows),
      wordDensity: Number(density.toFixed(3)),
      recommendedDisplayMode: displayModeFor(dominantFlow, type),
    });
  }

  return sections.map((section, sectionIndex) => ({
    ...section,
    lines: section.lines.map((line) => ({
      ...line,
      words: line.words.map((word) => ({ ...word, sectionIndex })),
    })),
  }));
}
