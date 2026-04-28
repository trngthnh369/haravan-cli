import { Command } from 'commander';
import { HaravanClient } from '@trngthnh369/haravan-api-client';
import { getShop } from '@trngthnh369/haravan-api-client';
import { loadConfig, saveConfig, setProfile } from '../../config/loader.js';
import { setKeyringToken, isKeyringAvailable } from '../../auth/keyring.js';
import { emitErrorEnvelope, emitWarn } from '../../lib/error-envelope.js';
import { ExitCode } from '../../lib/exit-codes.js';

export function buildAuthLoginCommand(): Command {
  return new Command('login')
    .description('Authenticate with a Haravan shop using a private app token')
    .requiredOption('-t, --token <token>', 'Haravan private app access token')
    .requiredOption('-s, --shop <domain>', 'shop domain (e.g. yourshop.myharavan.com)')
    .option('-p, --profile <name>', 'profile name (defaults to subdomain of --shop)')
    .action(async (opts: { token: string; shop: string; profile?: string }) => {
      const profileName = opts.profile ?? opts.shop.split('.')[0] ?? 'default';

      const client = new HaravanClient({
        shopDomain: opts.shop,
        accessToken: opts.token,
      });

      try {
        const res = await getShop(client);
        const keyringOk = await isKeyringAvailable();

        if (keyringOk) {
          await setKeyringToken(profileName, opts.token);
        } else {
          emitWarn(
            'W_KEYRING_UNAVAILABLE',
            'OS keyring unavailable — token NOT saved. Use HARAVAN_ACCESS_TOKEN env var instead.',
          );
        }

        const cfg = await loadConfig();
        const updated = setProfile(cfg, profileName, {
          shop_domain: opts.shop,
          auth_method: 'private_app',
        });
        await saveConfig(updated);

        process.stdout.write(JSON.stringify({
          success: true,
          profile: profileName,
          shop_domain: opts.shop,
          shop_id: res.data.id,
          shop_name: res.data.name,
          keyring_used: keyringOk,
        }, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err: unknown) {
        const e = err as { status?: number; isAuthError?: boolean; message?: string };
        if (e.status === 401 || e.status === 403 || e.isAuthError) {
          emitErrorEnvelope('E_HARAVAN_AUTH', `Authentication failed: ${e.message ?? 'invalid token'}`);
          process.exit(ExitCode.AUTH_ERROR);
        }
        emitErrorEnvelope('E_HARAVAN_API', e.message ?? 'login failed', { status: e.status });
        process.exit(e.status && e.status >= 500 ? ExitCode.INTERNAL : ExitCode.API_ERROR);
      }
    });
}
