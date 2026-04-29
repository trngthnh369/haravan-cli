import type { HaravanClient, HaravanResponse } from '../client.js';
import type {
  Customer,
  CustomerAddress,
  CustomersListResponse,
  CustomerResponse,
  CustomerAddressesListResponse,
  CustomerAddressResponse,
  CustomerGroupsResponse,
} from '../types/customer.js';
import type { CountResponse } from '../types/order.js';

export interface CustomersListParams {
  page?: number;
  limit?: number;
  since_id?: number;
  created_at_min?: string;
  created_at_max?: string;
  updated_at_min?: string;
  updated_at_max?: string;
  fields?: string;
}

export async function listCustomers(
  client: HaravanClient,
  params: CustomersListParams = {},
): Promise<HaravanResponse<Customer[]>> {
  const res = await client.get<CustomersListResponse>('/com/customers.json', params as Record<string, unknown>);
  return { data: res.data.customers ?? [], status: res.status, rateLimit: res.rateLimit };
}

export async function searchCustomers(
  client: HaravanClient,
  query: string,
  params: { page?: number; limit?: number; fields?: string } = {},
): Promise<HaravanResponse<Customer[]>> {
  const res = await client.get<CustomersListResponse>('/com/customers/search.json', {
    query,
    ...params,
  } as Record<string, unknown>);
  return { data: res.data.customers ?? [], status: res.status, rateLimit: res.rateLimit };
}

export async function countCustomers(
  client: HaravanClient,
  params: Omit<CustomersListParams, 'page' | 'limit' | 'since_id' | 'fields'> = {},
): Promise<HaravanResponse<number>> {
  const res = await client.get<CountResponse>('/com/customers/count.json', params as Record<string, unknown>);
  return { data: res.data.count ?? 0, status: res.status, rateLimit: res.rateLimit };
}

export async function getCustomer(
  client: HaravanClient,
  customerId: number,
  params: { fields?: string } = {},
): Promise<HaravanResponse<Customer>> {
  const res = await client.get<CustomerResponse>(`/com/customers/${customerId}.json`, params as Record<string, unknown>);
  return { data: res.data.customer, status: res.status, rateLimit: res.rateLimit };
}

export async function listCustomerAddresses(
  client: HaravanClient,
  customerId: number,
): Promise<HaravanResponse<CustomerAddress[]>> {
  const res = await client.get<CustomerAddressesListResponse>(
    `/com/customers/${customerId}/addresses.json`,
  );
  return { data: res.data.addresses ?? [], status: res.status, rateLimit: res.rateLimit };
}

export async function getCustomerAddress(
  client: HaravanClient,
  customerId: number,
  addressId: number,
): Promise<HaravanResponse<CustomerAddress>> {
  const res = await client.get<CustomerAddressResponse>(
    `/com/customers/${customerId}/addresses/${addressId}.json`,
  );
  return { data: res.data.customer_address, status: res.status, rateLimit: res.rateLimit };
}

export async function listCustomerGroups(
  client: HaravanClient,
): Promise<HaravanResponse<unknown[]>> {
  const res = await client.get<CustomerGroupsResponse>('/com/customer_groups.json');
  const groups = res.data.customer_groups ?? res.data.groups ?? [];
  return { data: groups, status: res.status, rateLimit: res.rateLimit };
}
