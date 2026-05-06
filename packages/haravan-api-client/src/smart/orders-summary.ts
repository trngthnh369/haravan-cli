import { toNumber, pctChange, priorPeriodIso, nowIso } from './helpers.js';

export interface OrdersSummaryMetrics {
  total_orders: number;
  total_revenue: number;
  aov: number;
  by_financial_status: Record<string, number>;
  by_source: Record<string, number>;
  cancelled_orders: number;
  cancel_rate_pct: number;
  cod_orders: number;
  cod_share_pct: number;
  discount_penetration_pct: number;
}

interface OrderInput {
  total_price?: unknown;
  financial_status?: string | null;
  cancelled_status?: string | null;
  cancelled_at?: string | null;
  source_name?: string | null;
  gateway_code?: string | null;
  discount_codes?: unknown;
  total_discounts?: unknown;
  [key: string]: unknown;
}

export function computeOrdersSummary(orders: OrderInput[]): OrdersSummaryMetrics {
  const byFin: Record<string, number> = {};
  const bySrc: Record<string, number> = {};
  let totalRevenue = 0;
  let cancelled = 0;
  let cod = 0;
  let withDiscount = 0;

  for (const o of orders) {
    const price = toNumber(o.total_price);
    totalRevenue += price;

    const fin = o.financial_status ?? 'unknown';
    byFin[fin] = (byFin[fin] ?? 0) + 1;

    const src = o.source_name ?? 'unknown';
    bySrc[src] = (bySrc[src] ?? 0) + 1;

    if (o.cancelled_status === 'cancelled' || o.cancelled_at) {
      cancelled++;
    }

    const gw = (o.gateway_code ?? '').toString().toUpperCase();
    if (gw === 'COD' || gw.includes('CASH')) cod++;

    const hasDiscount =
      (Array.isArray(o.discount_codes) && o.discount_codes.length > 0) ||
      toNumber(o.total_discounts) > 0;
    if (hasDiscount) withDiscount++;
  }

  const total = orders.length;
  const aov = total ? totalRevenue / total : 0;
  const cancelRate = total ? Math.round((cancelled / total) * 10000) / 100 : 0;
  const codShare = total ? Math.round((cod / total) * 10000) / 100 : 0;
  const discPct = total ? Math.round((withDiscount / total) * 10000) / 100 : 0;

  return {
    total_orders: total,
    total_revenue: Math.round(totalRevenue),
    aov: Math.round(aov),
    by_financial_status: byFin,
    by_source: bySrc,
    cancelled_orders: cancelled,
    cancel_rate_pct: cancelRate,
    cod_orders: cod,
    cod_share_pct: codShare,
    discount_penetration_pct: discPct,
  };
}

export interface OrdersSummaryComparison {
  period: { from: string; to: string };
  total_orders_change_pct: number | null;
  total_revenue_change_pct: number | null;
  aov_change_pct: number | null;
  prior_metrics: OrdersSummaryMetrics;
}

export function computePriorComparison(
  current: OrdersSummaryMetrics,
  priorOrders: OrderInput[],
  fromIso: string,
  toIso: string,
): OrdersSummaryComparison {
  const prior = computeOrdersSummary(priorOrders);
  const period = priorPeriodIso(fromIso, toIso);
  return {
    period,
    total_orders_change_pct: pctChange(current.total_orders, prior.total_orders),
    total_revenue_change_pct: pctChange(current.total_revenue, prior.total_revenue),
    aov_change_pct: pctChange(current.aov, prior.aov),
    prior_metrics: prior,
  };
}

export { nowIso, priorPeriodIso };
