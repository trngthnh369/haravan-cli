import { describe, it, expect } from 'vitest';
import {
  computeOrdersSummary,
  computeTopProducts,
  computeRfm,
} from '../src/smart/index.js';

describe('computeOrdersSummary', () => {
  it('aggregates totals across orders', () => {
    const orders = [
      { total_price: 100000, financial_status: 'paid', source_name: 'web', gateway_code: 'COD' },
      { total_price: 200000, financial_status: 'paid', source_name: 'web', gateway_code: 'CARD' },
      { total_price: 50000, financial_status: 'pending', source_name: 'pos', cancelled_at: '2026-04-01' },
    ];
    const m = computeOrdersSummary(orders);
    expect(m.total_orders).toBe(3);
    expect(m.total_revenue).toBe(350000);
    expect(m.aov).toBeCloseTo(116667, -1);
    expect(m.cancelled_orders).toBe(1);
    expect(m.cancel_rate_pct).toBeCloseTo(33.33, 1);
    expect(m.cod_orders).toBe(1);
    expect(m.by_financial_status).toEqual({ paid: 2, pending: 1 });
    expect(m.by_source).toEqual({ web: 2, pos: 1 });
  });

  it('handles empty orders', () => {
    const m = computeOrdersSummary([]);
    expect(m.total_orders).toBe(0);
    expect(m.total_revenue).toBe(0);
    expect(m.aov).toBe(0);
  });

  it('treats string total_price as number', () => {
    const m = computeOrdersSummary([{ total_price: '500000' }]);
    expect(m.total_revenue).toBe(500000);
  });
});

describe('computeTopProducts', () => {
  it('ranks by revenue across orders', () => {
    const orders = [
      {
        id: 1, line_items: [
          { product_id: 100, title: 'A', sku: 'A1', quantity: 2, price: 1000 },
          { product_id: 200, title: 'B', sku: 'B1', quantity: 1, price: 5000 },
        ],
      },
      {
        id: 2, line_items: [
          { product_id: 100, title: 'A', sku: 'A1', quantity: 1, price: 1000 },
        ],
      },
    ];
    const rows = computeTopProducts(orders, { topN: 5 });
    expect(rows).toHaveLength(2);
    expect(rows[0]?.product_id).toBe(200);
    expect(rows[0]?.revenue).toBe(5000);
    expect(rows[0]?.orders_count).toBe(1);
    expect(rows[1]?.product_id).toBe(100);
    expect(rows[1]?.revenue).toBe(3000);
    expect(rows[1]?.orders_count).toBe(2);
  });

  it('excludes cancelled orders by default', () => {
    const orders = [
      {
        id: 1, cancelled_status: 'cancelled', line_items: [
          { product_id: 100, title: 'A', quantity: 5, price: 1000 },
        ],
      },
      {
        id: 2, line_items: [
          { product_id: 200, title: 'B', quantity: 1, price: 500 },
        ],
      },
    ];
    const rows = computeTopProducts(orders);
    expect(rows.find((r) => r.product_id === 100)).toBeUndefined();
    expect(rows.find((r) => r.product_id === 200)).toBeDefined();
  });
});

describe('computeRfm', () => {
  it('assigns 8 segments with quintile scores', () => {
    const now = new Date('2026-05-01').getTime();
    // Build customers so id 50 has highest orders + highest spent + MOST recent order
    // (i=49 → most recent because daysAgo=0 when reversed below)
    const customers = Array.from({ length: 50 }, (_, i) => ({
      id: i + 1,
      email: `c${i}@x.com`,
      orders_count: i, // 0..49 — id 50 has most orders
      total_spent: i * 100000, // id 50 has most spent
      last_order_date: new Date(now - (49 - i) * 86_400_000).toISOString(), // id 50 = most recent
      created_at: '2024-01-01T00:00:00Z',
    }));

    const { records, summary } = computeRfm(customers, { nowMs: now });
    expect(records).toHaveLength(50);
    expect(summary.total_customers).toBe(50);

    // id 50: top spender + most recent + most frequent → Champions
    const top = records.find((r) => r.customer_id === 50);
    expect(top?.r_score).toBeGreaterThanOrEqual(4);
    expect(top?.f_score).toBeGreaterThanOrEqual(4);
    expect(top?.m_score).toBeGreaterThanOrEqual(4);
    expect(top?.segment).toBe('Champions');

    // id 1: zero orders, zero spent, oldest → Lost or Hibernating
    const bottom = records.find((r) => r.customer_id === 1);
    expect(bottom?.f_score).toBe(1);
    expect(bottom?.m_score).toBe(1);

    // All 8 segment buckets exist
    expect(Object.keys(summary.by_segment)).toEqual(
      expect.arrayContaining(['Champions', 'Loyal', 'Potential_Loyalists', 'New', 'At_Risk', 'Hibernating', 'Lost', 'Others']),
    );
  });

  it('applies minOrders filter', () => {
    const customers = [
      { id: 1, email: 'a@x.c', orders_count: 0, total_spent: 0, created_at: '2024-01-01' },
      { id: 2, email: 'b@x.c', orders_count: 5, total_spent: 100000, created_at: '2024-01-01' },
    ];
    const { records } = computeRfm(customers, { minOrders: 1 });
    expect(records).toHaveLength(1);
    expect(records[0]?.customer_id).toBe(2);
  });

  it('handles empty list', () => {
    const { records, summary } = computeRfm([]);
    expect(records).toHaveLength(0);
    expect(summary.total_customers).toBe(0);
  });
});
