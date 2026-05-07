export const VERSION = '0.1.1';

export function packageName(): string {
  return '@trngthnh369/haravan-api-client';
}

export { HaravanClient, HaravanError } from './client.js';
export type { HaravanClientOptions, HaravanResponse, RateLimitInfo, RequestOptions } from './client.js';

export { validateShopDomain, ShopDomainError } from './util/url.js';
export type { ValidatedShopDomain } from './util/url.js';

export {
  makeInitialSnapshot,
  estimateUsage,
  preflightSleepMs,
  applyServerHeader,
  decideRetry,
  sleep,
  paginateItems,
  collectAll,
} from './middleware/index.js';

export {
  computeOrdersSummary,
  computePriorComparison,
  computeTopProducts,
  computeRfm,
  median,
  p90,
  pctChange,
  priorPeriodIso,
  hoursBetween,
  toNumber,
  nowIso,
  daysAgoIso,
} from './smart/index.js';
export type {
  OrdersSummaryMetrics,
  OrdersSummaryComparison,
  TopProductRow,
  TopProductsOptions,
  CustomerInput,
  CustomerSegmentRecord,
  RfmSegment,
  RfmSummary,
  ComputeRfmOptions,
} from './smart/index.js';
export type {
  BucketSnapshot,
  RateLimitOptions,
  RetryOptions,
  RetryDecision,
  PaginationProgressEvent,
  PaginateOptions,
  PageFetcher,
} from './middleware/index.js';

export type {
  Shop,
  ShopResponse,
  Order,
  LineItem,
  OrderAddress,
  OrdersListResponse,
  OrderResponse,
  CountResponse,
  Product,
  ProductVariant,
  ProductImage,
  ProductOption,
  ProductsListResponse,
  ProductResponse,
  VariantsListResponse,
  VariantResponse,
  Customer,
  CustomerAddress,
  CustomersListResponse,
  CustomerResponse,
  CustomerAddressesListResponse,
  CustomerAddressResponse,
  CustomerGroupsResponse,
  Location,
  InventoryAdjustment,
  LocationsListResponse,
  InventoryAdjustmentsListResponse,
} from './types/index.js';

export {
  getShop,
  listOrders,
  countOrders,
  getOrder,
  listProducts,
  countProducts,
  getProduct,
  listVariants,
  getVariant,
  countVariants,
  listCustomers,
  searchCustomers,
  countCustomers,
  getCustomer,
  listCustomerAddresses,
  getCustomerAddress,
  listCustomerGroups,
  listLocations,
  getLocation,
  confirmOrder,
  closeOrder,
  openOrder,
  cancelOrder,
  updateOrder,
  updateProduct,
  updateCustomer,
  adjustInventory,
} from './resources/index.js';

export type {
  OrdersListParams,
  ProductsListParams,
  CustomersListParams,
  OrderCancelReason,
  CancelOrderBody,
  OrderUpdateBody,
  ProductUpdateBody,
  CustomerUpdateBody,
  InventoryAdjustReason,
  InventoryAdjustLineItem,
  InventoryAdjustBody,
} from './resources/index.js';
