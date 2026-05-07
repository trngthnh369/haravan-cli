import { describe, it, expect } from 'vitest';
import { resolveTzRange } from '../src/lib/tz-range.js';

describe('resolveTzRange (H8)', () => {
  it('today in Asia/Ho_Chi_Minh starts at local midnight', () => {
    // 2026-05-07 07:30 ICT = 2026-05-07 00:30 UTC
    const nowMs = Date.UTC(2026, 4, 7, 0, 30, 0);
    const r = resolveTzRange({ range: 'today', tz: 'Asia/Ho_Chi_Minh', nowMs });
    // ICT midnight on 2026-05-07 = 2026-05-06T17:00:00Z
    expect(r.from).toBe('2026-05-06T17:00:00.000Z');
    expect(r.tz).toBe('Asia/Ho_Chi_Minh');
  });

  it('yesterday in ICT spans previous local day', () => {
    const nowMs = Date.UTC(2026, 4, 7, 5, 0, 0);  // 12:00 ICT 2026-05-07
    const r = resolveTzRange({ range: 'yesterday', tz: 'Asia/Ho_Chi_Minh', nowMs });
    // yesterday ICT = 2026-05-05T17:00:00Z to 2026-05-06T17:00:00Z
    expect(r.from).toBe('2026-05-05T17:00:00.000Z');
    expect(r.to).toBe('2026-05-06T17:00:00.000Z');
  });

  it('Nd preset uses now - N days', () => {
    const nowMs = Date.UTC(2026, 4, 7, 12, 0, 0);
    const r = resolveTzRange({ range: '7d', tz: 'UTC', nowMs });
    const expected = new Date(nowMs - 7 * 86_400_000).toISOString();
    expect(r.from).toBe(expected);
  });

  it('explicit dateFrom overrides range', () => {
    const r = resolveTzRange({ range: 'today', dateFrom: '2025-01-01T00:00:00Z' });
    expect(r.from).toBe('2025-01-01T00:00:00Z');
  });

  it('UTC tz today midnight is UTC midnight', () => {
    const nowMs = Date.UTC(2026, 4, 7, 12, 0, 0);
    const r = resolveTzRange({ range: 'today', tz: 'UTC', nowMs });
    expect(r.from).toBe('2026-05-07T00:00:00.000Z');
  });
});
