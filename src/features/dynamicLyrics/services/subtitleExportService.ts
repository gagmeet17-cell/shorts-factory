import type { LyricLine, WordTiming } from "../types";
import { groupWordsIntoLines } from "../engine/lyricLineGrouper";

function timestamp(seconds: number, separator: "," | ".") {
  const safe = Math.max(0, seconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const wholeSeconds = Math.floor(safe % 60);
  const millis = Math.round((safe - Math.floor(safe)) * 1000);
  const pad = (value: number, length = 2) => String(value).padStart(length, "0");

  return `${pad(hours)}:${pad(minutes)}:${pad(wholeSeconds)}${separator}${pad(
    millis,
    3,
  )}`;
}

function assTimestamp(seconds: number) {
  const safe = Math.max(0, seconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const wholeSeconds = Math.floor(safe % 60);
  const centis = Math.round((safe - Math.floor(safe)) * 100);
  const pad = (value: number, length = 2) => String(value).padStart(length, "0");

  return `${hours}:${pad(minutes)}:${pad(wholeSeconds)}.${pad(centis)}`;
}

function escapeAss(text: string) {
  return text.replace(/[{}]/g, "").replace(/\n/g, "\\N");
}

function linesFromWords(words: WordTiming[]) {
  const grouped = new Map<number, WordTiming[]>();
  for (const word of words) {
    const key = word.lineIndex >= 0 ? word.lineIndex : -1;
    if (key === -1) return groupWordsIntoLines(words);
    grouped.set(key, [...(grouped.get(key) ?? []), word]);
  }

  return Array.from(grouped.entries())
    .sort(([a], [b]) => a - b)
    .map<LyricLine>(([, lineWords], index) => {
      const start = lineWords[0].start;
      const end = lineWords[lineWords.length - 1].end;
      const duration = Math.max(0.01, end - start);
      return {
        id: `line-${index}`,
        words: lineWords,
        start,
        end,
        text: lineWords.map((word) => word.word).join(" "),
        duration,
        wordsPerSecond: lineWords.length / duration,
        flowType: "normal_singing",
      };
    });
}

export function exportSrt(words: WordTiming[]) {
  return linesFromWords(words)
    .map(
      (line, index) =>
        `${index + 1}\n${timestamp(line.start, ",")} --> ${timestamp(
          line.end,
          ",",
        )}\n${line.text}\n`,
    )
    .join("\n");
}

export function exportAss(words: WordTiming[]) {
  const events = linesFromWords(words)
    .map(
      (line) =>
        `Dialogue: 0,${assTimestamp(line.start)},${assTimestamp(
          line.end,
        )},Default,,0,0,0,,${escapeAss(line.text)}`,
    )
    .join("\n");

  return `[Script Info]
Title: Shorts Factory Dynamic Lyrics
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,68,&H00FFFFFF,&H0000D7FF,&H00111111,&HAA000000,-1,0,0,0,100,100,0,0,1,5,2,2,64,64,220,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${events}
`;
}

export function wordsToTimedJson(words: WordTiming[]) {
  return JSON.stringify(words, null, 2);
}
