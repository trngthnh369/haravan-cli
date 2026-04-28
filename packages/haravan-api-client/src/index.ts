export const VERSION = '0.1.0';

export function packageName(): string {
  return '@trngthnh369/haravan-api-client';
}

export { HaravanClient, HaravanError } from './client.js';
export type { HaravanClientOptions, HaravanResponse, RateLimitInfo } from './client.js';
export type { Shop, ShopResponse } from './types/shop.js';
export { getShop } from './resources/shop.js';
