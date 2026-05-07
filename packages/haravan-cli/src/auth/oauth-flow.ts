import http from 'node:http';
import crypto from 'node:crypto';
import axios from 'axios';
import { emitWarn } from '../lib/error-envelope.js';
import { htmlEscape } from '../lib/html-escape.js';
import { generatePkce } from './pkce.js';

const HARAVAN_AUTH_URL = 'https://accounts.haravan.com/connect/authorize';
const HARAVAN_TOKEN_URL = 'https://accounts.haravan.com/connect/token';
const DEFAULT_SCOPES = ['com.read_orders', 'com.read_products', 'com.read_customers', 'com.read_shop'];
const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000;
const LOOPBACK_HOST = '127.0.0.1';

export interface OAuthLoginConfig {
  appId: string;
  appSecret: string;
  scope?: string[];
  port?: number;
  timeoutMs?: number;
  printUrlToStderr?: boolean;
  /** Disable PKCE (also via env HARAVAN_DISABLE_PKCE=1). */
  disablePkce?: boolean;
}

export interface OAuthTokenResult {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  scope?: string[];
  rawResponse: Record<string, unknown>;
}

export class OAuthError extends Error {
  constructor(message: string, public readonly code: string) {
    super(message);
    this.name = 'OAuthError';
  }
}

/** Build authorization URL — exposed for testability without spinning the server. */
export function buildAuthUrl(config: {
  appId: string;
  scope?: string[];
  redirectUri: string;
  state: string;
  nonce: string;
  pkceChallenge?: string;
}): URL {
  const scope = (config.scope ?? DEFAULT_SCOPES).join(' ');
  const url = new URL(HARAVAN_AUTH_URL);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', config.appId);
  url.searchParams.set('scope', scope);
  url.searchParams.set('redirect_uri', config.redirectUri);
  url.searchParams.set('state', config.state);
  url.searchParams.set('nonce', config.nonce);
  if (config.pkceChallenge) {
    url.searchParams.set('code_challenge', config.pkceChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
  }
  return url;
}

function writeTextPlain(res: http.ServerResponse, statusCode: number, body: string): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(body);
}

/**
 * OAuth 2.0 authorization-code flow with Haravan + PKCE.
 * - C2: binds 127.0.0.1 only (no LAN exposure during 5min auth window)
 * - C6: text/plain + HTML-escape on error params (no injection)
 * - H6: PKCE S256 with fallback if Haravan rejects
 * - H7: cryptographically random nonce (replaces predictable Date.now())
 */
export async function performOAuthLogin(config: OAuthLoginConfig): Promise<OAuthTokenResult> {
  const port = config.port ?? 3000;
  // Match server bind address (C2). Avoids IPv6 ::1 resolution mismatch on
  // some Linux/macOS configs where browser resolves localhost → ::1 first.
  // BREAKING for OAuth apps: redirect_uri whitelist on Haravan dashboard must
  // be updated from "http://localhost:3000/callback" to
  // "http://127.0.0.1:3000/callback" when upgrading from v0.1.0.
  const redirectUri = `http://${LOOPBACK_HOST}:${port}/callback`;
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(16).toString('hex');  // H7
  const printUrl = config.printUrlToStderr !== false;

  // H6: PKCE pair (S256). Skipped if env var or option disables.
  const pkceDisabled = config.disablePkce === true || process.env['HARAVAN_DISABLE_PKCE'] === '1';
  const pkce = pkceDisabled ? null : generatePkce();

  const authUrl = buildAuthUrl({
    appId: config.appId,
    ...(config.scope ? { scope: config.scope } : {}),
    redirectUri,
    state,
    nonce,
    ...(pkce ? { pkceChallenge: pkce.challenge } : {}),
  });

  return new Promise<OAuthTokenResult>((resolve, reject) => {
    let server: http.Server | undefined;
    let resolved = false;

    const cleanup = () => {
      if (server) {
        server.close();
        server = undefined;
      }
    };

    const timer = setTimeout(() => {
      if (resolved) return;
      resolved = true;
      cleanup();
      reject(new OAuthError(`OAuth login timed out after ${config.timeoutMs ?? DEFAULT_TIMEOUT_MS}ms`, 'E_OAUTH_TIMEOUT'));
    }, config.timeoutMs ?? DEFAULT_TIMEOUT_MS);

    server = http.createServer(async (req, res) => {
      try {
        const url = new URL(req.url ?? '/', `http://${LOOPBACK_HOST}:${port}`);
        if (url.pathname !== '/callback') {
          writeTextPlain(res, 404, 'Not Found');
          return;
        }
        const code = url.searchParams.get('code');
        const returnedState = url.searchParams.get('state');
        const errorParam = url.searchParams.get('error');

        if (errorParam) {
          // C6: text/plain + escape
          writeTextPlain(res, 400, `Authorization denied: ${htmlEscape(errorParam)}`);
          if (!resolved) {
            resolved = true;
            clearTimeout(timer);
            cleanup();
            reject(new OAuthError(`Authorization denied: ${errorParam}`, 'E_OAUTH_DENIED'));
          }
          return;
        }
        if (returnedState !== state) {
          writeTextPlain(res, 403, 'Invalid state - possible CSRF attack.');
          if (!resolved) {
            resolved = true;
            clearTimeout(timer);
            cleanup();
            reject(new OAuthError('OAuth state mismatch — possible CSRF', 'E_OAUTH_STATE'));
          }
          return;
        }
        if (!code) {
          writeTextPlain(res, 400, 'Missing authorization code.');
          if (!resolved) {
            resolved = true;
            clearTimeout(timer);
            cleanup();
            reject(new OAuthError('No authorization code received', 'E_OAUTH_NO_CODE'));
          }
          return;
        }

        const result = await exchangeCodeForToken({
          appId: config.appId,
          appSecret: config.appSecret,
          code,
          redirectUri,
          ...(pkce ? { codeVerifier: pkce.verifier } : {}),
        });

        // Static HTML success page is safe (no user input echoed)
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.end('<!DOCTYPE html><html><body style="font-family:sans-serif;padding:40px;text-align:center;"><h1>Haravan-CLI - Login Successful!</h1><p>You can close this window and return to your terminal.</p></body></html>');

        if (!resolved) {
          resolved = true;
          clearTimeout(timer);
          setTimeout(() => cleanup(), 500);
          resolve(result);
        }
      } catch (err: unknown) {
        const e = err as { message?: string };
        writeTextPlain(res, 500, 'Token exchange failed.');
        if (!resolved) {
          resolved = true;
          clearTimeout(timer);
          cleanup();
          reject(new OAuthError(e.message ?? 'token exchange failed', 'E_OAUTH_EXCHANGE'));
        }
      }
    });

    server.on('error', (err) => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timer);
        cleanup();
        reject(new OAuthError(`Local callback server failed: ${err.message}`, 'E_OAUTH_SERVER'));
      }
    });

    // C2: bind 127.0.0.1 only — no LAN exposure
    server.listen(port, LOOPBACK_HOST, () => {
      if (printUrl) {
        emitWarn('I_OAUTH_OPEN_URL', `Open this URL in your browser to authorize:\n${authUrl.toString()}\nListening on ${redirectUri} (loopback only, timeout 5min)`, {
          auth_url: authUrl.toString(),
          redirect_uri: redirectUri,
          timeout_ms: config.timeoutMs ?? DEFAULT_TIMEOUT_MS,
          pkce: pkce ? 'S256' : 'disabled',
        });
      }
    });
  });
}

interface ExchangeCodeOptions {
  appId: string;
  appSecret: string;
  code: string;
  redirectUri: string;
  codeVerifier?: string;
}

async function exchangeCodeForToken(opts: ExchangeCodeOptions): Promise<OAuthTokenResult> {
  const params: Record<string, string> = {
    grant_type: 'authorization_code',
    code: opts.code,
    redirect_uri: opts.redirectUri,
    client_id: opts.appId,
    client_secret: opts.appSecret,
  };
  if (opts.codeVerifier) params['code_verifier'] = opts.codeVerifier;

  try {
    const res = await axios.post<{
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
      [key: string]: unknown;
    }>(HARAVAN_TOKEN_URL, new URLSearchParams(params).toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      timeout: 30_000,
    });
    return tokenResponseToResult(res.data);
  } catch (err: unknown) {
    // H6 fallback: if Haravan rejects PKCE, retry without verifier
    const e = err as { response?: { status?: number; data?: { error?: string; error_description?: string } } };
    const bodyStr = JSON.stringify(e.response?.data ?? {});
    const isPkceError = opts.codeVerifier && e.response?.status === 400 &&
      /code_(challenge|verifier)|unsupported_(grant_type|response_type)|invalid_grant/i.test(bodyStr);
    if (isPkceError) {
      emitWarn('W_PKCE_UNSUPPORTED', 'Haravan rejected PKCE — falling back to plain auth code flow. Set HARAVAN_DISABLE_PKCE=1 to skip PKCE.');
      const fallbackParams = { ...params };
      delete fallbackParams['code_verifier'];
      const res = await axios.post<{
        access_token: string;
        refresh_token?: string;
        expires_in?: number;
        scope?: string;
        [key: string]: unknown;
      }>(HARAVAN_TOKEN_URL, new URLSearchParams(fallbackParams).toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 30_000,
      });
      return tokenResponseToResult(res.data);
    }
    throw err;
  }
}

export async function refreshAccessToken(
  appId: string,
  appSecret: string,
  refreshToken: string,
): Promise<OAuthTokenResult> {
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: appId,
    client_secret: appSecret,
  }).toString();

  const res = await axios.post<{
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    [key: string]: unknown;
  }>(HARAVAN_TOKEN_URL, body, {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    timeout: 30_000,
  });

  return tokenResponseToResult(res.data, refreshToken);
}

function tokenResponseToResult(
  data: { access_token: string; refresh_token?: string; expires_in?: number; scope?: string; [key: string]: unknown },
  fallbackRefreshToken?: string,
): OAuthTokenResult {
  const result: OAuthTokenResult = {
    accessToken: data.access_token,
    rawResponse: data,
  };
  const refresh = data.refresh_token ?? fallbackRefreshToken;
  if (refresh !== undefined) result.refreshToken = refresh;
  if (data.expires_in !== undefined) result.expiresAt = Date.now() + data.expires_in * 1000;
  if (data.scope !== undefined) result.scope = data.scope.split(' ').filter(Boolean);
  return result;
}
