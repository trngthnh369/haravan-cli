import { Command } from 'commander';
import { listOrders, getOrder, countOrders } from '@trngthnh369/haravan-api-client';
import { runWithClient, handleCommandError, type CommonAuthOptions } from '../../lib/run-with-client.js';
import { withAuthFlags, withListFlags, flagsToListParams, type ListFlagValues } from '../../lib/common-flags.js';
import { pluckFields } from '../../lib/output-fields.js';
import { ExitCode } from '../../lib/exit-codes.js';

interface OrdersListOpts extends CommonAuthOptions, ListFlagValues {
  status?: string;
  financialStatus?: string;
  fulfillmentStatus?: string;
  outputFields?: string;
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

  const listCmd = withListFlags(withAuthFlags(new Command('list')))
    .description('List orders')
    .option('--status <s>', 'order status: open, closed, cancelled, any')
    .option('--financial-status <s>', 'financial status: pending, paid, partially_paid, refunded, ...')
    .option('--fulfillment-status <s>', 'fulfillment status: fulfilled, partial, unshipped, any')
    .option('--output-fields <list>', 'CLI-side field selection (post-fetch pluck)')
    .action(async (opts: OrdersListOpts) => {
      try {
        const data = await runWithClient(opts, async (client) => {
          const params: Record<string, unknown> = {
            ...flagsToListParams(opts),
            ...(opts.status ? { status: opts.status } : {}),
            ...(opts.financialStatus ? { financial_status: opts.financialStatus } : {}),
            ...(opts.fulfillmentStatus ? { fulfillment_status: opts.fulfillmentStatus } : {}),
          };
          const res = await listOrders(client, params);
          return res.data;
        });
        process.stdout.write(JSON.stringify(pluckFields(data, opts.outputFields), null, 2) + '\n');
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
  return orders;
}
