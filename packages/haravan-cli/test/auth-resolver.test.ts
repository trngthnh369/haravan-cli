import { describe, it, expect } from 'vitest';
import { resolveAuth, AuthResolutionError } from '../src/auth/resolver.js';

describe('resolveAuth — priority order', () => {
  it('1. flag wins over env', async () => {
    const res = await resolveAuth({
      flagToken: 'flag-token',
      flagShop: 'flag.myharavan.com',
      env: { HARAVAN_ACCESS_TOKEN: 'env-token', HARAVAN_SHOP_DOMAIN: 'env.myharavan.com' },
    });
    expect(res.source).toBe('flag');
    expect(res.accessToken).toBe('flag-token');
    expect(res.shopDomain).toBe('flag.myharavan.com');
  });

  it('2. env wins when no flag', async () => {
    const res = await resolveAuth({
      env: { HARAVAN_ACCESS_TOKEN: 'env-token', HARAVAN_SHOP_DOMAIN: 'env.myharavan.com' },
    });
    expect(res.source).toBe('env');
    expect(res.accessToken).toBe('env-token');
  });

  it('throws AuthResolutionError when explicit profile does not exist', async () => {
    await expect(
      resolveAuth({ env: {}, flagProfile: '__nonexistent_profile_for_testing__' }),
    ).rejects.toThrow(AuthResolutionError);
  });
});
