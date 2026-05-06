import { toNumber } from './helpers.js';

export interface TopProductRow {
  product_id: number | null;
  variant_id: number | null;
  title: string;
  sku: string;
  quantity_sold: number;
  revenue: number;
  orders_count: number;
}

interface OrderWithLineItems {
  id: number;
  cancelled_status?: string | null;
  cancelled_at?: string | null;
  line_items?: Array<{
    product_id?: number | null;
    variant_id?: number | null;
    title?: string;
    sku?: string;
    name?: string;
    quantity?: number;
    price?: unknown;
    total_discount?: unknown;
  }>;
}

export interface TopProductsOptions {
  topN?: number;
  groupBy?: 'product' | 'variant';
  excludeCancelled?: boolean;
}

export function computeTopProducts(
  orders: OrderWithLineItems[],
  opts: TopProductsOptions = {},
): TopProductRow[] {
  const topN = opts.topN ?? 10;
  const groupBy = opts.groupBy ?? 'product';
  const excludeCancelled = opts.excludeCancelled !== false;

  const map = new Map<string, TopProductRow & { _orderIds: Set<number> }>();

  for (const o of orders) {
    if (excludeCancelled && (o.cancelled_status === 'cancelled' || o.cancelled_at)) continue;
    if (!Array.isArray(o.line_items)) continue;
    for (const li of o.line_items) {
      const productId = li.product_id ?? null;
      const variantId = li.variant_id ?? null;
      const key = groupBy === 'variant'
        ? `v:${variantId ?? 'na'}-p:${productId ?? 'na'}`
        : `p:${productId ?? 'na'}`;
      const qty = toNumber(li.quantity);
      const price = toNumber(li.price);
      const discount = toNumber(li.total_discount);
      const lineRevenue = qty * price - discount;
      const title = li.title ?? li.name ?? 'unknown';
      const sku = li.sku ?? '';

      const existing = map.get(key);
      if (existing) {
        existing.quantity_sold += qty;
        existing.revenue += lineRevenue;
        existing._orderIds.add(o.id);
      } else {
        map.set(key, {
          product_id: productId,
          variant_id: groupBy === 'variant' ? variantId : null,
          title,
          sku,
          quantity_sold: qty,
          revenue: lineRevenue,
          orders_count: 0,
          _orderIds: new Set([o.id]),
        });
      }
    }
  }

  const rows = Array.from(map.values()).map((r) => ({
    product_id: r.product_id,
    variant_id: r.variant_id,
    title: r.title,
    sku: r.sku,
    quantity_sold: r.quantity_sold,
    revenue: Math.round(r.revenue),
    orders_count: r._orderIds.size,
  }));

  rows.sort((a, b) => b.revenue - a.revenue);
  return rows.slice(0, topN);
}
