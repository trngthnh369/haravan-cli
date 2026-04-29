export interface CustomerAddress {
  id?: number;
  customer_id?: number;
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
  default?: boolean;
  [key: string]: unknown;
}

export interface Customer {
  id: number;
  email?: string;
  phone?: string;
  first_name?: string;
  last_name?: string;
  orders_count?: number;
  total_spent?: string;
  state?: 'enabled' | 'disabled' | 'invited' | string;
  verified_email?: boolean;
  accepts_marketing?: boolean;
  tags?: string;
  note?: string;
  created_at: string;
  updated_at: string;
  default_address?: CustomerAddress;
  addresses?: CustomerAddress[];
  [key: string]: unknown;
}

export interface CustomersListResponse {
  customers: Customer[];
}

export interface CustomerResponse {
  customer: Customer;
}

export interface CustomerAddressesListResponse {
  addresses: CustomerAddress[];
}

export interface CustomerAddressResponse {
  customer_address: CustomerAddress;
}

export interface CustomerGroupsResponse {
  customer_groups?: unknown[];
  groups?: unknown[];
}
