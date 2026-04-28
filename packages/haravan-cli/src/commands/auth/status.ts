import { Command } from 'commander';
import { loadConfig } from '../../config/loader.js';
import { listKeyringAccounts, isKeyringAvailable } from '../../auth/keyring.js';
import { emitErrorEnvelope } from '../../lib/error-envelope.js';
import { ExitCode } from '../../lib/exit-codes.js';

export function buildAuthStatusCommand(): Command {
  return new Command('status')
    .description('Show authentication status — current profile, keyring entries, env override')
    .action(async () => {
      try {
        const cfg = await loadConfig();
        const keyringAvailable = await isKeyringAvailable();
        const keyringAccounts = keyringAvailable ? await listKeyringAccounts() : [];

        const envOverride = Boolean(process.env['HARAVAN_ACCESS_TOKEN'] && process.env['HARAVAN_SHOP_DOMAIN']);

        const profiles = Object.entries(cfg.profiles ?? {}).map(([name, p]) => ({
          name,
          shop_domain: p.shop_domain,
          auth_method: p.auth_method,
          token_in_keyring: keyringAccounts.includes(name),
          is_current: cfg.current_profile === name,
        }));

        process.stdout.write(JSON.stringify({
          current_profile: cfg.current_profile ?? null,
          env_override: envOverride,
          keyring_available: keyringAvailable,
          profiles_count: profiles.length,
          profiles,
        }, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err: unknown) {
        const e = err as { message?: string };
        emitErrorEnvelope('E_INTERNAL', e.message ?? 'status failed');
        process.exit(ExitCode.INTERNAL);
      }
    });
}
