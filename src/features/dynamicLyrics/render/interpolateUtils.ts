export function strictIncreasingRange(
  values: readonly number[],
  epsilon = 0.001,
): number[] {
  if (values.length === 0) return [];
  const normalized = [...values];

  for (let index = 1; index < normalized.length; index += 1) {
    if (normalized[index] <= normalized[index - 1]) {
      normalized[index] = normalized[index - 1] + epsilon;
    }
  }

  return normalized;
}
