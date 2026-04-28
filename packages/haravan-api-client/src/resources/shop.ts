import type { HaravanClient, HaravanResponse } from '../client.js';
import type { Shop, ShopResponse } from '../types/shop.js';

export async function getShop(client: HaravanClient): Promise<HaravanResponse<Shop>> {
  const res = await client.get<ShopResponse>('/admin/shop.json');
  return {
    data: res.data.shop,
    status: res.status,
    rateLimit: res.rateLimit,
  };
}
