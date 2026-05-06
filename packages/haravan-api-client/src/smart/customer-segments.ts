import { toNumber } from './helpers.js';

export type RfmSegment =
  | 'Champions'
  | 'Loyal'
  | 'Potential_Loyalists'
  | 'New'
  | 'At_Risk'
  | 'Hibernating'
  | 'Lost'
  | 'Others';

export interface CustomerInput {
  id: number;
  email?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  orders_count?: number | null;
  total_spent?: unknown;
  last_order_date?: string | null;
  created_at?: string;
  tags?: string | null;
}

export interface CustomerSegmentRecord {
  customer_id: number;
  email: string | null;
  full_name: string;
  recency_days: number;
  frequency: number;
  monetary: number;
  r_score: number;
  f_score: number;
  m_score: number;
  segment: RfmSegment;
  action_suggestion: string;
}

export interface RfmSummary {
  total_customers: number;
  by_segment: Record<RfmSegment, number>;
  by_segment_pct: Record<RfmSegment, number>;
}

const ACTION_SUGGESTIONS: Record<RfmSegment, string> = {
  Champions: 'Reward loyalty; ask for reviews; brand advocates.',
  Loyal: 'Upsell higher-value products; offer loyalty programme.',
  Potential_Loyalists: 'Offer membership or loyalty programme to deepen engagement.',
  New: 'Onboard well; provide early support and product education.',
  At_Risk: 'Win-back campaigns; share what\'s new; offer discount.',
  Hibernating: 'Reactivate with compelling offer; survey for feedback.',
  Lost: 'Try revive with major incentive; otherwise accept churn.',
  Others: 'Analyse individually; no clear pattern.',
};

function quintileScores(values: number[], ascending = true): Map<number, number> {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const scores = new Map<number, number>();
  if (n === 0) return scores;
  for (const v of values) {
    const rank = sorted.filter((x) => x < v).length;
    let q = Math.floor((rank / n) * 5) + 1;
    if (q > 5) q = 5;
    const final = ascending ? q : 6 - q;
    const existing = scores.get(v);
    if (existing === undefined || final > existing) scores.set(v, final);
  }
  return scores;
}

function classifySegment(r: number, f: number, m: number): RfmSegment {
  if (r >= 4 && f >= 4 && m >= 4) return 'Champions';
  if (r >= 3 && f >= 4 && m >= 3) return 'Loyal';
  if (r >= 4 && f <= 3 && m <= 3) return 'Potential_Loyalists';
  if (r >= 4 && f === 1) return 'New';
  if (r <= 2 && f >= 3 && m >= 3) return 'At_Risk';
  if (r <= 2 && f <= 2) return 'Hibernating';
  if (r === 1 && f === 1) return 'Lost';
  return 'Others';
}

export interface ComputeRfmOptions {
  minOrders?: number;
  nowMs?: number;
}

export function computeRfm(
  customers: CustomerInput[],
  opts: ComputeRfmOptions = {},
): { records: CustomerSegmentRecord[]; summary: RfmSummary } {
  const minOrders = opts.minOrders ?? 0;
  const now = opts.nowMs ?? Date.now();

  const filtered = customers.filter((c) => (c.orders_count ?? 0) >= minOrders);
  if (filtered.length === 0) {
    return {
      records: [],
      summary: emptySummary(),
    };
  }

  const intermediate = filtered.map((c) => {
    const lastOrderTs = c.last_order_date
      ? new Date(c.last_order_date).getTime()
      : c.created_at ? new Date(c.created_at).getTime() : now;
    const recencyDays = Math.max(0, Math.floor((now - lastOrderTs) / 86_400_000));
    const frequency = c.orders_count ?? 0;
    const monetary = toNumber(c.total_spent);
    return { c, recencyDays, frequency, monetary };
  });

  const recencyMap = quintileScores(intermediate.map((r) => r.recencyDays), false);
  const freqMap = quintileScores(intermediate.map((r) => r.frequency), true);
  const monetaryMap = quintileScores(intermediate.map((r) => r.monetary), true);

  const records: CustomerSegmentRecord[] = intermediate.map(({ c, recencyDays, frequency, monetary }) => {
    const r = recencyMap.get(recencyDays) ?? 1;
    const f = freqMap.get(frequency) ?? 1;
    const m = monetaryMap.get(monetary) ?? 1;
    const segment = classifySegment(r, f, m);
    return {
      customer_id: c.id,
      email: c.email ?? null,
      full_name: [c.first_name, c.last_name].filter(Boolean).join(' ').trim() || (c.email ?? `#${c.id}`),
      recency_days: recencyDays,
      frequency,
      monetary,
      r_score: r,
      f_score: f,
      m_score: m,
      segment,
      action_suggestion: ACTION_SUGGESTIONS[segment],
    };
  });

  const summary = summarize(records);
  return { records, summary };
}

function summarize(records: CustomerSegmentRecord[]): RfmSummary {
  const segs: RfmSegment[] = ['Champions', 'Loyal', 'Potential_Loyalists', 'New', 'At_Risk', 'Hibernating', 'Lost', 'Others'];
  const bySegment: Record<RfmSegment, number> = Object.fromEntries(segs.map((s) => [s, 0])) as Record<RfmSegment, number>;
  const bySegmentPct: Record<RfmSegment, number> = Object.fromEntries(segs.map((s) => [s, 0])) as Record<RfmSegment, number>;
  for (const r of records) bySegment[r.segment]++;
  const total = records.length || 1;
  for (const s of segs) bySegmentPct[s] = Math.round((bySegment[s] / total) * 10000) / 100;
  return { total_customers: records.length, by_segment: bySegment, by_segment_pct: bySegmentPct };
}

function emptySummary(): RfmSummary {
  const segs: RfmSegment[] = ['Champions', 'Loyal', 'Potential_Loyalists', 'New', 'At_Risk', 'Hibernating', 'Lost', 'Others'];
  return {
    total_customers: 0,
    by_segment: Object.fromEntries(segs.map((s) => [s, 0])) as Record<RfmSegment, number>,
    by_segment_pct: Object.fromEntries(segs.map((s) => [s, 0])) as Record<RfmSegment, number>,
  };
}
