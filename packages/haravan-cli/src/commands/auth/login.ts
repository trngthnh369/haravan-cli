import { Command } from 'commander';
import { HaravanClient, getShop } from '@trngthnh369/haravan-api-client';
import { loadConfig, saveConfig, setProfile, type ProfileConfig } from '../../config/loader.js';
import {
  setKeyringToken,
  setKeyringRefreshToken,
  setKeyringAppSecret,
  isKeyringAvailable,
} from '../../auth/keyring.js';
import { performOAuthLogin, OAuthError, type OAuthTokenResult } from '../../auth/oauth-flow.js';
import { emitErrorEnvelope, emitWarn } from '../../lib/error-envelope.js';
import { ExitCode } from '../../lib/exit-codes.js';

export function buildAuthLoginCommand(): Command {
  return new Command('login')
    .description('Authenticate with a Haravan shop (private app token by default, or --oauth for OAuth 2.0)')
    .option('-t, --token <token>', 'Haravan private app access token (omit when using --oauth)')
    .option('-s, --shop <domain>', 'shop domain (e.g. yourshop.myharavan.com) — required for private app, optional for oauth (auto-discovered)')
    .option('-p, --profile <name>', 'profile name (defaults to subdomain of --shop or app-id for oauth)')
    .option('--oauth', 'use OAuth 2.0 authorization-code flow', false)
    .option('--app-id <id>', 'OAuth app ID (required with --oauth)')
    .option('--app-secret <secret>', 'OAuth app secret (required with --oauth — stored encrypted in keyring)')
    .option('--port <n>', 'OAuth callback port (default 3000)', (v) => Number.parseInt(v, 10))
    .option('--scope <list>', 'comma-separated OAuth scopes (default: read orders/products/customers/shop)')
    .action(async (opts: {
      token?: string;
      shop?: string;
      profile?: string;
      oauth?: boolean;
      appId?: string;
      appSecret?: string;
      port?: number;
      scope?: string;
    }) => {
      try {
        if (opts.oauth) {
          await runOAuthLogin(opts);
        } else {
          await runPrivateAppLogin(opts);
        }
      } catch (err: unknown) {
        if (err instanceof OAuthError) {
          emitErrorEnvelope(err.code, err.message);
          process.exit(ExitCode.AUTH_ERROR);
        }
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

async function runPrivateAppLogin(opts: { token?: string; shop?: string; profile?: string }): Promise<never> {
  if (!opts.token || !opts.shop) {
    emitErrorEnvelope('E_MISSING_FLAGS', 'Private app login requires both --token and --shop. (Use --oauth for OAuth flow.)');
    process.exit(ExitCode.INPUT_ERROR);
  }

  const profileName = opts.profile ?? (opts.shop.split('.')[0] ?? 'default');

  const client = new HaravanClient({
    shopDomain: opts.shop,
    accessToken: opts.token,
  });

  const res = await getShop(client);
  const keyringOk = await isKeyringAvailable();

  if (keyringOk) {
    await setKeyringToken(profileName, opts.token);
  } else {
    emitWarn('W_KEYRING_UNAVAILABLE', 'OS keyring unavailable — token NOT saved. Use HARAVAN_ACCESS_TOKEN env var instead.');
  }

  const cfg = await loadConfig();
  const profileEntry: ProfileConfig = {
    shop_domain: opts.shop,
    auth_method: 'private_app',
  };
  await saveConfig(setProfile(cfg, profileName, profileEntry));

  process.stdout.write(JSON.stringify({
    success: true,
    profile: profileName,
    shop_domain: opts.shop,
    shop_id: res.data.id,
    shop_name: res.data.name,
    auth_method: 'private_app',
    keyring_used: keyringOk,
  }, null, 2) + '\n');
  process.exit(ExitCode.OK);
}

async function runOAuthLogin(opts: {
  shop?: string;
  profile?: string;
  appId?: string;
  appSecret?: string;
  port?: number;
  scope?: string;
}): Promise<never> {
  if (!opts.appId || !opts.appSecret) {
    emitErrorEnvelope('E_MISSING_OAUTH_FLAGS', '--oauth requires --app-id and --app-secret');
    process.exit(ExitCode.INPUT_ERROR);
  }

  const keyringOk = await isKeyringAvailable();
  if (!keyringOk) {
    emitErrorEnvelope('E_KEYRING_REQUIRED', 'OAuth flow requires OS keyring (refresh tokens cannot be safely stored in env vars). Use --token + --shop for private app instead.');
    process.exit(ExitCode.AUTH_ERROR);
  }

  const oauthConfig: Parameters<typeof performOAuthLogin>[0] = {
    appId: opts.appId,
    appSecret: opts.appSecret,
  };
  if (opts.port !== undefined) oauthConfig.port = opts.port;
  if (opts.scope !== undefined) oauthConfig.scope = opts.scope.split(',').map((s) => s.trim()).filter(Boolean);

  const tokens: OAuthTokenResult = await performOAuthLogin(oauthConfig);

  // Verify tokens by calling getShop()
  const tempClient = new HaravanClient({
    shopDomain: opts.shop ?? 'placeholder.myharavan.com',
    accessToken: tokens.accessToken,
  });
  const shopRes = await getShop(tempClient);
  const shopDomain = opts.shop ?? extractMyharavanDomain(shopRes.data['myharavan_domain']) ?? 'unknown.myharavan.com';
  const profileName = opts.profile ?? deriveProfileName(shopDomain, opts.appId);

  // Save tokens + app secret to keyring
  await setKeyringToken(profileName, tokens.accessToken);
  if (tokens.refreshToken) {
    await setKeyringRefreshToken(profileName, tokens.refreshToken);
  }
  await setKeyringAppSecret(profileName, opts.appSecret);

  // Save profile metadata
  const cfg = await loadConfig();
  const profileEntry: ProfileConfig = {
    shop_domain: shopDomain,
    auth_method: 'oauth',
    app_id: opts.appId,
  };
  await saveConfig(setProfile(cfg, profileName, profileEntry));

  process.stdout.write(JSON.stringify({
    success: true,
    profile: profileName,
    shop_domain: shopDomain,
    shop_id: shopRes.data.id,
    shop_name: shopRes.data.name,
    auth_method: 'oauth',
    app_id: opts.appId,
    has_refresh_token: Boolean(tokens.refreshToken),
    expires_at: tokens.expiresAt ?? null,
    scope: tokens.scope ?? null,
  }, null, 2) + '\n');
  process.exit(ExitCode.OK);
}

function extractMyharavanDomain(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  return value.replace(/^https?:\/\//, '').replace(/\/$/, '');
}

function deriveProfileName(shopDomain: string, appId: string): string {
  const sub = shopDomain.split('.')[0] ?? 'default';
  return `${sub}-oauth-${appId.slice(0, 8)}`;
}
