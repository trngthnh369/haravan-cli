import { Command } from 'commander';
import { HaravanClient, getShop } from '@trngthnh369/haravan-api-client';
import { resolveAuth, AuthResolutionError } from '../../auth/resolver.js';
import { emitErrorEnvelope } from '../../lib/error-envelope.js';
import { ExitCode } from '../../lib/exit-codes.js';

export function buildShopGetCommand(): Command {
  return new Command('get')
    .description('Get current shop information')
    .option('-t, --access-token <token>', 'access token (overrides keyring)')
    .option('-s, --shop <domain>', 'shop domain (overrides config)')
    .option('-p, --profile <name>', 'profile name to use')
    .option('--json', 'output as JSON (default)', true)
    .action(async (opts: { accessToken?: string; shop?: string; profile?: string }) => {
      try {
        const auth = await resolveAuth({
          flagToken: opts.accessToken,
          flagShop: opts.shop,
          flagProfile: opts.profile,
        });

        if (opts.accessToken) {
          process.stderr.write(JSON.stringify({
            event: 'warn',
            level: 'warn',
            code: 'W_TOKEN_VIA_FLAG',
            message: 'Passing --access-token via flag exposes token in process list. Prefer HARAVAN_ACCESS_TOKEN env or keyring (haravan auth login).',
            timestamp: new Date().toISOString(),
          }) + '\n');
        }

        const client = new HaravanClient({
          shopDomain: auth.shopDomain,
          accessToken: auth.accessToken,
        });

        const res = await getShop(client);
        process.stdout.write(JSON.stringify(res.data, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err: unknown) {
        if (err instanceof AuthResolutionError) {
          emitErrorEnvelope('E_AUTH_NOT_RESOLVED', err.message, { hint: err.hint });
          process.exit(ExitCode.AUTH_ERROR);
          return;
        }
        const e = err as { status?: number; isAuthError?: boolean; message?: string; code?: string };
        if (e.code === 'ECONNRESET' || e.code === 'ETIMEDOUT' || e.code === 'ENOTFOUND') {
          emitErrorEnvelope('E_NETWORK', e.message ?? 'network error', { code: e.code });
          process.exit(ExitCode.NETWORK_ERROR);
          return;
        }
        if (e.status === 401 || e.status === 403 || e.isAuthError) {
          emitErrorEnvelope('E_HARAVAN_AUTH', e.message ?? 'authentication failed');
          process.exit(ExitCode.AUTH_ERROR);
          return;
        }
        emitErrorEnvelope('E_HARAVAN_API', e.message ?? 'shop get failed', { status: e.status });
        process.exit(e.status && e.status >= 500 ? ExitCode.INTERNAL : ExitCode.API_ERROR);
      }
    });
}
