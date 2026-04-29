import { HaravanClient, HaravanError } from '@trngthnh369/haravan-api-client';
import { resolveAuth, AuthResolutionError } from '../auth/resolver.js';
import { emitErrorEnvelope, emitWarn } from './error-envelope.js';
import { ExitCode } from './exit-codes.js';

export interface CommonAuthOptions {
  accessToken?: string;
  shop?: string;
  profile?: string;
}

export async function runWithClient<T>(
  opts: CommonAuthOptions,
  fn: (client: HaravanClient) => Promise<T>,
): Promise<T> {
  const auth = await resolveAuth({
    flagToken: opts.accessToken,
    flagShop: opts.shop,
    flagProfile: opts.profile,
  });

  if (opts.accessToken) {
    emitWarn(
      'W_TOKEN_VIA_FLAG',
      'Passing --access-token via flag exposes token in process list. Prefer HARAVAN_ACCESS_TOKEN env or keyring.',
    );
  }

  const client = new HaravanClient({
    shopDomain: auth.shopDomain,
    accessToken: auth.accessToken,
  });

  return fn(client);
}

export function handleCommandError(err: unknown): never {
  if (err instanceof AuthResolutionError) {
    emitErrorEnvelope('E_AUTH_NOT_RESOLVED', err.message, { hint: err.hint });
    process.exit(ExitCode.AUTH_ERROR);
  }
  if (err instanceof HaravanError) {
    if (err.isAuthError) {
      emitErrorEnvelope('E_HARAVAN_AUTH', err.message, { status: err.status });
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
