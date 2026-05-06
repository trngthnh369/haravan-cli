import { Command } from 'commander';
import { updateProduct } from '@trngthnh369/haravan-api-client';
import { runWithClient, handleCommandError, type CommonAuthOptions } from '../../lib/run-with-client.js';
import { withAuthFlags } from '../../lib/common-flags.js';
import { emitDryRun } from '../../lib/dry-run.js';
import { ExitCode } from '../../lib/exit-codes.js';

export function buildProductUpdateCommand(): Command {
  return withAuthFlags(new Command('update'))
    .description('Update product fields (title, body_html, vendor, product_type, tags, published, handle)')
    .argument('<id>', 'product ID', (v: string) => Number.parseInt(v, 10))
    .option('--title <text>', 'product title')
    .option('--vendor <name>', 'vendor name')
    .option('--product-type <t>', 'product type')
    .option('--tags <csv>', 'comma-separated tags (replaces existing)')
    .option('--handle <h>', 'URL handle')
    .option('--published <bool>', 'published status (true/false)')
    .option('--body-html <html>', 'description HTML')
    .option('--body-json <json>', 'raw JSON body (escape hatch)')
    .option('--dry-run', 'preview request without calling API', false)
    .action(async (id: number, opts: CommonAuthOptions & {
      title?: string; vendor?: string; productType?: string; tags?: string;
      handle?: string; published?: string; bodyHtml?: string; bodyJson?: string; dryRun: boolean;
    }) => {
      try {
        let body: Record<string, unknown> = {};
        if (opts.bodyJson) {
          try { body = JSON.parse(opts.bodyJson); } catch (err) {
            process.stderr.write(JSON.stringify({ event: 'error', level: 'error', code: 'E_INVALID_JSON', message: (err as Error).message }) + '\n');
            process.exit(ExitCode.INPUT_ERROR);
          }
        } else {
          if (opts.title !== undefined) body['title'] = opts.title;
          if (opts.vendor !== undefined) body['vendor'] = opts.vendor;
          if (opts.productType !== undefined) body['product_type'] = opts.productType;
          if (opts.tags !== undefined) body['tags'] = opts.tags;
          if (opts.handle !== undefined) body['handle'] = opts.handle;
          if (opts.bodyHtml !== undefined) body['body_html'] = opts.bodyHtml;
          if (opts.published !== undefined) body['published'] = opts.published === 'true';
        }
        if (Object.keys(body).length === 0) {
          process.stderr.write(JSON.stringify({ event: 'error', level: 'error', code: 'E_NO_UPDATE_FIELDS', message: 'No fields to update.' }) + '\n');
          process.exit(ExitCode.INPUT_ERROR);
        }

        if (opts.dryRun) {
          emitDryRun({ dry_run: true, method: 'PUT', path: `/com/products/${id}.json`, body: { product: body } });
          process.exit(ExitCode.OK);
        }
        const data = await runWithClient(opts, async (client) => {
          const res = await updateProduct(client, id, body);
          return res.data;
        });
        process.stdout.write(JSON.stringify(data, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });
}
