export { getShop } from './shop.js';
export { listOrders, countOrders, getOrder } from './orders.js';
export type { OrdersListParams } from './orders.js';
export {
  listProducts,
  countProducts,
  getProduct,
  listVariants,
  getVariant,
  countVariants,
} from './products.js';
export type { ProductsListParams } from './products.js';
export {
  listCustomers,
  searchCustomers,
  countCustomers,
  getCustomer,
  listCustomerAddresses,
  getCustomerAddress,
  listCustomerGroups,
} from './customers.js';
export type { CustomersListParams } from './customers.js';
export { listLocations, getLocation } from './inventory.js';

export {
  confirmOrder,
  closeOrder,
  openOrder,
  cancelOrder,
  updateOrder,
  updateProduct,
  updateCustomer,
  adjustInventory,
} from './mutations.js';
export type {
  OrderCancelReason,
  CancelOrderBody,
  OrderUpdateBody,
  ProductUpdateBody,
  CustomerUpdateBody,
  InventoryAdjustReason,
  InventoryAdjustLineItem,
  InventoryAdjustBody,
} from './mutations.js';
