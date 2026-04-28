import { Command } from 'commander';
import { loadConfig, saveConfig, removeProfile } from '../../config/loader.js';
import { deleteKeyringToken, listKeyringAccounts } from '../../auth/keyring.js';
import { emitErrorEnvelope } from '../../lib/error-envelope.js';
import { ExitCode } from '../../lib/exit-codes.js';

export function buildAuthLogoutCommand(): Command {
  return new Command('logout')
    .description('Remove a profile and its keyring token')
    .option('-p, --profile <name>', 'profile to remove (default: current)')
    .option('--all', 'remove ALL profiles + keyring entries', false)
    .action(async (opts: { profile?: string; all?: boolean }) => {
      try {
        const cfg = await loadConfig();
        const removed: string[] = [];

        if (opts.all) {
          const accounts = await listKeyringAccounts();
          for (const acc of accounts) {
            await deleteKeyringToken(acc);
            removed.push(acc);
          }
          for (const name of Object.keys(cfg.profiles ?? {})) {
            removed.push(name);
          }
          await saveConfig({ current_profile: undefined, profiles: {} });
        } else {
          const target = opts.profile ?? cfg.current_profile;
          if (!target) {
            emitErrorEnvelope('E_NO_PROFILE', 'No profile specified and no current profile set');
            process.exit(ExitCode.INPUT_ERROR);
            return;
          }
          await deleteKeyringToken(target);
          const updated = removeProfile(cfg, target);
          await saveConfig(updated);
          removed.push(target);
        }

        process.stdout.write(JSON.stringify({
          success: true,
          removed,
          removed_count: removed.length,
        }, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err: unknown) {
        const e = err as { message?: string };
        emitErrorEnvelope('E_INTERNAL', e.message ?? 'logout failed');
        process.exit(ExitCode.INTERNAL);
      }
    });
}
