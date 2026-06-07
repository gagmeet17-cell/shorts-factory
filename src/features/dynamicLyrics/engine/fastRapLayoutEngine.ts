import type { FastRapLayout, FastRapPacket, LyricLine, SafeZone, WordTiming } from "../types";

const defaultSafeZone: SafeZone = { top: 0.14, right: 0.07, bottom: 0.2, left: 0.07 };

function packetize(words: WordTiming[], usableWidth: number) {
  const packets: WordTiming[][] = [];
  let current: WordTiming[] = [];

  for (let index = 0; index < words.length; index += 1) {
    const word = words[index];
    const previous = current[current.length - 1];
    const gap = previous ? word.start - previous.end : 0;
    const textLength = current.map((item) => item.word).join(" ").length;
    const duration = current.length ? previous.end - current[0].start : 0;
    const density = current.length / Math.max(0.01, duration);
    const estimatedWidth = textLength * 28 * 0.58;

    if (
      current.length &&
      (current.length >= 6 ||
        gap > 0.22 ||
        textLength > 30 ||
        estimatedWidth > usableWidth * 0.82 ||
        (density >= 7.5 && current.length >= 4))
    ) {
      packets.push(current);
      current = [];
    }

    current.push(word);
  }

  if (current.length) packets.push(current);
  return packets;
}

export function createFastRapLayout({
  lines,
  width,
  height,
  safeZone = defaultSafeZone,
}: {
  lines: LyricLine[];
  width: number;
  height: number;
  safeZone?: SafeZone;
}): FastRapLayout {
  const words = lines.flatMap((line) => line.words);
  const usableWidth = width * (1 - safeZone.left - safeZone.right);
  const usableHeight = height * (1 - safeZone.top - safeZone.bottom);
  const packets = packetize(words, usableWidth);
  const lanes = Math.min(3, Math.max(2, Math.ceil(packets.length / 4)));
  const minFontSize = Math.max(30, Math.round(width * 0.034));
  const maxFontSize = Math.round(width * 0.054);

  const laidOut: FastRapPacket[] = packets.map((packet, index) => {
    const lane = index % lanes;
    const textLength = packet.map((word) => word.word).join(" ").length;
    const fontSize = Math.max(
      minFontSize,
      Math.min(maxFontSize, Math.round(usableWidth / Math.max(textLength * 0.58, 12))),
    );
    const widthEstimate = Math.min(usableWidth, textLength * fontSize * 0.58);
    const laneY =
      height * safeZone.top + usableHeight * 0.54 + (lane - (lanes - 1) / 2) * fontSize * 1.45;

    return {
      id: `packet-${index}`,
      words: packet,
      start: packet[0].start,
      end: packet[packet.length - 1].end,
      lane,
      x: Math.round(width * safeZone.left + (usableWidth - widthEstimate) / 2),
      y: Math.round(laneY),
      width: Math.round(widthEstimate),
      fontSize,
    };
  });

  return {
    packets: laidOut,
    lanes,
    safeZone,
    minFontSize,
  };
}
