import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import MockAdapter from 'axios-mock-adapter';
import axios from 'axios';
import { refreshAccessToken } from '../src/auth/oauth-flow.js';

describe('refreshAccessToken', () => {
  let mock: MockAdapter;

  beforeEach(() => {
    mock = new MockAdapter(axios);
  });

  afterEach(() => {
    mock.restore();
  });

  it('exchanges refresh_token for new access_token', async () => {
    mock.onPost('https://accounts.haravan.com/connect/token').reply((config) => {
      const body = new URLSearchParams(config.data as string);
      expect(body.get('grant_type')).toBe('refresh_token');
      expect(body.get('refresh_token')).toBe('rt-old');
      expect(body.get('client_id')).toBe('app-id');
      expect(body.get('client_secret')).toBe('app-secret');
      return [200, {
        access_token: 'at-new',
        refresh_token: 'rt-new',
        expires_in: 3600,
        scope: 'com.read_orders com.read_products',
      }];
    });

    const result = await refreshAccessToken('app-id', 'app-secret', 'rt-old');
    expect(result.accessToken).toBe('at-new');
    expect(result.refreshToken).toBe('rt-new');
    expect(result.expiresAt).toBeGreaterThan(Date.now());
    expect(result.scope).toEqual(['com.read_orders', 'com.read_products']);
  });

  it('keeps old refresh_token when server omits new one (rotation off)', async () => {
    mock.onPost('https://accounts.haravan.com/connect/token').reply(200, {
      access_token: 'at-new',
      expires_in: 3600,
    });

    const result = await refreshAccessToken('app-id', 'app-secret', 'rt-keep');
    expect(result.accessToken).toBe('at-new');
    expect(result.refreshToken).toBe('rt-keep');
  });

  it('propagates server error', async () => {
    mock.onPost('https://accounts.haravan.com/connect/token').reply(401, {
      error: 'invalid_grant',
      error_description: 'Refresh token expired',
    });

    await expect(refreshAccessToken('app-id', 'app-secret', 'rt-bad')).rejects.toThrow();
  });
});

describe('OAuth flow — basic structure', () => {
  it('module exports performOAuthLogin + refreshAccessToken + OAuthError', async () => {
    const mod = await import('../src/auth/oauth-flow.js');
    expect(typeof mod.performOAuthLogin).toBe('function');
    expect(typeof mod.refreshAccessToken).toBe('function');
    expect(mod.OAuthError).toBeDefined();
  });
});
