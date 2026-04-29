export interface LineItem {
  id?: number;
  variant_id?: number;
  product_id?: number;
  title?: string;
  quantity: number;
  price?: string;
  sku?: string;
  vendor?: string;
  grams?: number;
  requires_shipping?: boolean;
  taxable?: boolean;
  [key: string]: unknown;
}

export interface OrderAddress {
  first_name?: string;
  last_name?: string;
  address1?: string;
  address2?: string;
  city?: string;
  province?: string;
  province_code?: string;
  country?: string;
  country_code?: string;
  phone?: string;
  zip?: string;
  [key: string]: unknown;
}

export interface Order {
  id: number;
  name: string;
  order_number?: number;
  email?: string;
  phone?: string;
  total_price: string;
  subtotal_price?: string;
  total_tax?: string;
  total_discounts?: string;
  currency?: string;
  financial_status?: 'pending' | 'authorized' | 'partially_paid' | 'paid' | 'partially_refunded' | 'refunded' | 'voided' | string;
  fulfillment_status?: 'fulfilled' | 'partial' | 'unshipped' | null | string;
  status?: 'open' | 'closed' | 'cancelled' | string;
  source_name?: string;
  cancelled_at?: string | null;
  cancel_reason?: string | null;
  closed_at?: string | null;
  created_at: string;
  updated_at: string;
  line_items?: LineItem[];
  billing_address?: OrderAddress;
  shipping_address?: OrderAddress;
  customer?: { id?: number; email?: string; first_name?: string; last_name?: string };
  note?: string;
  tags?: string;
  [key: string]: unknown;
}

export interface OrdersListResponse {
  orders: Order[];
}

export interface OrderResponse {
  order: Order;
}

export interface CountResponse {
  count: number;
}
