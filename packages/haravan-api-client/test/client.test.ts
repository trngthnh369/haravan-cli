import { describe, it, expect, beforeEach } from 'vitest';
import MockAdapter from 'axios-mock-adapter';
import axios from 'axios';
import { HaravanClient, HaravanError } from '../src/client.js';
import { getShop } from '../src/resources/shop.js';

describe('HaravanClient — provider pattern', () => {
  let mock: MockAdapter;
  let client: HaravanClient;

  beforeEach(() => {
    client = new HaravanClient({
      shopDomain: 'test.myharavan.com',
      getAccessToken: () => 'token-abc',
      retry: { disabled: true },
      rateLimit: { disabled: true },
    });
    mock = new MockAdapter((client as unknown as { axios: typeof axios }).axios);
  });

  it('sends Bearer token from getAccessToken provider', async () => {
    mock.onGet('/com/shop.json').reply((config) => {
      const auth = (config.headers ?? {})['Authorization'];
      expect(auth).toBe('Bearer token-abc');
      return [200, { shop: { id: 1, name: 'Test', email: 'x@y.z', domain: 'test.myharavan.com' } }];
    });
    const res = await client.get('/com/shop.json');
    expect(res.status).toBe(200);
  });

  it('awaits async getAccessToken provider', async () => {
    let calls = 0;
    const asyncClient = new HaravanClient({
      shopDomain: 'test.myharavan.com',
      getAccessToken: async () => {
        calls++;
        return 'async-token';
      },
      retry: { disabled: true },
      rateLimit: { disabled: true },
    });
    const asyncMock = new MockAdapter((asyncClient as unknown as { axios: typeof axios }).axios);
    asyncMock.onGet('/com/shop.json').reply((config) => {
      expect((config.headers ?? {})['Authorization']).toBe('Bearer async-token');
      return [200, { shop: {} }];
    });
    await asyncClient.get('/com/shop.json');
    expect(calls).toBe(1);
  });

  it('legacy accessToken still works', async () => {
    const legacyClient = new HaravanClient({
      shopDomain: 'test.myharavan.com',
      accessToken: 'legacy-tok',
      retry: { disabled: true },
      rateLimit: { disabled: true },
    });
    const legacyMock = new MockAdapter((legacyClient as unknown as { axios: typeof axios }).axios);
    legacyMock.onGet('/com/shop.json').reply((config) => {
      expect((config.headers ?? {})['Authorization']).toBe('Bearer legacy-tok');
      return [200, { shop: {} }];
    });
    await legacyClient.get('/com/shop.json');
  });

  it('throws if both getAccessToken and accessToken provided', () => {
    expect(() => new HaravanClient({
      shopDomain: 'test.myharavan.com',
      accessToken: 'a',
      getAccessToken: () => 'b',
    })).toThrow(/cannot provide both/);
  });

  it('throws if neither provided', () => {
    expect(() => new HaravanClient({ shopDomain: 'test.myharavan.com' } as never))
      .toThrow(/must provide either/);
  });

  it('parses x-haravan-api-call-limit header', async () => {
    mock.onGet('/com/shop.json').reply(200, { shop: { id: 1 } }, {
      'x-haravan-api-call-limit': '12/80',
    });
    const res = await client.get('/com/shop.json');
    expect(res.rateLimit.used).toBe(12);
    expect(res.rateLimit.max).toBe(80);
  });

  it('throws HaravanError with isTokenExpired (401 only)', async () => {
    mock.onGet('/com/shop.json').reply(401, { errors: 'Unauthorized' });
    try {
      await client.get('/com/shop.json');
    } catch (err) {
      expect(err).toBeInstanceOf(HaravanError);
      expect((err as HaravanError).isTokenExpired).toBe(true);
      expect((err as HaravanError).isForbidden).toBe(false);
      expect((err as HaravanError).status).toBe(401);
    }
  });

  it('throws HaravanError with isForbidden (403 only)', async () => {
    mock.onGet('/com/shop.json').reply(403, { errors: 'Forbidden' });
    try {
      await client.get('/com/shop.json');
    } catch (err) {
      expect(err).toBeInstanceOf(HaravanError);
      expect((err as HaravanError).isTokenExpired).toBe(false);
      expect((err as HaravanError).isForbidden).toBe(true);
      expect((err as HaravanError).isAuthError).toBe(true);  // legacy
    }
  });

  it('throws HaravanError with retryAfterSeconds on 429', async () => {
    mock.onGet('/com/shop.json').reply(429, { errors: 'Throttled' }, {
      'retry-after': '2.5',
    });
    try {
      await client.get('/com/shop.json');
    } catch (err) {
      expect((err as HaravanError).isRateLimit).toBe(true);
      expect((err as HaravanError).retryAfterSeconds).toBe(2.5);
    }
  });

  it('legacy setAccessToken updates token', async () => {
    const legacyClient = new HaravanClient({
      shopDomain: 'test.myharavan.com',
      accessToken: 'old',
      retry: { disabled: true },
      rateLimit: { disabled: true },
    });
    const legacyMock = new MockAdapter((legacyClient as unknown as { axios: typeof axios }).axios);
    legacyClient.setAccessToken('new-token');
    legacyMock.onGet('/com/shop.json').reply((config) => {
      expect((config.headers ?? {})['Authorization']).toBe('Bearer new-token');
      return [200, { shop: {} }];
    });
    await legacyClient.get('/com/shop.json');
  });

  it('setAccessToken throws when ctor used getAccessToken provider', () => {
    expect(() => client.setAccessToken('new')).toThrow(/not allowed when ctor used getAccessToken/);
  });
});

describe('Method-aware retry (C5)', () => {
  it('retries ECONNRESET on GET', async () => {
    let calls = 0;
    const c = new HaravanClient({
      shopDomain: 'test.myharavan.com',
      getAccessToken: () => 'tok',
      rateLimit: { disabled: true },
      retry: { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 5 },
    });
    const m = new MockAdapter((c as unknown as { axios: typeof axios }).axios);
    m.onGet('/com/shop.json').reply(() => {
      calls++;
      const err = new Error('reset') as Error & { code: string };
      err.code = 'ECONNRESET';
      return Promise.reject(err);
    });
    await expect(c.get('/com/shop.json')).rejects.toBeDefined();
    expect(calls).toBe(2);  // 1 attempt + 1 retry
  });

  it('does NOT retry ECONNRESET on POST (mutation)', async () => {
    let calls = 0;
    const c = new HaravanClient({
      shopDomain: 'test.myharavan.com',
      getAccessToken: () => 'tok',
      rateLimit: { disabled: true },
      retry: { maxAttempts: 3, baseDelayMs: 1 },
    });
    const m = new MockAdapter((c as unknown as { axios: typeof axios }).axios);
    m.onPost('/com/orders/123/cancel.json').reply(() => {
      calls++;
      const err = new Error('reset') as Error & { code: string };
      err.code = 'ECONNRESET';
      return Promise.reject(err);
    });
    await expect(c.post('/com/orders/123/cancel.json', {})).rejects.toBeDefined();
    expect(calls).toBe(1);  // no retry on POST
  });

  it('retries ECONNRESET on POST when caller asserts idempotent: true', async () => {
    let calls = 0;
    const c = new HaravanClient({
      shopDomain: 'test.myharavan.com',
      getAccessToken: () => 'tok',
      rateLimit: { disabled: true },
      retry: { maxAttempts: 2, baseDelayMs: 1 },
    });
    const m = new MockAdapter((c as unknown as { axios: typeof axios }).axios);
    m.onPost('/com/safe-post.json').reply(() => {
      calls++;
      const err = new Error('reset') as Error & { code: string };
      err.code = 'ECONNRESET';
      return Promise.reject(err);
    });
    await expect(c.post('/com/safe-post.json', {}, { idempotent: true })).rejects.toBeDefined();
    expect(calls).toBe(2);
  });

  it('retries 5xx on all methods (server-side issue)', async () => {
    let calls = 0;
    const c = new HaravanClient({
      shopDomain: 'test.myharavan.com',
      getAccessToken: () => 'tok',
      rateLimit: { disabled: true },
      retry: { maxAttempts: 2, baseDelayMs: 1 },
    });
    const m = new MockAdapter((c as unknown as { axios: typeof axios }).axios);
    m.onPost('/com/orders/123/cancel.json').reply(() => {
      calls++;
      return [503, { error: 'service unavailable' }];
    });
    await expect(c.post('/com/orders/123/cancel.json', {})).rejects.toBeDefined();
    expect(calls).toBe(2);
  });
});

describe('getShop resource', () => {
  let mock: MockAdapter;
  let client: HaravanClient;

  beforeEach(() => {
    client = new HaravanClient({
      shopDomain: 'test.myharavan.com',
      getAccessToken: () => 'tok',
      retry: { disabled: true },
      rateLimit: { disabled: true },
    });
    mock = new MockAdapter((client as unknown as { axios: typeof axios }).axios);
  });

  it('returns Shop unwrapped from { shop: ... }', async () => {
    mock.onGet('/com/shop.json').reply(200, {
      shop: { id: 12345, name: 'Pierre Cardin VN', email: 'a@b.c', domain: 'pc.myharavan.com', currency: 'VND' },
    });
    const res = await getShop(client);
    expect(res.data.id).toBe(12345);
    expect(res.data.currency).toBe('VND');
  });
});
