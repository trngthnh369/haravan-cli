import http from 'node:http';
import crypto from 'node:crypto';
import axios from 'axios';
import { emitWarn } from '../lib/error-envelope.js';

const HARAVAN_AUTH_URL = 'https://accounts.haravan.com/connect/authorize';
const HARAVAN_TOKEN_URL = 'https://accounts.haravan.com/connect/token';
const DEFAULT_SCOPES = ['com.read_orders', 'com.read_products', 'com.read_customers', 'com.read_shop'];
const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000;

export interface OAuthLoginConfig {
  appId: string;
  appSecret: string;
  scope?: string[];
  port?: number;
  timeoutMs?: number;
  /** If false, do NOT print auth URL to stderr — caller will handle. */
  printUrlToStderr?: boolean;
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

/**
 * Perform OAuth 2.0 authorization-code flow with Haravan.
 * Spawns local HTTP server on port (default 3000) to receive callback,
 * prints authorization URL to stderr — user opens in browser manually
 * (agent-first: no `open` dep, no auto-launch browser).
 */
export async function performOAuthLogin(config: OAuthLoginConfig): Promise<OAuthTokenResult> {
  const port = config.port ?? 3000;
  const redirectUri = `http://localhost:${port}/callback`;
  const scope = (config.scope ?? DEFAULT_SCOPES).join(' ');
  const state = crypto.randomBytes(32).toString('hex');
  const printUrl = config.printUrlToStderr !== false;

  const authUrl = new URL(HARAVAN_AUTH_URL);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('client_id', config.appId);
  authUrl.searchParams.set('scope', scope);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('nonce', String(Date.now()));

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
        const url = new URL(req.url ?? '/', `http://localhost:${port}`);
        if (url.pathname !== '/callback') {
          res.statusCode = 404;
          res.end('Not Found');
          return;
        }
        const code = url.searchParams.get('code');
        const returnedState = url.searchParams.get('state');
        const errorParam = url.searchParams.get('error');

        if (errorParam) {
          res.statusCode = 400;
          res.end(`Authorization denied: ${errorParam}`);
          if (!resolved) {
            resolved = true;
            clearTimeout(timer);
            cleanup();
            reject(new OAuthError(`Authorization denied: ${errorParam}`, 'E_OAUTH_DENIED'));
          }
          return;
        }
        if (returnedState !== state) {
          res.statusCode = 403;
          res.end('Invalid state — possible CSRF attack.');
          if (!resolved) {
            resolved = true;
            clearTimeout(timer);
            cleanup();
            reject(new OAuthError('OAuth state mismatch — possible CSRF', 'E_OAUTH_STATE'));
          }
          return;
        }
        if (!code) {
          res.statusCode = 400;
          res.end('Missing authorization code.');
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
        });

        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end('<!DOCTYPE html><html><body style="font-family:sans-serif;padding:40px;text-align:center;"><h1>Haravan-CLI — Login Successful!</h1><p>You can close this window and return to your terminal.</p></body></html>');

        if (!resolved) {
          resolved = true;
          clearTimeout(timer);
          setTimeout(() => cleanup(), 500);
          resolve(result);
        }
      } catch (err: unknown) {
        const e = err as { message?: string };
        res.statusCode = 500;
        res.end('Token exchange failed.');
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

    server.listen(port, () => {
      if (printUrl) {
        emitWarn('I_OAUTH_OPEN_URL', `Open this URL in your browser to authorize:\n${authUrl.toString()}\nListening on ${redirectUri} (timeout 5min)`, {
          auth_url: authUrl.toString(),
          redirect_uri: redirectUri,
          timeout_ms: config.timeoutMs ?? DEFAULT_TIMEOUT_MS,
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
}

async function exchangeCodeForToken(opts: ExchangeCodeOptions): Promise<OAuthTokenResult> {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code: opts.code,
    redirect_uri: opts.redirectUri,
    client_id: opts.appId,
    client_secret: opts.appSecret,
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

  return tokenResponseToResult(res.data);
}

/**
 * Refresh an expired access token using refresh_token grant.
 */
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
