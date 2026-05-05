import { describe, it, expect, beforeEach } from 'vitest';
import MockAdapter from 'axios-mock-adapter';
import axios from 'axios';
import { HaravanClient, HaravanError } from '../src/client.js';
import { getShop } from '../src/resources/shop.js';

describe('HaravanClient', () => {
  let mock: MockAdapter;
  let client: HaravanClient;

  beforeEach(() => {
    client = new HaravanClient({
      shopDomain: 'test.myharavan.com',
      accessToken: 'token-abc',
      retry: { disabled: true },
      rateLimit: { disabled: true },
    });
    mock = new MockAdapter((client as unknown as { axios: typeof axios }).axios);
  });

  it('sends Bearer token in Authorization header', async () => {
    mock.onGet('/com/shop.json').reply((config) => {
      const auth = (config.headers ?? {})['Authorization'];
      expect(auth).toBe('Bearer token-abc');
      return [200, { shop: { id: 1, name: 'Test', email: 'x@y.z', domain: 'test.myharavan.com' } }];
    });

    const res = await client.get('/com/shop.json');
    expect(res.status).toBe(200);
  });

  it('parses x-haravan-api-call-limit header', async () => {
    mock.onGet('/com/shop.json').reply(200, { shop: { id: 1 } }, {
      'x-haravan-api-call-limit': '12/80',
    });

    const res = await client.get('/com/shop.json');
    expect(res.rateLimit.used).toBe(12);
    expect(res.rateLimit.max).toBe(80);
    expect(res.rateLimit.retryAfterSeconds).toBeUndefined();
  });

  it('throws HaravanError with isAuthError on 401', async () => {
    mock.onGet('/com/shop.json').reply(401, { errors: 'Unauthorized' });

    await expect(client.get('/com/shop.json')).rejects.toThrow(HaravanError);
    try {
      await client.get('/com/shop.json');
    } catch (err) {
      expect(err).toBeInstanceOf(HaravanError);
      expect((err as HaravanError).isAuthError).toBe(true);
      expect((err as HaravanError).status).toBe(401);
    }
  });

  it('throws HaravanError with retryAfterSeconds on 429', async () => {
    mock.onGet('/com/shop.json').reply(429, { errors: 'Throttled' }, {
      'retry-after': '2.5',
    });

    try {
      await client.get('/com/shop.json');
    } catch (err) {
      expect(err).toBeInstanceOf(HaravanError);
      expect((err as HaravanError).isRateLimit).toBe(true);
      expect((err as HaravanError).retryAfterSeconds).toBe(2.5);
    }
  });

  it('setAccessToken updates Bearer', async () => {
    client.setAccessToken('new-token');
    mock.onGet('/com/shop.json').reply((config) => {
      expect((config.headers ?? {})['Authorization']).toBe('Bearer new-token');
      return [200, { shop: {} }];
    });
    await client.get('/com/shop.json');
  });
});

describe('getShop resource', () => {
  let mock: MockAdapter;
  let client: HaravanClient;

  beforeEach(() => {
    client = new HaravanClient({
      shopDomain: 'test.myharavan.com',
      accessToken: 'token-abc',
      retry: { disabled: true },
      rateLimit: { disabled: true },
    });
    mock = new MockAdapter((client as unknown as { axios: typeof axios }).axios);
  });

  it('returns Shop unwrapped from { shop: ... }', async () => {
    mock.onGet('/com/shop.json').reply(200, {
      shop: {
        id: 12345,
        name: 'Pierre Cardin VN',
        email: 'admin@pc-vn.com',
        domain: 'pierre-cardin-vn.myharavan.com',
        currency: 'VND',
      },
    });

    const res = await getShop(client);
    expect(res.data.id).toBe(12345);
    expect(res.data.name).toBe('Pierre Cardin VN');
    expect(res.data.currency).toBe('VND');
  });
});
