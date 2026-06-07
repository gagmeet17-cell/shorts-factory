import type { ImpactWord, LyricSection, WordTiming } from "../types";

const emphasisWords = new Set([
  "love",
  "heart",
  "drop",
  "bass",
  "fire",
  "night",
  "forever",
  "never",
  "remember",
  "flash",
]);

export function detectImpactWords(sections: LyricSection[]) {
  const counts = new Map<string, number>();
  const words = sections.flatMap((section) => section.lines.flatMap((line) => line.words));

  for (const word of words) {
    counts.set(word.word.toLowerCase(), (counts.get(word.word.toLowerCase()) ?? 0) + 1);
  }

  const impacts: ImpactWord[] = [];
  for (const section of sections) {
    const sectionWords = section.lines.flatMap((line) => line.words);
    const peak = sectionWords
      .slice()
      .sort((a, b) => b.end - b.start - (a.end - a.start))[0];

    for (const word of sectionWords) {
      const normalized = word.word.toLowerCase();
      const held = word.end - word.start > 0.7;
      const repeated = (counts.get(normalized) ?? 0) > 1 && normalized.length > 3;
      const emphasis = emphasisWords.has(normalized);
      const sectionPeak = peak?.id === word.id && section.energyScore > 0.58;

      if (!held && !repeated && !emphasis && !sectionPeak) continue;

      impacts.push({
        wordId: word.id,
        word: word.word,
        start: word.start,
        end: word.end,
        intensity: Number(
          Math.min(
            1,
            (held ? 0.24 : 0) +
              (repeated ? 0.22 : 0) +
              (emphasis ? 0.28 : 0) +
              (sectionPeak ? 0.3 : 0) +
              section.energyScore * 0.25,
          ).toFixed(3),
        ),
        reason: held ? "held" : repeated ? "repeat" : sectionPeak ? "section_peak" : "emphasis",
      });
    }
  }

  return impacts;
}

export function isImpactWord(word: WordTiming, impactWords: ImpactWord[]) {
  return impactWords.some((impact) => impact.wordId === word.id);
}
