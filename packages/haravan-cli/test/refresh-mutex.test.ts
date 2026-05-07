import { describe, it, expect, beforeEach } from 'vitest';
import { refreshOnce, _resetRefreshMutexForTesting } from '../src/auth/refresh-mutex.js';

describe('refreshOnce (H1)', () => {
  beforeEach(() => {
    _resetRefreshMutexForTesting();
  });

  it('coalesces 10 concurrent refresh attempts into 1 actual call', async () => {
    let calls = 0;
    const doRefresh = async (): Promise<string> => {
      calls++;
      await new Promise((r) => setTimeout(r, 10));
      return 'new-token';
    };

    const results = await Promise.all(
      Array.from({ length: 10 }, () => refreshOnce('profileA', doRefresh)),
    );
    expect(calls).toBe(1);
    expect(results).toHaveLength(10);
    expect(results.every((r) => r === 'new-token')).toBe(true);
  });

  it('different profiles refresh independently', async () => {
    let calls = 0;
    const doRefresh = async (): Promise<string> => {
      calls++;
      await new Promise((r) => setTimeout(r, 5));
      return `token-${calls}`;
    };

    await Promise.all([
      refreshOnce('profileA', doRefresh),
      refreshOnce('profileB', doRefresh),
    ]);
    expect(calls).toBe(2);
  });

  it('inflight cleared after completion (sequential calls do refresh again)', async () => {
    let calls = 0;
    const doRefresh = async (): Promise<string> => {
      calls++;
      return 'tok';
    };

    await refreshOnce('p', doRefresh);
    await refreshOnce('p', doRefresh);
    expect(calls).toBe(2);
  });

  it('inflight cleared even on rejection', async () => {
    let calls = 0;
    const doRefresh = async (): Promise<string> => {
      calls++;
      throw new Error('fail');
    };
    await expect(refreshOnce('p', doRefresh)).rejects.toThrow();
    await expect(refreshOnce('p', doRefresh)).rejects.toThrow();
    expect(calls).toBe(2);
  });
});
