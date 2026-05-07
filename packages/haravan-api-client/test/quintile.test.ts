import { describe, it, expect } from 'vitest';
import { quintileScores } from '../src/util/quintile.js';

describe('quintileScores (C3)', () => {
  it('benchmark: 50_000 customers under 2s (was O(n²) before)', () => {
    const values = Array.from({ length: 50_000 }, () => Math.random() * 1_000_000);
    const start = Date.now();
    const scores = quintileScores(values, true);
    const duration = Date.now() - start;
    expect(scores.size).toBeGreaterThan(0);
    expect(duration).toBeLessThan(2000);
  });

  it('all duplicates → all same score (deterministic)', () => {
    const scores = quintileScores([5, 5, 5, 5, 5], true);
    expect(scores.size).toBe(1);
    expect(scores.get(5)).toBe(1);  // rank 0 → quintile 1
  });

  it('n=1 → score depends on rank 0', () => {
    const scores = quintileScores([42], true);
    expect(scores.get(42)).toBe(1);  // rank 0/1 → quintile 1
  });

  it('uniform distribution: 5 buckets', () => {
    const values = Array.from({ length: 100 }, (_, i) => i);
    const scores = quintileScores(values, true);
    // Each value 0..99 should map to bucket 1..5
    expect(scores.get(0)).toBe(1);
    expect(scores.get(99)).toBe(5);
    // 5 distinct buckets exist
    const buckets = new Set(scores.values());
    expect(buckets.size).toBe(5);
  });

  it('descending: low values get high score', () => {
    const ascScores = quintileScores([1, 2, 3, 4, 5], true);
    const descScores = quintileScores([1, 2, 3, 4, 5], false);
    expect(ascScores.get(1)).toBe(1);
    expect(descScores.get(1)).toBe(5);  // 6 - 1
  });

  it('handles negative numbers', () => {
    const scores = quintileScores([-100, -50, 0, 50, 100], true);
    expect(scores.get(-100)).toBe(1);
    expect(scores.get(100)).toBe(5);
  });

  it('empty input returns empty map', () => {
    const scores = quintileScores([], true);
    expect(scores.size).toBe(0);
  });
});
