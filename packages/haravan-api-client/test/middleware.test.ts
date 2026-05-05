import { describe, it, expect } from 'vitest';
import {
  makeInitialSnapshot,
  estimateUsage,
  preflightSleepMs,
  applyServerHeader,
  decideRetry,
  paginateItems,
  collectAll,
} from '../src/middleware/index.js';

describe('rate-limit', () => {
  it('initial snapshot has 0 used and default 80/4', () => {
    const snap = makeInitialSnapshot();
    expect(snap.used).toBe(0);
    expect(snap.max).toBe(80);
    expect(snap.leakRatePerSec).toBe(4);
  });

  it('estimateUsage decays linearly with time', () => {
    const t0 = 1_000_000;
    const snap = { used: 70, max: 80, leakRatePerSec: 4, lastUpdatedMs: t0 };
    expect(estimateUsage(snap, t0)).toBe(70);
    expect(estimateUsage(snap, t0 + 1000)).toBe(66); // -4 in 1s
    expect(estimateUsage(snap, t0 + 5000)).toBe(50); // -20 in 5s
    expect(estimateUsage(snap, t0 + 100_000)).toBe(0); // floor at 0
  });

  it('preflightSleepMs returns 0 when below threshold', () => {
    const snap = { used: 30, max: 80, leakRatePerSec: 4, lastUpdatedMs: Date.now() };
    expect(preflightSleepMs(snap)).toBe(0);
  });

  it('preflightSleepMs returns positive when above 70/80 threshold', () => {
    const t0 = Date.now();
    const snap = { used: 75, max: 80, leakRatePerSec: 4, lastUpdatedMs: t0 };
    const ms = preflightSleepMs(snap, {}, t0);
    expect(ms).toBeGreaterThan(0);
    expect(ms).toBeLessThan(2000);
  });

  it('applyServerHeader updates used + lastUpdated', () => {
    const t0 = 1_000_000;
    const snap = makeInitialSnapshot();
    const updated = applyServerHeader(snap, '12/80', t0);
    expect(updated.used).toBe(12);
    expect(updated.max).toBe(80);
    expect(updated.lastUpdatedMs).toBe(t0);
  });

  it('applyServerHeader skips empty/invalid header', () => {
    const snap = { used: 5, max: 80, leakRatePerSec: 4, lastUpdatedMs: 1 };
    expect(applyServerHeader(snap, undefined)).toEqual(snap);
    expect(applyServerHeader(snap, '')).toEqual(snap);
    expect(applyServerHeader(snap, 'garbage')).toEqual(snap);
  });
});

describe('retry', () => {
  it('429 with Retry-After respects server hint', () => {
    const d = decideRetry(0, { status: 429, retryAfterSeconds: 2.5 });
    expect(d.shouldRetry).toBe(true);
    expect(d.delayMs).toBeGreaterThanOrEqual(2500);
    expect(d.reason).toBe('rate_limit_429');
  });

  it('5xx triggers exp backoff retry', () => {
    const d = decideRetry(0, { status: 503 });
    expect(d.shouldRetry).toBe(true);
    expect(d.delayMs).toBeGreaterThan(0);
    expect(d.reason).toBe('server_error_503');
  });

  it('4xx (non-429) does NOT retry', () => {
    expect(decideRetry(0, { status: 401 }).shouldRetry).toBe(false);
    expect(decideRetry(0, { status: 422 }).shouldRetry).toBe(false);
    expect(decideRetry(0, { status: 404 }).shouldRetry).toBe(false);
  });

  it('Retryable network codes retry', () => {
    expect(decideRetry(0, { networkErrorCode: 'ECONNRESET' }).shouldRetry).toBe(true);
    expect(decideRetry(0, { networkErrorCode: 'ETIMEDOUT' }).shouldRetry).toBe(true);
    expect(decideRetry(0, { networkErrorCode: 'ENOTFOUND' }).shouldRetry).toBe(true);
  });

  it('Non-retryable network codes do NOT retry', () => {
    expect(decideRetry(0, { networkErrorCode: 'EACCES' }).shouldRetry).toBe(false);
  });

  it('Stops retrying after maxRetries', () => {
    expect(decideRetry(3, { status: 503 }, { maxRetries: 3 }).shouldRetry).toBe(false);
    expect(decideRetry(2, { status: 503 }, { maxRetries: 3 }).shouldRetry).toBe(true);
  });
});

describe('paginate', () => {
  it('yields items across multiple pages', async () => {
    let page = 0;
    const fetcher = async (params: Record<string, unknown>): Promise<{ data: Array<{ id: number }> }> => {
      page++;
      if (page === 1) return { data: [{ id: 1 }, { id: 2 }] };
      if (page === 2) return { data: [{ id: 3 }] };
      return { data: [] };
    };
    const items = await collectAll(paginateItems(fetcher, { limit: 2 }, {}));
    expect(items).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]);
  });

  it('respects maxRecords cap', async () => {
    const fetcher = async (): Promise<{ data: Array<{ id: number }> }> =>
      ({ data: Array.from({ length: 50 }, (_, i) => ({ id: i + 1 })) });
    const items = await collectAll(paginateItems(fetcher, { limit: 50 }, { maxRecords: 25 }));
    expect(items.length).toBe(25);
  });

  it('emits progress events via onProgress', async () => {
    const events: Array<{ page: number; items: number }> = [];
    let p = 0;
    const fetcher = async (): Promise<{ data: Array<{ id: number }> }> => {
      p++;
      return p === 1 ? { data: [{ id: 1 }, { id: 2 }] } : { data: [] };
    };
    await collectAll(paginateItems(fetcher, { limit: 2 }, {
      onProgress: (e) => events.push({ page: e.page, items: e.items }),
    }));
    expect(events.length).toBeGreaterThan(0);
    expect(events[0]?.items).toBe(2);
  });
});
