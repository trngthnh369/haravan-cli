import type { HaravanClient, HaravanResponse } from '../client.js';
import type { Order, OrderResponse } from '../types/order.js';
import type { Product, ProductResponse } from '../types/product.js';
import type { Customer, CustomerResponse } from '../types/customer.js';
import type { InventoryAdjustment } from '../types/inventory.js';

// ===== Orders =====

export type OrderCancelReason = 'customer' | 'fraud' | 'inventory' | 'declined' | 'other';

export interface CancelOrderBody {
  reason?: OrderCancelReason;
  email?: boolean;
  restock?: boolean;
}

export async function confirmOrder(client: HaravanClient, orderId: number): Promise<HaravanResponse<Order>> {
  const res = await client.post<OrderResponse>(`/com/orders/${orderId}/confirm.json`, {});
  return { data: res.data.order, status: res.status, rateLimit: res.rateLimit };
}

export async function closeOrder(client: HaravanClient, orderId: number): Promise<HaravanResponse<Order>> {
  const res = await client.post<OrderResponse>(`/com/orders/${orderId}/close.json`, {});
  return { data: res.data.order, status: res.status, rateLimit: res.rateLimit };
}

export async function openOrder(client: HaravanClient, orderId: number): Promise<HaravanResponse<Order>> {
  const res = await client.post<OrderResponse>(`/com/orders/${orderId}/open.json`, {});
  return { data: res.data.order, status: res.status, rateLimit: res.rateLimit };
}

export async function cancelOrder(
  client: HaravanClient,
  orderId: number,
  body: CancelOrderBody = {},
): Promise<HaravanResponse<Order>> {
  const res = await client.post<OrderResponse>(`/com/orders/${orderId}/cancel.json`, body);
  return { data: res.data.order, status: res.status, rateLimit: res.rateLimit };
}

export interface OrderUpdateBody {
  note?: string;
  tags?: string;
  email?: string;
  phone?: string;
  note_attributes?: Array<{ name: string; value: string }>;
  [key: string]: unknown;
}

export async function updateOrder(
  client: HaravanClient,
  orderId: number,
  body: OrderUpdateBody,
): Promise<HaravanResponse<Order>> {
  const res = await client.put<OrderResponse>(`/com/orders/${orderId}.json`, { order: body });
  return { data: res.data.order, status: res.status, rateLimit: res.rateLimit };
}

// ===== Products =====

export interface ProductUpdateBody {
  title?: string;
  body_html?: string;
  vendor?: string;
  product_type?: string;
  tags?: string;
  published?: boolean;
  handle?: string;
  [key: string]: unknown;
}

export async function updateProduct(
  client: HaravanClient,
  productId: number,
  body: ProductUpdateBody,
): Promise<HaravanResponse<Product>> {
  const res = await client.put<ProductResponse>(`/com/products/${productId}.json`, { product: body });
  return { data: res.data.product, status: res.status, rateLimit: res.rateLimit };
}

// ===== Customers =====

export interface CustomerUpdateBody {
  email?: string;
  phone?: string;
  first_name?: string;
  last_name?: string;
  note?: string;
  tags?: string;
  accepts_marketing?: boolean;
  [key: string]: unknown;
}

export async function updateCustomer(
  client: HaravanClient,
  customerId: number,
  body: CustomerUpdateBody,
): Promise<HaravanResponse<Customer>> {
  const res = await client.put<CustomerResponse>(`/com/customers/${customerId}.json`, { customer: body });
  return { data: res.data.customer, status: res.status, rateLimit: res.rateLimit };
}

// ===== Inventory =====

export type InventoryAdjustReason =
  | 'newproduct'
  | 'returned'
  | 'productionofgoods'
  | 'damaged'
  | 'shrinkage'
  | 'promotion'
  | 'transfer';

export interface InventoryAdjustLineItem {
  product_id: number;
  product_variant_id: number;
  quantity: number;
}

export interface InventoryAdjustBody {
  location_id: number;
  type?: 'adjust' | 'set';
  reason?: InventoryAdjustReason;
  note?: string;
  tags?: string;
  line_items: InventoryAdjustLineItem[];
}

export async function adjustInventory(
  client: HaravanClient,
  body: InventoryAdjustBody,
): Promise<HaravanResponse<InventoryAdjustment | unknown>> {
  if (body.line_items.length === 0) {
    throw new Error('inventory adjust requires at least 1 line_item');
  }
  if (body.line_items.length > 200) {
    throw new Error('inventory adjust accepts max 200 line_items per request');
  }
  const res = await client.post<{ adjustment?: InventoryAdjustment; inventory_adjustment?: InventoryAdjustment }>(
    '/com/inventories/adjustorset.json',
    body,
  );
  const adjustment = res.data.adjustment ?? res.data.inventory_adjustment ?? res.data;
  return { data: adjustment, status: res.status, rateLimit: res.rateLimit };
}
