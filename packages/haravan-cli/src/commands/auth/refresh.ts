import { Command } from 'commander';
import { loadConfig, getProfile } from '../../config/loader.js';
import {
  setKeyringToken,
  setKeyringRefreshToken,
  getKeyringRefreshToken,
  getKeyringAppSecret,
} from '../../auth/keyring.js';
import { refreshAccessToken } from '../../auth/oauth-flow.js';
import { emitErrorEnvelope } from '../../lib/error-envelope.js';
import { ExitCode } from '../../lib/exit-codes.js';

export function buildAuthRefreshCommand(): Command {
  return new Command('refresh')
    .description('Manually refresh OAuth access token using stored refresh_token')
    .option('-p, --profile <name>', 'profile to refresh (default: current)')
    .action(async (opts: { profile?: string }) => {
      try {
        const cfg = await loadConfig();
        const entry = getProfile(cfg, opts.profile);
        if (!entry) {
          emitErrorEnvelope('E_NO_PROFILE', 'No profile resolved. Specify --profile <name> or set current_profile.');
          process.exit(ExitCode.INPUT_ERROR);
          return;
        }
        if (entry.profile.auth_method !== 'oauth') {
          emitErrorEnvelope('E_NOT_OAUTH', `Profile "${entry.name}" uses ${entry.profile.auth_method}, not oauth. Refresh only applies to OAuth profiles.`);
          process.exit(ExitCode.INPUT_ERROR);
          return;
        }
        if (!entry.profile.app_id) {
          emitErrorEnvelope('E_MISSING_APP_ID', `Profile "${entry.name}" has no app_id. Re-run \`haravan auth login --oauth\` to repair.`);
          process.exit(ExitCode.INPUT_ERROR);
          return;
        }
        const refreshToken = await getKeyringRefreshToken(entry.name);
        const appSecret = await getKeyringAppSecret(entry.name);
        if (!refreshToken || !appSecret) {
          emitErrorEnvelope('E_NO_REFRESH_OR_SECRET', `Profile "${entry.name}" missing refresh_token or app_secret in keyring. Re-run \`haravan auth login --oauth\` to repair.`);
          process.exit(ExitCode.AUTH_ERROR);
          return;
        }

        const result = await refreshAccessToken(entry.profile.app_id, appSecret, refreshToken);
        await setKeyringToken(entry.name, result.accessToken);
        if (result.refreshToken) await setKeyringRefreshToken(entry.name, result.refreshToken);

        process.stdout.write(JSON.stringify({
          success: true,
          profile: entry.name,
          rotated_refresh_token: Boolean(result.refreshToken && result.refreshToken !== refreshToken),
          expires_at: result.expiresAt ?? null,
          scope: result.scope ?? null,
        }, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err: unknown) {
        const e = err as { response?: { status?: number; data?: unknown }; message?: string; code?: string };
        if (e.response) {
          emitErrorEnvelope('E_REFRESH_FAILED', `Token refresh failed: ${e.response.status}`, {
            status: e.response.status,
            body: e.response.data,
          });
          process.exit(ExitCode.AUTH_ERROR);
        }
        emitErrorEnvelope('E_INTERNAL', e.message ?? 'refresh failed');
        process.exit(ExitCode.INTERNAL);
      }
    });
}
