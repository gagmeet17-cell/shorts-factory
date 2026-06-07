import type { FlowType, LyricLine, WordTiming } from "../types";

function classifyFlow(wordsPerSecond: number, duration: number): FlowType {
  if (wordsPerSecond >= 6.6) return "ultra_fast_rap";
  if (wordsPerSecond >= 4.2) return "fast_rap";
  if (wordsPerSecond <= 1.25 || duration >= 4.2) return "slow_emotional";
  return "normal_singing";
}

function shouldBreakLine({
  current,
  next,
  maxWords,
  preserveLyricLines,
}: {
  current: WordTiming[];
  next: WordTiming | undefined;
  maxWords: number;
  preserveLyricLines: boolean;
}) {
  if (!next || current.length === 0) return true;
  const last = current[current.length - 1];
  if (
    preserveLyricLines &&
    last.lyricLineIndex !== undefined &&
    next.lyricLineIndex !== undefined &&
    last.lyricLineIndex !== next.lyricLineIndex
  ) {
    return true;
  }

  const gap = next.start - last.end;
  const duration = last.end - current[0].start;
  const textLength = current.map((word) => word.word).join(" ").length;

  if (preserveLyricLines && current.length < 14 && textLength < 72) {
    return gap >= 1.45;
  }

  return (
    current.length >= maxWords ||
    gap >= 0.72 ||
    duration >= 3.8 ||
    textLength >= 46
  );
}

export function createLyricLine(words: WordTiming[], index: number): LyricLine {
  const start = words[0]?.start ?? 0;
  const end = words[words.length - 1]?.end ?? start;
  const duration = Math.max(0.01, end - start);
  const wordsPerSecond = words.length / duration;
  const flowType = classifyFlow(wordsPerSecond, duration);
  const lineWords = words.map((word) => ({ ...word, lineIndex: index }));

  return {
    id: `line-${index}`,
    words: lineWords,
    start,
    end,
    text: lineWords.map((word) => word.word).join(" "),
    duration: Number(duration.toFixed(3)),
    wordsPerSecond: Number(wordsPerSecond.toFixed(3)),
    flowType,
  };
}

export function groupWordsIntoLines(words: WordTiming[], options: { maxWords?: number } = {}) {
  const sorted = words.slice().sort((a, b) => a.start - b.start);
  const maxWords = options.maxWords ?? 9;
  const lyricLineIndexes = new Set(
    sorted
      .map((word) => word.lyricLineIndex)
      .filter((index): index is number => index !== undefined),
  );
  const preserveLyricLines = lyricLineIndexes.size > 1;
  const lines: LyricLine[] = [];
  let current: WordTiming[] = [];

  for (let index = 0; index < sorted.length; index += 1) {
    current.push(sorted[index]);
    if (shouldBreakLine({ current, next: sorted[index + 1], maxWords, preserveLyricLines })) {
      lines.push(createLyricLine(current, lines.length));
      current = [];
    }
  }

  return lines;
}
