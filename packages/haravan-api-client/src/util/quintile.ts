/**
 * O(n log n) quintile bucketing — replaces O(n²) `filter().length` per item.
 *
 * Returns Map<value, score 1..5>. All occurrences of same value get same score
 * (deterministic, no rank ambiguity).
 */
export function quintileScores(values: number[], ascending = true): Map<number, number> {
  const scores = new Map<number, number>();
  const n = values.length;
  if (n === 0) return scores;

  // Sort once. O(n log n).
  const sorted = [...values].sort((a, b) => a - b);

  // For each unique value, compute rank (count of sorted entries strictly less).
  // Use binary search on sorted array — O(log n) per unique value.
  // Lookup into scores Map is O(1) so duplicate values reuse cached score.
  for (const v of values) {
    if (scores.has(v)) continue;
    const rank = lowerBound(sorted, v);  // index of first occurrence in sorted
    let q = Math.floor((rank / n) * 5) + 1;
    if (q > 5) q = 5;
    if (q < 1) q = 1;
    const finalScore = ascending ? q : 6 - q;
    scores.set(v, finalScore);
  }

  return scores;
}

/** Index of first element >= target in sorted ascending array. */
function lowerBound(sorted: number[], target: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((sorted[mid] as number) < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
