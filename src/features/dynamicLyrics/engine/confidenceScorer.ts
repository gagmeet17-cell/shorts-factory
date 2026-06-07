import type { WordTiming } from "../types";

type LyricToken = {
  word: string;
  originalIndex: number;
  lyricLineIndex: number;
};

type RecognizedWord = {
  word: string;
  start: number;
  end: number;
  confidence?: number;
};

type AlignmentMatch = {
  lyric: LyricToken;
  recognized?: RecognizedWord;
  score: number;
};

export function normalizeLyricWord(word: string) {
  return word
    .toLowerCase()
    .replace(/[^\p{L}\p{N}'-]+/gu, "")
    .trim();
}

function levenshtein(a: string, b: string) {
  const rows = a.length + 1;
  const columns = b.length + 1;
  const matrix = Array.from({ length: rows }, () => Array<number>(columns).fill(0));

  for (let row = 0; row < rows; row += 1) matrix[row][0] = row;
  for (let column = 0; column < columns; column += 1) matrix[0][column] = column;

  for (let row = 1; row < rows; row += 1) {
    for (let column = 1; column < columns; column += 1) {
      const cost = a[row - 1] === b[column - 1] ? 0 : 1;
      matrix[row][column] = Math.min(
        matrix[row - 1][column] + 1,
        matrix[row][column - 1] + 1,
        matrix[row - 1][column - 1] + cost,
      );
    }
  }

  return matrix[a.length][b.length];
}

export function scoreWordMatch(expected: string, actual: string) {
  const left = normalizeLyricWord(expected);
  const right = normalizeLyricWord(actual);

  if (!left || !right) return 0;
  if (left === right) return 1;

  const longest = Math.max(left.length, right.length);
  return Math.max(0, 1 - levenshtein(left, right) / longest);
}

export function applyConfidenceFlags(words: WordTiming[], lowThreshold = 0.72) {
  return words.map((word) => ({
    ...word,
    confidence: Number(Math.max(0, Math.min(1, word.confidence)).toFixed(3)),
    lowConfidence:
      word.estimated ||
      word.alignmentSource === "estimated" ||
      word.alignmentSource === "interpolated" ||
      word.confidence < lowThreshold,
  }));
}

export function confidenceSummary(words: WordTiming[]) {
  const totalWords = words.length;
  const average = totalWords
    ? words.reduce((sum, word) => sum + word.confidence, 0) / totalWords
    : 0;
  const lowConfidenceWords = words.filter((word) => word.lowConfidence).length;

  return {
    average: Number(average.toFixed(3)),
    lowConfidenceWords,
    totalWords,
  };
}

export function alignmentCoverage(words: WordTiming[]) {
  return {
    pastedWordCount: words.length,
    timedWordCount: words.filter(
      (word) => Number.isFinite(word.start) && Number.isFinite(word.end) && word.end > word.start,
    ).length,
    whisperxWordCount: words.filter((word) => word.alignmentSource === "whisperx").length,
    interpolatedWordCount: words.filter((word) => word.alignmentSource === "interpolated").length,
    estimatedWordCount: words.filter(
      (word) => word.estimated || word.alignmentSource === "estimated",
    ).length,
    missingLyricWordCount: words.filter((word) => word.alignmentIssue === "missing_audio_match").length,
    adjustedWordCount: words.filter((word) => word.timeAdjusted).length,
  };
}

export function parseLyricTokens(lyricsText: string): LyricToken[] {
  const tokens: LyricToken[] = [];
  const lines = lyricsText.replace(/\r\n/g, "\n").split("\n");

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const words = lines[lineIndex].match(/[\p{L}\p{N}'-]+/gu) ?? [];
    for (const word of words) {
      tokens.push({
        word,
        originalIndex: tokens.length,
        lyricLineIndex: lineIndex,
      });
    }
  }

  return tokens;
}

function matchReward(score: number) {
  if (score >= 0.92) return 2.35 + score;
  if (score >= 0.72) return 1.15 + score;
  if (score >= 0.5) return 0.25 + score;
  return -0.85 + score;
}

function alignTokenSequence(
  lyricTokens: LyricToken[],
  recognizedWords: RecognizedWord[],
): AlignmentMatch[] {
  const rows = lyricTokens.length + 1;
  const columns = recognizedWords.length + 1;
  const skipRecognizedPenalty = -0.16;
  const missingLyricPenalty = -0.62;
  const scores = Array.from({ length: rows }, () => Array<number>(columns).fill(Number.NEGATIVE_INFINITY));
  const moves = Array.from({ length: rows }, () => Array<"match" | "skipRecognized" | "missing" | null>(columns).fill(null));

  scores[0][0] = 0;
  for (let row = 1; row < rows; row += 1) {
    scores[row][0] = scores[row - 1][0] + missingLyricPenalty;
    moves[row][0] = "missing";
  }
  for (let column = 1; column < columns; column += 1) {
    scores[0][column] = scores[0][column - 1] + skipRecognizedPenalty;
    moves[0][column] = "skipRecognized";
  }

  for (let row = 1; row < rows; row += 1) {
    for (let column = 1; column < columns; column += 1) {
      const wordScore = scoreWordMatch(lyricTokens[row - 1].word, recognizedWords[column - 1].word);
      const candidates = [
        {
          move: "match" as const,
          score: scores[row - 1][column - 1] + matchReward(wordScore),
        },
        {
          move: "skipRecognized" as const,
          score: scores[row][column - 1] + skipRecognizedPenalty,
        },
        {
          move: "missing" as const,
          score: scores[row - 1][column] + missingLyricPenalty,
        },
      ].sort((left, right) => right.score - left.score);

      scores[row][column] = candidates[0].score;
      moves[row][column] = candidates[0].move;
    }
  }

  const aligned: AlignmentMatch[] = [];
  let row = lyricTokens.length;
  let column = recognizedWords.length;

  while (row > 0 || column > 0) {
    const move = moves[row][column];
    if (move === "match") {
      const lyric = lyricTokens[row - 1];
      const recognized = recognizedWords[column - 1];
      aligned.unshift({
        lyric,
        recognized,
        score: scoreWordMatch(lyric.word, recognized.word),
      });
      row -= 1;
      column -= 1;
      continue;
    }

    if (move === "skipRecognized") {
      column -= 1;
      continue;
    }

    aligned.unshift({
      lyric: lyricTokens[row - 1],
      score: 0,
    });
    row -= 1;
  }

  return aligned;
}

function interpolatedTiming({
  index,
  matches,
}: {
  index: number;
  matches: AlignmentMatch[];
}) {
  let previous = index - 1;
  while (previous >= 0 && !matches[previous].recognized) previous -= 1;
  let next = index + 1;
  while (next < matches.length && !matches[next].recognized) next += 1;

  const previousWord = previous >= 0 ? matches[previous].recognized : undefined;
  const nextWord = next < matches.length ? matches[next].recognized : undefined;
  const missingBeforeNext = next - index;
  const missingAfterPrevious = index - previous;

  if (previousWord && nextWord) {
    const gapStart = previousWord.end;
    const gapEnd = nextWord.start;
    const gap = Math.max(0, gapEnd - gapStart);
    const spanCount = next - previous;
    const step = gap > 2.6 && spanCount <= 5 ? Math.min(0.28, gap / spanCount) : gap / spanCount;
    const start = gapStart + step * missingAfterPrevious;
    const duration = Math.max(0.08, Math.min(0.22, step * 0.72));

    return {
      start,
      end: start + duration,
      issue: gap > 2.6 ? ("timing_gap" as const) : ("missing_audio_match" as const),
    };
  }

  if (previousWord) {
    const start = previousWord.end + 0.2 * missingAfterPrevious;
    return {
      start,
      end: start + 0.16,
      issue: "missing_audio_match" as const,
    };
  }

  if (nextWord) {
    const end = Math.max(0.08, nextWord.start - 0.2 * missingBeforeNext);
    return {
      start: Math.max(0, end - 0.16),
      end,
      issue: "missing_audio_match" as const,
    };
  }

  const start = index * 0.42;
  return {
    start,
    end: start + 0.28,
    issue: "missing_audio_match" as const,
  };
}

export function repairWordTimings(words: WordTiming[]) {
  const minimumDuration = 0.06;
  const minimumGap = 0.001;
  const repaired: WordTiming[] = [];

  for (const word of words) {
    const previous = repaired[repaired.length - 1];
    let start = Math.max(0, word.start);
    let end = Math.max(start + minimumDuration, word.end);
    let timeAdjusted = word.timeAdjusted;

    if (previous && start <= previous.start) {
      start = previous.start + minimumGap;
      timeAdjusted = true;
    }

    if (previous && start < previous.end && word.alignmentSource !== "whisperx") {
      start = previous.end + minimumGap;
      timeAdjusted = true;
    }

    if (end <= start) {
      end = start + minimumDuration;
      timeAdjusted = true;
    }

    repaired.push({
      ...word,
      start: Number(start.toFixed(3)),
      end: Number(end.toFixed(3)),
      timeAdjusted,
    });
  }

  return applyConfidenceFlags(repaired);
}

export function alignWordsToLyrics({
  lyricsText,
  recognizedWords,
}: {
  lyricsText: string;
  recognizedWords: RecognizedWord[];
}) {
  const lyricTokens = parseLyricTokens(lyricsText);
  const matches = alignTokenSequence(lyricTokens, recognizedWords);
  const aligned = matches.map<WordTiming>((match, index) => {
    const confidence = match.recognized
      ? Number((match.score * (match.recognized.confidence ?? 0.92)).toFixed(3))
      : 0.32;
    const weakMatch = Boolean(match.recognized && match.score < 0.72);
    const timing = match.recognized
      ? {
          start: match.recognized.start,
          end: Math.max(match.recognized.end, match.recognized.start + 0.06),
          issue: weakMatch ? ("weak_match" as const) : undefined,
        }
      : interpolatedTiming({ index, matches });

    return {
      id: `w-${match.lyric.originalIndex}`,
      word: match.lyric.word,
      start: timing.start,
      end: timing.end,
      confidence,
      originalIndex: match.lyric.originalIndex,
      lyricLineIndex: match.lyric.lyricLineIndex,
      lineIndex: -1,
      sectionIndex: -1,
      alignmentSource: match.recognized ? "whisperx" : "interpolated",
      alignmentIssue: timing.issue,
      matchedWord: match.recognized?.word,
    };
  });

  return repairWordTimings(aligned);
}
