import type { HaravanClient, HaravanResponse } from '../client.js';
import type { Order, OrdersListResponse, OrderResponse, CountResponse } from '../types/order.js';

export interface OrdersListParams {
  page?: number;
  limit?: number;
  since_id?: number;
  status?: 'open' | 'closed' | 'cancelled' | 'any';
  financial_status?: string;
  fulfillment_status?: string;
  created_at_min?: string;
  created_at_max?: string;
  updated_at_min?: string;
  updated_at_max?: string;
  fields?: string;
}

export async function listOrders(
  client: HaravanClient,
  params: OrdersListParams = {},
): Promise<HaravanResponse<Order[]>> {
  const res = await client.get<OrdersListResponse>('/com/orders.json', params as Record<string, unknown>);
  return { data: res.data.orders ?? [], status: res.status, rateLimit: res.rateLimit };
}

export async function countOrders(
  client: HaravanClient,
  params: Omit<OrdersListParams, 'page' | 'limit' | 'since_id' | 'fields'> = {},
): Promise<HaravanResponse<number>> {
  const res = await client.get<CountResponse>('/com/orders/count.json', params as Record<string, unknown>);
  return { data: res.data.count ?? 0, status: res.status, rateLimit: res.rateLimit };
}

export async function getOrder(
  client: HaravanClient,
  orderId: number,
  params: { fields?: string } = {},
): Promise<HaravanResponse<Order>> {
  const res = await client.get<OrderResponse>(`/com/orders/${orderId}.json`, params as Record<string, unknown>);
  return { data: res.data.order, status: res.status, rateLimit: res.rateLimit };
}
