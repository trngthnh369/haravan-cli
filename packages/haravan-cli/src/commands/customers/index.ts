import { Command } from 'commander';
import {
  listCustomers,
  searchCustomers,
  countCustomers,
  getCustomer,
  listCustomerAddresses,
  getCustomerAddress,
  listCustomerGroups,
  paginateItems,
} from '@trngthnh369/haravan-api-client';
import { runWithClient, handleCommandError, type CommonAuthOptions } from '../../lib/run-with-client.js';
import { withAuthFlags, withListFlags, withOutputFlags, flagsToListParams, type ListFlagValues, type OutputFlagValues } from '../../lib/common-flags.js';
import { formatAndWrite } from '../../output/format.js';
import { writeNdjsonLine } from '../../output/stream.js';
import { ExitCode } from '../../lib/exit-codes.js';
import { buildCustomerUpdateCommand } from './mutations.js';

export function buildCustomersCommand(): Command {
  const customers = new Command('customers').description('Manage Haravan customers');

  const listCmd = withOutputFlags(withListFlags(withAuthFlags(new Command('list'))))
    .description('List customers (supports --all auto-pagination + --stream NDJSON + --jq + --template)')
    .action(async (opts: CommonAuthOptions & ListFlagValues & OutputFlagValues) => {
      try {
        await runWithClient(opts, async (client) => {
          const baseParams = flagsToListParams(opts);
          if (opts.all) {
            const collected: Array<{ id?: number }> = [];
            const useStream = opts.stream === true;
            const paginationOpts: Parameters<typeof paginateItems>[2] = {
              onProgress: (e) => process.stderr.write(JSON.stringify(e) + '\n'),
            };
            if (opts.maxRecords !== undefined) paginationOpts.maxRecords = opts.maxRecords;
            if (opts.maxPages !== undefined) paginationOpts.maxPages = opts.maxPages;

            for await (const item of paginateItems<{ id?: number }>(
              async (p) => listCustomers(client, p),
              baseParams,
              paginationOpts,
            )) {
              if (useStream && !opts.outputFields && !opts.jq && !opts.template) {
                writeNdjsonLine(item);
              } else {
                collected.push(item);
              }
            }
            if (!useStream || opts.outputFields || opts.jq || opts.template) {
              await formatAndWrite(collected, opts);
            }
          } else {
            const res = await listCustomers(client, baseParams);
            await formatAndWrite(res.data, opts);
          }
        });
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });

  const searchCmd = withAuthFlags(new Command('search'))
    .description('Search customers by query string (email, phone, name)')
    .requiredOption('-q, --query <q>', 'search query')
    .option('--limit <n>', 'results per page', (v) => Number.parseInt(v, 10))
    .option('--page <n>', 'page', (v) => Number.parseInt(v, 10))
    .option('--fields <list>', 'comma-separated fields')
    .action(async (opts: CommonAuthOptions & { query: string; limit?: number; page?: number; fields?: string }) => {
      try {
        const data = await runWithClient(opts, async (client) => {
          const params: { page?: number; limit?: number; fields?: string } = {};
          if (opts.page !== undefined) params.page = opts.page;
          if (opts.limit !== undefined) params.limit = opts.limit;
          if (opts.fields) params.fields = opts.fields;
          const res = await searchCustomers(client, opts.query, params);
          return res.data;
        });
        process.stdout.write(JSON.stringify(data, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });

  const getCmd = withAuthFlags(new Command('get'))
    .description('Get a single customer by ID')
    .argument('<id>', 'customer ID', (v: string) => Number.parseInt(v, 10))
    .option('--fields <list>', 'comma-separated fields')
    .action(async (id: number, opts: CommonAuthOptions & { fields?: string }) => {
      try {
        const data = await runWithClient(opts, async (client) => {
          const params: { fields?: string } = {};
          if (opts.fields) params.fields = opts.fields;
          const res = await getCustomer(client, id, params);
          return res.data;
        });
        process.stdout.write(JSON.stringify(data, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });

  const countCmd = withAuthFlags(new Command('count'))
    .description('Count customers')
    .option('--created-at-min <iso>', 'created after')
    .option('--created-at-max <iso>', 'created before')
    .option('--updated-at-min <iso>', 'updated after')
    .option('--updated-at-max <iso>', 'updated before')
    .action(async (opts: CommonAuthOptions & { createdAtMin?: string; createdAtMax?: string; updatedAtMin?: string; updatedAtMax?: string }) => {
      try {
        const count = await runWithClient(opts, async (client) => {
          const params: Record<string, unknown> = {};
          if (opts.createdAtMin) params['created_at_min'] = opts.createdAtMin;
          if (opts.createdAtMax) params['created_at_max'] = opts.createdAtMax;
          if (opts.updatedAtMin) params['updated_at_min'] = opts.updatedAtMin;
          if (opts.updatedAtMax) params['updated_at_max'] = opts.updatedAtMax;
          const res = await countCustomers(client, params);
          return res.data;
        });
        process.stdout.write(JSON.stringify({ count }, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });

  const groupsCmd = withAuthFlags(new Command('groups'))
    .description('List customer groups')
    .action(async (opts: CommonAuthOptions) => {
      try {
        const data = await runWithClient(opts, async (client) => {
          const res = await listCustomerGroups(client);
          return res.data;
        });
        process.stdout.write(JSON.stringify(data, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });

  // addresses sub-topic
  const addresses = new Command('addresses').description('Customer addresses');

  const addrListCmd = withAuthFlags(new Command('list'))
    .description('List addresses of a customer')
    .requiredOption('--customer-id <id>', 'customer ID', (v) => Number.parseInt(v, 10))
    .action(async (opts: CommonAuthOptions & { customerId: number }) => {
      try {
        const data = await runWithClient(opts, async (client) => {
          const res = await listCustomerAddresses(client, opts.customerId);
          return res.data;
        });
        process.stdout.write(JSON.stringify(data, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });

  const addrGetCmd = withAuthFlags(new Command('get'))
    .description('Get a single customer address')
    .requiredOption('--customer-id <id>', 'customer ID', (v) => Number.parseInt(v, 10))
    .argument('<addressId>', 'address ID', (v: string) => Number.parseInt(v, 10))
    .action(async (addressId: number, opts: CommonAuthOptions & { customerId: number }) => {
      try {
        const data = await runWithClient(opts, async (client) => {
          const res = await getCustomerAddress(client, opts.customerId, addressId);
          return res.data;
        });
        process.stdout.write(JSON.stringify(data, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });

  addresses.addCommand(addrListCmd);
  addresses.addCommand(addrGetCmd);

  customers.addCommand(listCmd);
  customers.addCommand(searchCmd);
  customers.addCommand(getCmd);
  customers.addCommand(countCmd);
  customers.addCommand(groupsCmd);
  customers.addCommand(addresses);
  customers.addCommand(buildCustomerUpdateCommand());
  return customers;
}
