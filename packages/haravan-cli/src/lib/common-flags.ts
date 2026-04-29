import { Command } from 'commander';

export function withAuthFlags(cmd: Command): Command {
  return cmd
    .option('-t, --access-token <token>', 'access token (overrides env/keyring/config)')
    .option('-s, --shop <domain>', 'shop domain (overrides config)')
    .option('-p, --profile <name>', 'profile name to use (default: current_profile from config)');
}

export function withListFlags(cmd: Command): Command {
  return cmd
    .option('--page <n>', 'page number (default: 1)', parseIntFlag)
    .option('--limit <n>', 'results per page (default 50, max 250)', parseIntFlag)
    .option('--since-id <id>', 'return results after this ID', parseIntFlag)
    .option('--fields <list>', 'comma-separated fields to include in response (Haravan-side projection)')
    .option('--created-at-min <iso>', 'created after (ISO 8601)')
    .option('--created-at-max <iso>', 'created before (ISO 8601)')
    .option('--updated-at-min <iso>', 'updated after (ISO 8601)')
    .option('--updated-at-max <iso>', 'updated before (ISO 8601)');
}

function parseIntFlag(value: string): number {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) {
    throw new Error(`invalid number: "${value}"`);
  }
  return n;
}

export function pickListParams<T extends Record<string, unknown>>(opts: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const key of [
    'page',
    'limit',
    'sinceId',
    'fields',
    'createdAtMin',
    'createdAtMax',
    'updatedAtMin',
    'updatedAtMax',
  ]) {
    if (opts[key] !== undefined && opts[key] !== null) {
      out[snakeToCamelSafe(key)] = opts[key];
    }
  }
  return out as Partial<T>;
}

function snakeToCamelSafe(key: string): string {
  return key
    .replace(/([A-Z])/g, '_$1')
    .toLowerCase()
    .replace(/^_/, '');
}

export interface ListFlagValues {
  page?: number;
  limit?: number;
  sinceId?: number;
  fields?: string;
  createdAtMin?: string;
  createdAtMax?: string;
  updatedAtMin?: string;
  updatedAtMax?: string;
}

export function flagsToListParams(opts: ListFlagValues): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (opts.page !== undefined) out['page'] = opts.page;
  if (opts.limit !== undefined) out['limit'] = opts.limit;
  if (opts.sinceId !== undefined) out['since_id'] = opts.sinceId;
  if (opts.fields !== undefined) out['fields'] = opts.fields;
  if (opts.createdAtMin !== undefined) out['created_at_min'] = opts.createdAtMin;
  if (opts.createdAtMax !== undefined) out['created_at_max'] = opts.createdAtMax;
  if (opts.updatedAtMin !== undefined) out['updated_at_min'] = opts.updatedAtMin;
  if (opts.updatedAtMax !== undefined) out['updated_at_max'] = opts.updatedAtMax;
  return out;
}
