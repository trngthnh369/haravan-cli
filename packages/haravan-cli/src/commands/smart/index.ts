import { Command } from 'commander';
import {
  listOrders,
  listCustomers,
  paginateItems,
  computeOrdersSummary,
  computePriorComparison,
  computeTopProducts,
  computeRfm,
  nowIso,
  priorPeriodIso,
  type Order,
  type Customer,
} from '@trngthnh369/haravan-api-client';
import { runWithClient, handleCommandError, type CommonAuthOptions } from '../../lib/run-with-client.js';
import { withAuthFlags } from '../../lib/common-flags.js';
import { resolveTzRange } from '../../lib/tz-range.js';
import { ExitCode } from '../../lib/exit-codes.js';

const ORDERS_FIELDS = 'id,total_price,financial_status,cancelled_status,cancel_reason,cancelled_at,source_name,gateway_code,fulfillment_status,created_at,total_discounts,discount_codes,location_id,line_items';
const CUSTOMERS_FIELDS = 'id,email,first_name,last_name,orders_count,total_spent,last_order_date,created_at,tags';

interface RangeOpts {
  range?: string;
  dateFrom?: string;
  dateTo?: string;
  tz?: string;
}

function resolveRange(opts: RangeOpts): { from: string; to: string } {
  // H8: timezone-aware. today/yesterday now respect --tz (default: system tz)
  const r = resolveTzRange({
    ...(opts.range !== undefined ? { range: opts.range } : {}),
    ...(opts.dateFrom !== undefined ? { dateFrom: opts.dateFrom } : {}),
    ...(opts.dateTo !== undefined ? { dateTo: opts.dateTo } : {}),
    ...(opts.tz !== undefined ? { tz: opts.tz } : {}),
  });
  return { from: r.from, to: r.to };
}

interface PaginatedResult<T> {
  items: T[];
  truncated: boolean;
  truncationReason?: 'max_records' | 'max_pages' | 'end_of_data';
}

async function fetchAllOrders(
  client: Parameters<typeof listOrders>[0],
  from: string,
  to: string,
  status: 'open' | 'closed' | 'cancelled' | 'any' = 'any',
): Promise<PaginatedResult<Order>> {
  const collected: Order[] = [];
  let truncated = false;
  let truncationReason: 'max_records' | 'max_pages' | undefined;
  for await (const o of paginateItems<Order>(
    async (params) => listOrders(client, params),
    {
      created_at_min: from,
      created_at_max: to,
      status,
      fields: ORDERS_FIELDS,
      limit: 50,
    },
    {
      onProgress: (e) => {
        process.stderr.write(JSON.stringify(e) + '\n');
        if (e.event === 'truncated') {
          truncated = true;
          if (e.reason === 'max_records' || e.reason === 'max_pages') {
            truncationReason = e.reason;
          }
        }
      },
    },
  )) {
    collected.push(o);
  }
  return { items: collected, truncated, ...(truncationReason ? { truncationReason } : {}) };
}

export function buildSmartCommand(): Command {
  const smart = new Command('smart').description('Smart aggregations: orders summary, RFM segments, top products');

  // ===== orders-summary =====
  const summaryCmd = withAuthFlags(new Command('orders-summary'))
    .description('Aggregate metrics: total orders/revenue, AOV, status breakdown, COD share, discount penetration, optional prior-period comparison')
    .option('--range <r>', 'preset range: 7d / 14d / 30d / 90d / today / yesterday', '30d')
    .option('--date-from <iso>', 'override range — start')
    .option('--date-to <iso>', 'override range — end (default: now)')
    .option('--tz <iana>', 'IANA timezone for today/yesterday (default: system, e.g. Asia/Ho_Chi_Minh)')
    .option('--no-compare', 'skip prior-period comparison', false)
    .action(async (opts: CommonAuthOptions & RangeOpts & { compare?: boolean }) => {
      try {
        const { from, to } = resolveRange(opts);
        await runWithClient(opts, async (client) => {
          const result = await fetchAllOrders(client, from, to);
          const metrics = computeOrdersSummary(result.items);
          let comparison;
          let priorTruncated = false;
          if (opts.compare !== false) {
            const prior = priorPeriodIso(from, to);
            const priorResult = await fetchAllOrders(client, prior.from, prior.to);
            comparison = computePriorComparison(metrics, priorResult.items, from, to);
            priorTruncated = priorResult.truncated;
          }
          process.stdout.write(JSON.stringify({
            period: { from, to },
            ...metrics,
            ...(comparison ? { comparison } : {}),
            _meta: {
              generated_at: nowIso(),
              orders_fetched: result.items.length,
              truncated: result.truncated || priorTruncated,
              ...(result.truncationReason ? { truncation_reason: result.truncationReason } : {}),
              ...(priorTruncated ? { prior_period_truncated: true } : {}),
            },
          }, null, 2) + '\n');
        });
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });

  // ===== top-products =====
  const topProductsCmd = withAuthFlags(new Command('top-products'))
    .description('Top N products by revenue with quantity sold + orders count')
    .option('--range <r>', 'preset range', '30d')
    .option('--date-from <iso>', 'override range — start')
    .option('--date-to <iso>', 'override range — end')
    .option('--tz <iana>', 'IANA timezone for today/yesterday')
    .option('--top <n>', 'top N (default: 10)', (v) => Number.parseInt(v, 10), 10)
    .option('--group-by <m>', 'group by "product" or "variant"', 'product')
    .option('--include-cancelled', 'include cancelled orders (default: exclude)', false)
    .action(async (opts: CommonAuthOptions & RangeOpts & { top: number; groupBy: string; includeCancelled: boolean }) => {
      try {
        const { from, to } = resolveRange(opts);
        await runWithClient(opts, async (client) => {
          const result = await fetchAllOrders(client, from, to);
          const rows = computeTopProducts(result.items, {
            topN: opts.top,
            groupBy: opts.groupBy === 'variant' ? 'variant' : 'product',
            excludeCancelled: !opts.includeCancelled,
          });
          process.stdout.write(JSON.stringify({
            period: { from, to },
            top_n: opts.top,
            group_by: opts.groupBy,
            rows,
            _meta: {
              generated_at: nowIso(),
              orders_fetched: result.items.length,
              truncated: result.truncated,
              ...(result.truncationReason ? { truncation_reason: result.truncationReason } : {}),
            },
          }, null, 2) + '\n');
        });
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });

  // ===== customer-segments (RFM) =====
  const segmentsCmd = withAuthFlags(new Command('customer-segments'))
    .description('RFM 8-segment classification with action suggestions per segment')
    .option('--min-orders <n>', 'minimum orders count to include customer (default: 0)', (v) => Number.parseInt(v, 10), 0)
    .option('--include-records', 'include per-customer records (large output)', false)
    .action(async (opts: CommonAuthOptions & { minOrders: number; includeRecords: boolean }) => {
      try {
        await runWithClient(opts, async (client) => {
          const customers: Customer[] = [];
          let truncated = false;
          let truncationReason: 'max_records' | 'max_pages' | undefined;
          for await (const c of paginateItems<Customer>(
            async (params) => listCustomers(client, params),
            { fields: CUSTOMERS_FIELDS, limit: 50 },
            {
              onProgress: (e) => {
                process.stderr.write(JSON.stringify(e) + '\n');
                if (e.event === 'truncated') {
                  truncated = true;
                  if (e.reason === 'max_records' || e.reason === 'max_pages') {
                    truncationReason = e.reason;
                  }
                }
              },
              maxRecords: 50_000,
            },
          )) {
            customers.push(c);
          }

          const { records, summary } = computeRfm(customers, { minOrders: opts.minOrders });

          process.stdout.write(JSON.stringify({
            generated_at: nowIso(),
            customers_fetched: customers.length,
            min_orders: opts.minOrders,
            summary,
            ...(opts.includeRecords ? { records } : { records_count: records.length }),
            _meta: {
              truncated,
              ...(truncationReason ? { truncation_reason: truncationReason } : {}),
            },
          }, null, 2) + '\n');
        });
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });

  smart.addCommand(summaryCmd);
  smart.addCommand(topProductsCmd);
  smart.addCommand(segmentsCmd);
  return smart;
}
