import { Command } from 'commander';
import { adjustInventory, type InventoryAdjustReason } from '@trngthnh369/haravan-api-client';
import { runWithClient, handleCommandError, type CommonAuthOptions } from '../../lib/run-with-client.js';
import { withAuthFlags } from '../../lib/common-flags.js';
import { emitDryRun } from '../../lib/dry-run.js';
import { ExitCode } from '../../lib/exit-codes.js';

export function buildInventoryAdjustCommand(): Command {
  return withAuthFlags(new Command('adjust'))
    .description('Adjust inventory quantity for a variant at a location (pass --line-items JSON or single --product-id/--variant-id/--quantity)')
    .requiredOption('--location-id <id>', 'location ID', (v) => Number.parseInt(v, 10))
    .option('--type <t>', '"adjust" (add/subtract) or "set" (replace)', 'adjust')
    .option('--reason <r>', 'reason: newproduct | returned | productionofgoods | damaged | shrinkage | promotion | transfer')
    .option('--note <text>', 'adjustment note')
    .option('--tags <csv>', 'comma-separated tags')
    .option('--product-id <id>', 'single line item: product ID', (v) => Number.parseInt(v, 10))
    .option('--variant-id <id>', 'single line item: variant ID', (v) => Number.parseInt(v, 10))
    .option('--quantity <n>', 'single line item: quantity (positive add, negative subtract for adjust mode)', (v) => Number.parseInt(v, 10))
    .option('--line-items <json>', 'JSON array of {product_id, product_variant_id, quantity} (max 200 items)')
    .option('--dry-run', 'preview request without calling API', false)
    .action(async (opts: CommonAuthOptions & {
      locationId: number; type: string; reason?: string; note?: string; tags?: string;
      productId?: number; variantId?: number; quantity?: number; lineItems?: string; dryRun: boolean;
    }) => {
      try {
        let lineItems: Array<{ product_id: number; product_variant_id: number; quantity: number }>;
        if (opts.lineItems) {
          try {
            const parsed = JSON.parse(opts.lineItems);
            if (!Array.isArray(parsed)) throw new Error('--line-items must be JSON array');
            lineItems = parsed;
          } catch (err) {
            process.stderr.write(JSON.stringify({ event: 'error', level: 'error', code: 'E_INVALID_JSON', message: `--line-items: ${(err as Error).message}` }) + '\n');
            process.exit(ExitCode.INPUT_ERROR);
            return;
          }
        } else {
          if (opts.productId === undefined || opts.variantId === undefined || opts.quantity === undefined) {
            process.stderr.write(JSON.stringify({
              event: 'error', level: 'error', code: 'E_MISSING_FIELDS',
              message: 'Provide either --line-items <json> OR all of --product-id/--variant-id/--quantity',
            }) + '\n');
            process.exit(ExitCode.INPUT_ERROR);
            return;
          }
          lineItems = [{ product_id: opts.productId, product_variant_id: opts.variantId, quantity: opts.quantity }];
        }

        if (opts.type !== 'adjust' && opts.type !== 'set') {
          process.stderr.write(JSON.stringify({ event: 'error', level: 'error', code: 'E_INVALID_TYPE', message: '--type must be "adjust" or "set"' }) + '\n');
          process.exit(ExitCode.INPUT_ERROR);
        }

        const body = {
          location_id: opts.locationId,
          type: opts.type as 'adjust' | 'set',
          ...(opts.reason ? { reason: opts.reason as InventoryAdjustReason } : {}),
          ...(opts.note ? { note: opts.note } : {}),
          ...(opts.tags ? { tags: opts.tags } : {}),
          line_items: lineItems,
        };

        if (opts.dryRun) {
          emitDryRun({ dry_run: true, method: 'POST', path: '/com/inventories/adjustorset.json', body });
          process.exit(ExitCode.OK);
        }
        const data = await runWithClient(opts, async (client) => {
          const res = await adjustInventory(client, body);
          return res.data;
        });
        process.stdout.write(JSON.stringify(data, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });
}
