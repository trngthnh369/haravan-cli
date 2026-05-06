import { Command } from 'commander';
import { updateCustomer } from '@trngthnh369/haravan-api-client';
import { runWithClient, handleCommandError, type CommonAuthOptions } from '../../lib/run-with-client.js';
import { withAuthFlags } from '../../lib/common-flags.js';
import { emitDryRun } from '../../lib/dry-run.js';
import { ExitCode } from '../../lib/exit-codes.js';

export function buildCustomerUpdateCommand(): Command {
  return withAuthFlags(new Command('update'))
    .description('Update customer fields (email, phone, name, note, tags, accepts_marketing)')
    .argument('<id>', 'customer ID', (v: string) => Number.parseInt(v, 10))
    .option('--email <email>', 'email address')
    .option('--phone <phone>', 'phone number')
    .option('--first-name <name>', 'first name')
    .option('--last-name <name>', 'last name')
    .option('--note <text>', 'customer note')
    .option('--tags <csv>', 'comma-separated tags (replaces existing)')
    .option('--accepts-marketing <bool>', 'marketing consent (true/false)')
    .option('--body-json <json>', 'raw JSON body (escape hatch)')
    .option('--dry-run', 'preview request without calling API', false)
    .action(async (id: number, opts: CommonAuthOptions & {
      email?: string; phone?: string; firstName?: string; lastName?: string; note?: string;
      tags?: string; acceptsMarketing?: string; bodyJson?: string; dryRun: boolean;
    }) => {
      try {
        let body: Record<string, unknown> = {};
        if (opts.bodyJson) {
          try { body = JSON.parse(opts.bodyJson); } catch (err) {
            process.stderr.write(JSON.stringify({ event: 'error', level: 'error', code: 'E_INVALID_JSON', message: (err as Error).message }) + '\n');
            process.exit(ExitCode.INPUT_ERROR);
          }
        } else {
          if (opts.email !== undefined) body['email'] = opts.email;
          if (opts.phone !== undefined) body['phone'] = opts.phone;
          if (opts.firstName !== undefined) body['first_name'] = opts.firstName;
          if (opts.lastName !== undefined) body['last_name'] = opts.lastName;
          if (opts.note !== undefined) body['note'] = opts.note;
          if (opts.tags !== undefined) body['tags'] = opts.tags;
          if (opts.acceptsMarketing !== undefined) body['accepts_marketing'] = opts.acceptsMarketing === 'true';
        }
        if (Object.keys(body).length === 0) {
          process.stderr.write(JSON.stringify({ event: 'error', level: 'error', code: 'E_NO_UPDATE_FIELDS', message: 'No fields to update.' }) + '\n');
          process.exit(ExitCode.INPUT_ERROR);
        }

        if (opts.dryRun) {
          emitDryRun({ dry_run: true, method: 'PUT', path: `/com/customers/${id}.json`, body: { customer: body } });
          process.exit(ExitCode.OK);
        }
        const data = await runWithClient(opts, async (client) => {
          const res = await updateCustomer(client, id, body);
          return res.data;
        });
        process.stdout.write(JSON.stringify(data, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });
}
