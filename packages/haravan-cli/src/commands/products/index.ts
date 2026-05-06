import { Command } from 'commander';
import {
  listProducts,
  getProduct,
  countProducts,
  listVariants,
  getVariant,
  countVariants,
  paginateItems,
} from '@trngthnh369/haravan-api-client';
import { runWithClient, handleCommandError, type CommonAuthOptions } from '../../lib/run-with-client.js';
import { withAuthFlags, withListFlags, withOutputFlags, flagsToListParams, type ListFlagValues, type OutputFlagValues } from '../../lib/common-flags.js';
import { formatAndWrite } from '../../output/format.js';
import { writeNdjsonLine } from '../../output/stream.js';
import { ExitCode } from '../../lib/exit-codes.js';
import { buildProductUpdateCommand } from './mutations.js';

interface ProductsListOpts extends CommonAuthOptions, ListFlagValues, OutputFlagValues {
  collectionId?: number;
  productType?: string;
  vendor?: string;
  handle?: string;
  publishedStatus?: string;
}

export function buildProductsCommand(): Command {
  const products = new Command('products').description('Manage Haravan products');

  const listCmd = withOutputFlags(withListFlags(withAuthFlags(new Command('list'))))
    .description('List products (supports --all auto-pagination + --stream NDJSON + --jq + --template)')
    .option('--collection-id <n>', 'filter by collection', (v) => Number.parseInt(v, 10))
    .option('--product-type <t>', 'filter by product type')
    .option('--vendor <v>', 'filter by vendor')
    .option('--handle <h>', 'filter by handle (URL slug)')
    .option('--published-status <s>', 'published, unpublished, any')
    .action(async (opts: ProductsListOpts) => {
      try {
        await runWithClient(opts, async (client) => {
          const baseParams: Record<string, unknown> = {
            ...flagsToListParams(opts),
            ...(opts.collectionId !== undefined ? { collection_id: opts.collectionId } : {}),
            ...(opts.productType ? { product_type: opts.productType } : {}),
            ...(opts.vendor ? { vendor: opts.vendor } : {}),
            ...(opts.handle ? { handle: opts.handle } : {}),
            ...(opts.publishedStatus ? { published_status: opts.publishedStatus } : {}),
          };

          if (opts.all) {
            const collected: Array<{ id?: number }> = [];
            const useStream = opts.stream === true;
            const paginationOpts: Parameters<typeof paginateItems>[2] = {
              onProgress: (e) => process.stderr.write(JSON.stringify(e) + '\n'),
            };
            if (opts.maxRecords !== undefined) paginationOpts.maxRecords = opts.maxRecords;
            if (opts.maxPages !== undefined) paginationOpts.maxPages = opts.maxPages;

            for await (const item of paginateItems<{ id?: number }>(
              async (p) => listProducts(client, p),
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
            const res = await listProducts(client, baseParams);
            await formatAndWrite(res.data, opts);
          }
        });
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });

  const getCmd = withAuthFlags(new Command('get'))
    .description('Get a single product by ID')
    .argument('<id>', 'product ID', (v: string) => Number.parseInt(v, 10))
    .option('--fields <list>', 'comma-separated fields')
    .action(async (id: number, opts: CommonAuthOptions & { fields?: string }) => {
      try {
        const data = await runWithClient(opts, async (client) => {
          const params: { fields?: string } = {};
          if (opts.fields) params.fields = opts.fields;
          const res = await getProduct(client, id, params);
          return res.data;
        });
        process.stdout.write(JSON.stringify(data, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });

  const countCmd = withAuthFlags(new Command('count'))
    .description('Count products')
    .option('--vendor <v>', 'filter by vendor')
    .option('--product-type <t>', 'filter by product type')
    .option('--published-status <s>', 'published, unpublished, any')
    .action(async (opts: CommonAuthOptions & { vendor?: string; productType?: string; publishedStatus?: string }) => {
      try {
        const count = await runWithClient(opts, async (client) => {
          const params: Record<string, unknown> = {};
          if (opts.vendor) params['vendor'] = opts.vendor;
          if (opts.productType) params['product_type'] = opts.productType;
          if (opts.publishedStatus) params['published_status'] = opts.publishedStatus;
          const res = await countProducts(client, params);
          return res.data;
        });
        process.stdout.write(JSON.stringify({ count }, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });

  // variants sub-topic
  const variants = new Command('variants').description('Product variants');

  const variantsListCmd = withAuthFlags(new Command('list'))
    .description('List variants of a product')
    .requiredOption('--product-id <id>', 'product ID', (v) => Number.parseInt(v, 10))
    .option('--limit <n>', 'results per page', (v) => Number.parseInt(v, 10))
    .option('--page <n>', 'page', (v) => Number.parseInt(v, 10))
    .option('--fields <list>', 'comma-separated fields')
    .action(async (opts: CommonAuthOptions & { productId: number; limit?: number; page?: number; fields?: string }) => {
      try {
        const data = await runWithClient(opts, async (client) => {
          const params: { page?: number; limit?: number; fields?: string } = {};
          if (opts.page !== undefined) params.page = opts.page;
          if (opts.limit !== undefined) params.limit = opts.limit;
          if (opts.fields) params.fields = opts.fields;
          const res = await listVariants(client, opts.productId, params);
          return res.data;
        });
        process.stdout.write(JSON.stringify(data, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });

  const variantsGetCmd = withAuthFlags(new Command('get'))
    .description('Get a single variant by ID')
    .argument('<id>', 'variant ID', (v: string) => Number.parseInt(v, 10))
    .option('--fields <list>', 'comma-separated fields')
    .action(async (id: number, opts: CommonAuthOptions & { fields?: string }) => {
      try {
        const data = await runWithClient(opts, async (client) => {
          const params: { fields?: string } = {};
          if (opts.fields) params.fields = opts.fields;
          const res = await getVariant(client, id, params);
          return res.data;
        });
        process.stdout.write(JSON.stringify(data, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });

  const variantsCountCmd = withAuthFlags(new Command('count'))
    .description('Count variants of a product')
    .requiredOption('--product-id <id>', 'product ID', (v) => Number.parseInt(v, 10))
    .action(async (opts: CommonAuthOptions & { productId: number }) => {
      try {
        const count = await runWithClient(opts, async (client) => {
          const res = await countVariants(client, opts.productId);
          return res.data;
        });
        process.stdout.write(JSON.stringify({ count }, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });

  variants.addCommand(variantsListCmd);
  variants.addCommand(variantsGetCmd);
  variants.addCommand(variantsCountCmd);

  products.addCommand(listCmd);
  products.addCommand(getCmd);
  products.addCommand(countCmd);
  products.addCommand(variants);
  products.addCommand(buildProductUpdateCommand());
  return products;
}
