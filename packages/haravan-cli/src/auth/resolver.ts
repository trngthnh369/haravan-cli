import { loadConfig, getProfile } from '../config/loader.js';
import { getKeyringToken } from './keyring.js';

export interface ResolvedAuth {
  shopDomain: string;
  accessToken: string;
  source: 'flag' | 'env' | 'keyring' | 'config';
  profileName: string | null;
}

export interface ResolveOptions {
  flagToken?: string;
  flagShop?: string;
  flagProfile?: string;
  env?: NodeJS.ProcessEnv;
}

export class AuthResolutionError extends Error {
  constructor(message: string, public readonly hint: string) {
    super(message);
    this.name = 'AuthResolutionError';
  }
}

export async function resolveAuth(opts: ResolveOptions = {}): Promise<ResolvedAuth> {
  const env = opts.env ?? process.env;

  if (opts.flagToken && opts.flagShop) {
    return {
      shopDomain: opts.flagShop,
      accessToken: opts.flagToken,
      source: 'flag',
      profileName: opts.flagProfile ?? null,
    };
  }

  const envToken = env['HARAVAN_ACCESS_TOKEN'];
  const envShop = env['HARAVAN_SHOP_DOMAIN'];
  if (envToken && envShop) {
    return {
      shopDomain: envShop,
      accessToken: envToken,
      source: 'env',
      profileName: opts.flagProfile ?? null,
    };
  }

  const config = await loadConfig();
  const entry = getProfile(config, opts.flagProfile);
  if (!entry) {
    throw new AuthResolutionError(
      'No Haravan auth resolved',
      'Run `haravan auth login --token <TOKEN> --shop <SHOP>.myharavan.com` or set HARAVAN_ACCESS_TOKEN + HARAVAN_SHOP_DOMAIN env vars.',
    );
  }

  const keyringToken = await getKeyringToken(entry.name);
  if (keyringToken) {
    return {
      shopDomain: entry.profile.shop_domain,
      accessToken: keyringToken,
      source: 'keyring',
      profileName: entry.name,
    };
  }

  throw new AuthResolutionError(
    `Profile "${entry.name}" exists but no token in keyring`,
    `Run \`haravan auth login --profile ${entry.name} --token <TOKEN>\` to refresh keyring entry.`,
  );
}
