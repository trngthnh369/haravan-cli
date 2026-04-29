export interface Location {
  id: number;
  name: string;
  address1?: string;
  city?: string;
  province?: string;
  country?: string;
  country_code?: string;
  phone?: string;
  zip?: string;
  active?: boolean;
  legacy?: boolean;
  created_at?: string;
  updated_at?: string;
  [key: string]: unknown;
}

export interface InventoryAdjustment {
  id: number;
  variant_id?: number;
  location_id?: number;
  available?: number;
  available_adjustment?: number;
  reason?: string;
  created_at?: string;
  updated_at?: string;
  [key: string]: unknown;
}

export interface LocationsListResponse {
  locations: Location[];
}

export interface InventoryAdjustmentsListResponse {
  inventory_adjustments?: InventoryAdjustment[];
  adjustments?: InventoryAdjustment[];
}
