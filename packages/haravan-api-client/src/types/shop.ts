export interface Shop {
  id: number;
  name: string;
  email: string;
  domain: string;
  myharavan_domain?: string;
  shop_owner?: string;
  phone?: string;
  address1?: string;
  city?: string;
  province?: string;
  country?: string;
  country_code?: string;
  zip?: string;
  currency?: string;
  timezone?: string;
  iana_timezone?: string;
  money_format?: string;
  weight_unit?: string;
  plan_name?: string;
  created_at?: string;
  updated_at?: string;
  [key: string]: unknown;
}

export interface ShopResponse {
  shop: Shop;
}
