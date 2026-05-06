import { Command } from 'commander';
import { listOrders, getOrder, countOrders, paginateItems } from '@trngthnh369/haravan-api-client';
import { runWithClient, handleCommandError, type CommonAuthOptions } from '../../lib/run-with-client.js';
import { withAuthFlags, withListFlags, withOutputFlags, flagsToListParams, type ListFlagValues, type OutputFlagValues } from '../../lib/common-flags.js';
import { formatAndWrite } from '../../output/format.js';
import { writeNdjsonLine } from '../../output/stream.js';
import { ExitCode } from '../../lib/exit-codes.js';
import {
  buildOrderConfirmCommand,
  buildOrderCloseCommand,
  buildOrderOpenCommand,
  buildOrderCancelCommand,
  buildOrderUpdateCommand,
} from './mutations.js';

interface OrdersListOpts extends CommonAuthOptions, ListFlagValues, OutputFlagValues {
  status?: string;
  financialStatus?: string;
  fulfillmentStatus?: string;
}

interface OrderGetOpts extends CommonAuthOptions {
  fields?: string;
}

interface OrdersCountOpts extends CommonAuthOptions {
  status?: string;
  createdAtMin?: string;
  createdAtMax?: string;
  updatedAtMin?: string;
  updatedAtMax?: string;
}

export function buildOrdersCommand(): Command {
  const orders = new Command('orders').description('Manage Haravan orders');

  const listCmd = withOutputFlags(withListFlags(withAuthFlags(new Command('list'))))
    .description('List orders (supports --all auto-pagination + --stream NDJSON + --jq + --template)')
    .option('--status <s>', 'order status: open, closed, cancelled, any')
    .option('--financial-status <s>', 'financial status: pending, paid, partially_paid, refunded, ...')
    .option('--fulfillment-status <s>', 'fulfillment status: fulfilled, partial, unshipped, any')
    .action(async (opts: OrdersListOpts) => {
      try {
        await runWithClient(opts, async (client) => {
          const baseParams: Record<string, unknown> = {
            ...flagsToListParams(opts),
            ...(opts.status ? { status: opts.status } : {}),
            ...(opts.financialStatus ? { financial_status: opts.financialStatus } : {}),
            ...(opts.fulfillmentStatus ? { fulfillment_status: opts.fulfillmentStatus } : {}),
          };

          if (opts.all) {
            await streamPaginated(opts, async (params) => listOrders(client, params));
          } else {
            const res = await listOrders(client, baseParams);
            await formatAndWrite(res.data, opts);
          }
        });
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });

  const getCmd = withAuthFlags(new Command('get'))
    .description('Get a single order by ID')
    .argument('<id>', 'order ID', (v: string) => Number.parseInt(v, 10))
    .option('--fields <list>', 'comma-separated fields (Haravan-side projection)')
    .action(async (id: number, opts: OrderGetOpts) => {
      try {
        const data = await runWithClient(opts, async (client) => {
          const params: { fields?: string } = {};
          if (opts.fields) params.fields = opts.fields;
          const res = await getOrder(client, id, params);
          return res.data;
        });
        process.stdout.write(JSON.stringify(data, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });

  const countCmd = withAuthFlags(new Command('count'))
    .description('Count orders with optional filters')
    .option('--status <s>', 'order status filter')
    .option('--created-at-min <iso>', 'created after')
    .option('--created-at-max <iso>', 'created before')
    .option('--updated-at-min <iso>', 'updated after')
    .option('--updated-at-max <iso>', 'updated before')
    .action(async (opts: OrdersCountOpts) => {
      try {
        const count = await runWithClient(opts, async (client) => {
          const params: Record<string, unknown> = {};
          if (opts.status) params['status'] = opts.status;
          if (opts.createdAtMin) params['created_at_min'] = opts.createdAtMin;
          if (opts.createdAtMax) params['created_at_max'] = opts.createdAtMax;
          if (opts.updatedAtMin) params['updated_at_min'] = opts.updatedAtMin;
          if (opts.updatedAtMax) params['updated_at_max'] = opts.updatedAtMax;
          const res = await countOrders(client, params);
          return res.data;
        });
        process.stdout.write(JSON.stringify({ count }, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });

  orders.addCommand(listCmd);
  orders.addCommand(getCmd);
  orders.addCommand(countCmd);
  orders.addCommand(buildOrderConfirmCommand());
  orders.addCommand(buildOrderCloseCommand());
  orders.addCommand(buildOrderOpenCommand());
  orders.addCommand(buildOrderCancelCommand());
  orders.addCommand(buildOrderUpdateCommand());
  return orders;
}

async function streamPaginated<T extends { id?: number }>(
  opts: ListFlagValues & OutputFlagValues,
  fetcher: (params: Record<string, unknown>) => Promise<{ data: T[] }>,
): Promise<void> {
  const baseParams = flagsToListParams(opts);
  const collected: T[] = [];
  const useStream = opts.stream === true;

  const paginationOpts: Parameters<typeof paginateItems>[2] = {
    onProgress: (e) => process.stderr.write(JSON.stringify(e) + '\n'),
  };
  if (opts.maxRecords !== undefined) paginationOpts.maxRecords = opts.maxRecords;
  if (opts.maxPages !== undefined) paginationOpts.maxPages = opts.maxPages;

  for await (const item of paginateItems<T>(fetcher, baseParams, paginationOpts)) {
    if (useStream && !opts.outputFields && !opts.jq && !opts.template) {
      writeNdjsonLine(item);
    } else {
      collected.push(item);
    }
  }

  if (!useStream || opts.outputFields || opts.jq || opts.template) {
    await formatAndWrite(collected, opts);
  }
}
