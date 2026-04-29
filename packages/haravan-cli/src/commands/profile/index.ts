import { Command } from 'commander';
import { loadConfig, saveConfig, removeProfile } from '../../config/loader.js';
import { listKeyringAccounts, deleteKeyringToken } from '../../auth/keyring.js';
import { emitErrorEnvelope } from '../../lib/error-envelope.js';
import { ExitCode } from '../../lib/exit-codes.js';

export function buildProfileCommand(): Command {
  const profile = new Command('profile').description('Manage Haravan profiles (multi-shop)');

  profile
    .command('list')
    .description('List all configured profiles')
    .action(async () => {
      try {
        const cfg = await loadConfig();
        const keyringAccounts = await listKeyringAccounts();
        const profiles = Object.entries(cfg.profiles ?? {}).map(([name, p]) => ({
          name,
          shop_domain: p.shop_domain,
          auth_method: p.auth_method,
          token_in_keyring: keyringAccounts.includes(name),
          is_current: cfg.current_profile === name,
        }));
        process.stdout.write(JSON.stringify({
          current_profile: cfg.current_profile ?? null,
          profiles_count: profiles.length,
          profiles,
        }, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err: unknown) {
        emitErrorEnvelope('E_INTERNAL', (err as Error).message ?? 'list failed');
        process.exit(ExitCode.INTERNAL);
      }
    });

  profile
    .command('current')
    .description('Print current active profile name')
    .action(async () => {
      const cfg = await loadConfig();
      if (!cfg.current_profile) {
        emitErrorEnvelope('E_NO_CURRENT_PROFILE', 'No current profile set');
        process.exit(ExitCode.INPUT_ERROR);
        return;
      }
      process.stdout.write(JSON.stringify({ current_profile: cfg.current_profile }, null, 2) + '\n');
      process.exit(ExitCode.OK);
    });

  profile
    .command('switch <name>')
    .description('Switch the active profile')
    .action(async (name: string) => {
      try {
        const cfg = await loadConfig();
        if (!cfg.profiles?.[name]) {
          emitErrorEnvelope('E_PROFILE_NOT_FOUND', `Profile "${name}" does not exist`, {
            available: Object.keys(cfg.profiles ?? {}),
          });
          process.exit(ExitCode.INPUT_ERROR);
          return;
        }
        await saveConfig({ ...cfg, current_profile: name });
        process.stdout.write(JSON.stringify({ success: true, current_profile: name }, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err: unknown) {
        emitErrorEnvelope('E_INTERNAL', (err as Error).message ?? 'switch failed');
        process.exit(ExitCode.INTERNAL);
      }
    });

  profile
    .command('remove <name>')
    .description('Remove a profile (also wipes keyring token)')
    .action(async (name: string) => {
      try {
        const cfg = await loadConfig();
        if (!cfg.profiles?.[name]) {
          emitErrorEnvelope('E_PROFILE_NOT_FOUND', `Profile "${name}" does not exist`);
          process.exit(ExitCode.INPUT_ERROR);
          return;
        }
        await deleteKeyringToken(name);
        await saveConfig(removeProfile(cfg, name));
        process.stdout.write(JSON.stringify({ success: true, removed: name }, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err: unknown) {
        emitErrorEnvelope('E_INTERNAL', (err as Error).message ?? 'remove failed');
        process.exit(ExitCode.INTERNAL);
      }
    });

  return profile;
}
