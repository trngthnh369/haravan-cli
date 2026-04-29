export interface ProductImage {
  id?: number;
  src: string;
  position?: number;
  alt?: string | null;
  [key: string]: unknown;
}

export interface ProductVariant {
  id: number;
  product_id?: number;
  title?: string;
  sku?: string;
  price?: string;
  compare_at_price?: string | null;
  inventory_quantity?: number;
  inventory_management?: string | null;
  inventory_policy?: string;
  weight?: number;
  weight_unit?: string;
  barcode?: string;
  position?: number;
  option1?: string | null;
  option2?: string | null;
  option3?: string | null;
  created_at?: string;
  updated_at?: string;
  [key: string]: unknown;
}

export interface ProductOption {
  id?: number;
  product_id?: number;
  name: string;
  position?: number;
  values?: string[];
}

export interface Product {
  id: number;
  title: string;
  body_html?: string | null;
  vendor?: string;
  product_type?: string;
  handle?: string;
  tags?: string;
  published?: boolean;
  published_scope?: string;
  published_at?: string | null;
  created_at: string;
  updated_at: string;
  variants?: ProductVariant[];
  images?: ProductImage[];
  options?: ProductOption[];
  [key: string]: unknown;
}

export interface ProductsListResponse {
  products: Product[];
}

export interface ProductResponse {
  product: Product;
}

export interface VariantsListResponse {
  variants: ProductVariant[];
}

export interface VariantResponse {
  variant: ProductVariant;
}
