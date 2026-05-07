import { readFileSync, statSync } from 'node:fs';
import { loadConfig, getProfile } from '../config/loader.js';
import { getKeyringToken } from './keyring.js';
import { emitWarn } from '../lib/error-envelope.js';

export interface ResolvedAuth {
  shopDomain: string;
  accessToken: string;
  source: 'flag' | 'flag-file' | 'flag-stdin' | 'env' | 'keyring' | 'config';
  profileName: string | null;
}

export interface ResolveOptions {
  flagToken?: string;
  flagTokenFile?: string;
  flagTokenStdin?: boolean;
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

function readTokenFromFile(path: string): string {
  // Perms check on POSIX: warn if mode wider than 0o600 (like SSH keys).
  // Skip on Windows — POSIX perms don't translate; ACL check is out of scope.
  if (process.platform !== 'win32') {
    try {
      const stat = statSync(path);
      const perms = stat.mode & 0o777;
      // Allow 0o400 / 0o600. Warn for anything wider (group/other readable).
      if ((perms & 0o077) !== 0) {
        emitWarn(
          'W_TOKEN_FILE_PERMS',
          `--access-token-file "${path}" has mode 0${perms.toString(8)} — readable by group/other. Recommend chmod 600.`,
          { path, mode_octal: perms.toString(8) },
        );
      }
    } catch {
      // stat failure (e.g. permission denied) — fall through to readFileSync which will surface the real error
    }
  }
  const content = readFileSync(path, 'utf-8');
  const firstLine = content.split(/\r?\n/)[0]?.trim() ?? '';
  if (!firstLine) {
    throw new AuthResolutionError(
      `--access-token-file "${path}" is empty`,
      'Ensure the file contains the token on the first line.',
    );
  }
  return firstLine;
}

function readTokenFromStdin(): string {
  // Synchronous stdin read (CLI startup, before any async work)
  try {
    const buf = readFileSync(0);
    const firstLine = buf.toString('utf-8').split(/\r?\n/)[0]?.trim() ?? '';
    if (!firstLine) {
      throw new AuthResolutionError(
        '--access-token-stdin: stdin is empty',
        'Pipe the token to stdin: echo $TOKEN | haravan ...',
      );
    }
    return firstLine;
  } catch (err: unknown) {
    if (err instanceof AuthResolutionError) throw err;
    throw new AuthResolutionError(
      '--access-token-stdin: failed to read stdin',
      'Make sure stdin is piped: echo $TOKEN | haravan ...',
    );
  }
}

export async function resolveAuth(opts: ResolveOptions = {}): Promise<ResolvedAuth> {
  const env = opts.env ?? process.env;

  // Priority 1a: --access-token-file (preferred over flag — not in process list)
  if (opts.flagTokenFile && opts.flagShop) {
    return {
      shopDomain: opts.flagShop,
      accessToken: readTokenFromFile(opts.flagTokenFile),
      source: 'flag-file',
      profileName: opts.flagProfile ?? null,
    };
  }

  // Priority 1b: --access-token-stdin
  if (opts.flagTokenStdin && opts.flagShop) {
    return {
      shopDomain: opts.flagShop,
      accessToken: readTokenFromStdin(),
      source: 'flag-stdin',
      profileName: opts.flagProfile ?? null,
    };
  }

  // Priority 1c: --access-token (legacy, in process list)
  if (opts.flagToken && opts.flagShop) {
    return {
      shopDomain: opts.flagShop,
      accessToken: opts.flagToken,
      source: 'flag',
      profileName: opts.flagProfile ?? null,
    };
  }

  // Priority 2: env vars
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

  // Priority 3: keyring (with profile metadata from config)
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
