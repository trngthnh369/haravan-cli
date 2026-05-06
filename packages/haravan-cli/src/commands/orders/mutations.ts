import { Command } from 'commander';
import {
  confirmOrder,
  closeOrder,
  openOrder,
  cancelOrder,
  updateOrder,
  type OrderCancelReason,
} from '@trngthnh369/haravan-api-client';
import { runWithClient, handleCommandError, type CommonAuthOptions } from '../../lib/run-with-client.js';
import { withAuthFlags } from '../../lib/common-flags.js';
import { emitDryRun } from '../../lib/dry-run.js';
import { ExitCode } from '../../lib/exit-codes.js';

export function buildOrderConfirmCommand(): Command {
  return withAuthFlags(new Command('confirm'))
    .description('Confirm an order (transitions pending → confirmed)')
    .argument('<id>', 'order ID', (v: string) => Number.parseInt(v, 10))
    .option('--dry-run', 'preview request without calling API', false)
    .action(async (id: number, opts: CommonAuthOptions & { dryRun: boolean }) => {
      try {
        if (opts.dryRun) {
          emitDryRun({ dry_run: true, method: 'POST', path: `/com/orders/${id}/confirm.json` });
          process.exit(ExitCode.OK);
        }
        const data = await runWithClient(opts, async (client) => {
          const res = await confirmOrder(client, id);
          return res.data;
        });
        process.stdout.write(JSON.stringify(data, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });
}

export function buildOrderCloseCommand(): Command {
  return withAuthFlags(new Command('close'))
    .description('Close an order (mark as completed)')
    .argument('<id>', 'order ID', (v: string) => Number.parseInt(v, 10))
    .option('--dry-run', 'preview request without calling API', false)
    .action(async (id: number, opts: CommonAuthOptions & { dryRun: boolean }) => {
      try {
        if (opts.dryRun) {
          emitDryRun({ dry_run: true, method: 'POST', path: `/com/orders/${id}/close.json` });
          process.exit(ExitCode.OK);
        }
        const data = await runWithClient(opts, async (client) => {
          const res = await closeOrder(client, id);
          return res.data;
        });
        process.stdout.write(JSON.stringify(data, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });
}

export function buildOrderOpenCommand(): Command {
  return withAuthFlags(new Command('open'))
    .description('Reopen a closed order')
    .argument('<id>', 'order ID', (v: string) => Number.parseInt(v, 10))
    .option('--dry-run', 'preview request without calling API', false)
    .action(async (id: number, opts: CommonAuthOptions & { dryRun: boolean }) => {
      try {
        if (opts.dryRun) {
          emitDryRun({ dry_run: true, method: 'POST', path: `/com/orders/${id}/open.json` });
          process.exit(ExitCode.OK);
        }
        const data = await runWithClient(opts, async (client) => {
          const res = await openOrder(client, id);
          return res.data;
        });
        process.stdout.write(JSON.stringify(data, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });
}

export function buildOrderCancelCommand(): Command {
  return withAuthFlags(new Command('cancel'))
    .description('Cancel an order. Use --reason to specify cause.')
    .argument('<id>', 'order ID', (v: string) => Number.parseInt(v, 10))
    .option('--reason <r>', 'cancel reason: customer | fraud | inventory | declined | other', 'other')
    .option('--restock', 'restock cancelled items', false)
    .option('--email', 'send notification email to customer', false)
    .option('--dry-run', 'preview request without calling API', false)
    .action(async (id: number, opts: CommonAuthOptions & { reason: string; restock: boolean; email: boolean; dryRun: boolean }) => {
      try {
        const validReasons = ['customer', 'fraud', 'inventory', 'declined', 'other'] as const;
        if (!(validReasons as readonly string[]).includes(opts.reason)) {
          process.stderr.write(JSON.stringify({
            event: 'error',
            level: 'error',
            code: 'E_INVALID_REASON',
            message: `Invalid --reason "${opts.reason}". Valid: ${validReasons.join(', ')}`,
          }) + '\n');
          process.exit(ExitCode.INPUT_ERROR);
        }
        const body = {
          reason: opts.reason as OrderCancelReason,
          restock: opts.restock,
          email: opts.email,
        };
        if (opts.dryRun) {
          emitDryRun({ dry_run: true, method: 'POST', path: `/com/orders/${id}/cancel.json`, body });
          process.exit(ExitCode.OK);
        }
        const data = await runWithClient(opts, async (client) => {
          const res = await cancelOrder(client, id, body);
          return res.data;
        });
        process.stdout.write(JSON.stringify(data, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });
}

export function buildOrderUpdateCommand(): Command {
  return withAuthFlags(new Command('update'))
    .description('Update order fields (note, tags, email, phone, note_attributes)')
    .argument('<id>', 'order ID', (v: string) => Number.parseInt(v, 10))
    .option('--note <text>', 'set order note')
    .option('--tags <csv>', 'set comma-separated tags (replaces existing)')
    .option('--email <email>', 'update customer email')
    .option('--phone <phone>', 'update customer phone')
    .option('--body-json <json>', 'raw JSON body (escape hatch for advanced fields)')
    .option('--dry-run', 'preview request without calling API', false)
    .action(async (id: number, opts: CommonAuthOptions & { note?: string; tags?: string; email?: string; phone?: string; bodyJson?: string; dryRun: boolean }) => {
      try {
        let body: Record<string, unknown> = {};
        if (opts.bodyJson) {
          try { body = JSON.parse(opts.bodyJson); } catch (err) {
            process.stderr.write(JSON.stringify({
              event: 'error', level: 'error', code: 'E_INVALID_JSON',
              message: `--body-json is not valid JSON: ${(err as Error).message}`,
            }) + '\n');
            process.exit(ExitCode.INPUT_ERROR);
          }
        } else {
          if (opts.note !== undefined) body['note'] = opts.note;
          if (opts.tags !== undefined) body['tags'] = opts.tags;
          if (opts.email !== undefined) body['email'] = opts.email;
          if (opts.phone !== undefined) body['phone'] = opts.phone;
        }
        if (Object.keys(body).length === 0) {
          process.stderr.write(JSON.stringify({
            event: 'error', level: 'error', code: 'E_NO_UPDATE_FIELDS',
            message: 'No fields to update. Use --note/--tags/--email/--phone or --body-json.',
          }) + '\n');
          process.exit(ExitCode.INPUT_ERROR);
        }

        if (opts.dryRun) {
          emitDryRun({ dry_run: true, method: 'PUT', path: `/com/orders/${id}.json`, body: { order: body } });
          process.exit(ExitCode.OK);
        }
        const data = await runWithClient(opts, async (client) => {
          const res = await updateOrder(client, id, body);
          return res.data;
        });
        process.stdout.write(JSON.stringify(data, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });
}
