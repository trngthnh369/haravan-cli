import type { HaravanClient, HaravanResponse } from '../client.js';
import type {
  Product,
  ProductVariant,
  ProductsListResponse,
  ProductResponse,
  VariantsListResponse,
  VariantResponse,
} from '../types/product.js';
import type { CountResponse } from '../types/order.js';

export interface ProductsListParams {
  page?: number;
  limit?: number;
  since_id?: number;
  collection_id?: number;
  product_type?: string;
  vendor?: string;
  handle?: string;
  created_at_min?: string;
  created_at_max?: string;
  updated_at_min?: string;
  updated_at_max?: string;
  published_at_min?: string;
  published_at_max?: string;
  published_status?: 'published' | 'unpublished' | 'any';
  fields?: string;
}

export async function listProducts(
  client: HaravanClient,
  params: ProductsListParams = {},
): Promise<HaravanResponse<Product[]>> {
  const res = await client.get<ProductsListResponse>('/com/products.json', params as Record<string, unknown>);
  return { data: res.data.products ?? [], status: res.status, rateLimit: res.rateLimit };
}

export async function countProducts(
  client: HaravanClient,
  params: Omit<ProductsListParams, 'page' | 'limit' | 'since_id' | 'fields'> = {},
): Promise<HaravanResponse<number>> {
  const res = await client.get<CountResponse>('/com/products/count.json', params as Record<string, unknown>);
  return { data: res.data.count ?? 0, status: res.status, rateLimit: res.rateLimit };
}

export async function getProduct(
  client: HaravanClient,
  productId: number,
  params: { fields?: string } = {},
): Promise<HaravanResponse<Product>> {
  const res = await client.get<ProductResponse>(`/com/products/${productId}.json`, params as Record<string, unknown>);
  return { data: res.data.product, status: res.status, rateLimit: res.rateLimit };
}

export async function listVariants(
  client: HaravanClient,
  productId: number,
  params: { page?: number; limit?: number; fields?: string } = {},
): Promise<HaravanResponse<ProductVariant[]>> {
  const res = await client.get<VariantsListResponse>(
    `/com/products/${productId}/variants.json`,
    params as Record<string, unknown>,
  );
  return { data: res.data.variants ?? [], status: res.status, rateLimit: res.rateLimit };
}

export async function getVariant(
  client: HaravanClient,
  variantId: number,
  params: { fields?: string } = {},
): Promise<HaravanResponse<ProductVariant>> {
  const res = await client.get<VariantResponse>(`/com/variants/${variantId}.json`, params as Record<string, unknown>);
  return { data: res.data.variant, status: res.status, rateLimit: res.rateLimit };
}

export async function countVariants(
  client: HaravanClient,
  productId: number,
): Promise<HaravanResponse<number>> {
  const res = await client.get<CountResponse>(`/com/products/${productId}/variants/count.json`);
  return { data: res.data.count ?? 0, status: res.status, rateLimit: res.rateLimit };
}
