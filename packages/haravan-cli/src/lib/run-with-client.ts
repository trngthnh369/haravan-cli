import { HaravanClient, HaravanError } from '@trngthnh369/haravan-api-client';
import { resolveAuth, AuthResolutionError } from '../auth/resolver.js';
import { loadConfig, getProfile } from '../config/loader.js';
import {
  setKeyringToken,
  setKeyringRefreshToken,
  getKeyringRefreshToken,
  getKeyringAppSecret,
} from '../auth/keyring.js';
import { refreshAccessToken } from '../auth/oauth-flow.js';
import { refreshOnce } from '../auth/refresh-mutex.js';
import { emitErrorEnvelope, emitWarn } from './error-envelope.js';
import { ExitCode } from './exit-codes.js';

export interface CommonAuthOptions {
  accessToken?: string;
  accessTokenFile?: string;
  accessTokenStdin?: boolean;
  shop?: string;
  profile?: string;
}

/**
 * Resolve auth + spawn HaravanClient + run fn.
 * On 401 (token expired) from oauth profile, attempt refresh + retry.
 * 403 does NOT trigger refresh (token valid, lacks scope — re-auth won't help).
 */
export async function runWithClient<T>(
  opts: CommonAuthOptions,
  fn: (client: HaravanClient) => Promise<T>,
): Promise<T> {
  const auth = await resolveAuth({
    flagToken: opts.accessToken,
    flagTokenFile: opts.accessTokenFile,
    flagTokenStdin: opts.accessTokenStdin,
    flagShop: opts.shop,
    flagProfile: opts.profile,
  });

  if (opts.accessToken) {
    emitWarn(
      'W_TOKEN_VIA_FLAG',
      'Passing --access-token via flag exposes token in process list. Prefer --access-token-file, HARAVAN_ACCESS_TOKEN env, or keyring.',
    );
  }

  // Token holder mutated on refresh (closure captured by provider).
  let currentToken = auth.accessToken;
  const client = new HaravanClient({
    shopDomain: auth.shopDomain,
    getAccessToken: () => currentToken,
  });

  try {
    return await fn(client);
  } catch (err: unknown) {
    if (
      err instanceof HaravanError &&
      err.isTokenExpired &&  // 401 ONLY — 403 must not trigger refresh
      auth.source === 'keyring' &&
      auth.profileName
    ) {
      const profileName = auth.profileName;
      const refreshed = await refreshOnce(profileName, () => tryRefreshOnce(profileName));
      if (refreshed) {
        emitWarn('I_TOKEN_AUTO_REFRESHED', `Access token auto-refreshed for profile "${profileName}"`);
        currentToken = refreshed;
        return await fn(client);
      }
    }
    throw err;
  }
}

async function tryRefreshOnce(profileName: string): Promise<string | null> {
  const cfg = await loadConfig();
  const entry = getProfile(cfg, profileName);
  if (!entry || entry.profile.auth_method !== 'oauth' || !entry.profile.app_id) {
    return null;
  }
  const refreshToken = await getKeyringRefreshToken(profileName);
  const appSecret = await getKeyringAppSecret(profileName);
  if (!refreshToken || !appSecret) return null;

  try {
    const result = await refreshAccessToken(entry.profile.app_id, appSecret, refreshToken);
    await setKeyringToken(profileName, result.accessToken);
    if (result.refreshToken) await setKeyringRefreshToken(profileName, result.refreshToken);
    return result.accessToken;
  } catch (err: unknown) {
    // H5: don't swallow silent — emit structured warn (no PII / token leak)
    const e = err as { response?: { status?: number; data?: { error?: string } }; message?: string; code?: string };
    const reason = e.response?.data?.error ?? e.code ?? e.message ?? 'unknown';
    emitWarn('W_REFRESH_FAILED', `Token refresh failed for profile "${profileName}": ${reason}`, {
      profile: profileName,
      ...(e.response?.status !== undefined ? { status: e.response.status } : {}),
    });
    return null;
  }
}

export function handleCommandError(err: unknown): never {
  if (err instanceof AuthResolutionError) {
    emitErrorEnvelope('E_AUTH_NOT_RESOLVED', err.message, { hint: err.hint });
    process.exit(ExitCode.AUTH_ERROR);
  }
  if (err instanceof HaravanError) {
    if (err.isTokenExpired) {
      emitErrorEnvelope('E_HARAVAN_AUTH', err.message, { status: err.status });
      process.exit(ExitCode.AUTH_ERROR);
    }
    if (err.isForbidden) {
      emitErrorEnvelope('E_HARAVAN_FORBIDDEN', `${err.message} — token lacks required scope (re-auth won't help)`, { status: err.status });
      process.exit(ExitCode.AUTH_ERROR);
    }
    if (err.isRateLimit) {
      emitErrorEnvelope('E_HARAVAN_429', err.message, {
        status: err.status,
        retry_after_seconds: err.retryAfterSeconds,
      });
      process.exit(ExitCode.API_ERROR);
    }
    if (err.isServerError) {
      emitErrorEnvelope('E_HARAVAN_5XX', err.message, { status: err.status });
      process.exit(ExitCode.INTERNAL);
    }
    emitErrorEnvelope('E_HARAVAN_API', err.message, { status: err.status, body: err.body });
    process.exit(ExitCode.API_ERROR);
  }
  const e = err as { code?: string; message?: string };
  if (e.code === 'ECONNRESET' || e.code === 'ETIMEDOUT' || e.code === 'ENOTFOUND' || e.code === 'EAI_AGAIN') {
    emitErrorEnvelope('E_NETWORK', e.message ?? 'network error', { code: e.code });
    process.exit(ExitCode.NETWORK_ERROR);
  }
  emitErrorEnvelope('E_INTERNAL', e.message ?? String(err));
  process.exit(ExitCode.INTERNAL);
}
