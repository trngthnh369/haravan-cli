import { describe, it, expect, beforeEach } from 'vitest';
import MockAdapter from 'axios-mock-adapter';
import axios from 'axios';
import { HaravanClient } from '../src/client.js';
import {
  listOrders,
  countOrders,
  getOrder,
  listProducts,
  getProduct,
  listVariants,
  getVariant,
  listCustomers,
  searchCustomers,
  getCustomer,
  listCustomerAddresses,
  listLocations,
} from '../src/resources/index.js';

function setup() {
  const client = new HaravanClient({
    shopDomain: 'test.myharavan.com',
    accessToken: 'tok',
  });
  const mock = new MockAdapter((client as unknown as { axios: typeof axios }).axios);
  return { client, mock };
}

describe('orders resource', () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => { ctx = setup(); });

  it('listOrders unwraps { orders: [...] }', async () => {
    ctx.mock.onGet('/com/orders.json').reply(200, {
      orders: [{ id: 1, name: '#1001', total_price: '500000', created_at: 'x', updated_at: 'y' }],
    });
    const res = await listOrders(ctx.client);
    expect(res.data).toHaveLength(1);
    expect(res.data[0]?.name).toBe('#1001');
  });

  it('listOrders forwards params', async () => {
    ctx.mock.onGet('/com/orders.json').reply((cfg) => {
      expect(cfg.params).toMatchObject({ status: 'open', limit: 50 });
      return [200, { orders: [] }];
    });
    await listOrders(ctx.client, { status: 'open', limit: 50 });
  });

  it('countOrders returns count number', async () => {
    ctx.mock.onGet('/com/orders/count.json').reply(200, { count: 42 });
    const res = await countOrders(ctx.client);
    expect(res.data).toBe(42);
  });

  it('getOrder hits /com/orders/{id}.json', async () => {
    ctx.mock.onGet('/com/orders/123.json').reply(200, {
      order: { id: 123, name: '#123', total_price: '1', created_at: 'x', updated_at: 'y' },
    });
    const res = await getOrder(ctx.client, 123);
    expect(res.data.id).toBe(123);
  });
});

describe('products resource', () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => { ctx = setup(); });

  it('listProducts unwraps array', async () => {
    ctx.mock.onGet('/com/products.json').reply(200, {
      products: [{ id: 1, title: 'Áo PC', created_at: 'x', updated_at: 'y' }],
    });
    const res = await listProducts(ctx.client);
    expect(res.data[0]?.title).toBe('Áo PC');
  });

  it('getProduct hits correct path', async () => {
    ctx.mock.onGet('/com/products/77.json').reply(200, {
      product: { id: 77, title: 'X', created_at: 'x', updated_at: 'y' },
    });
    const res = await getProduct(ctx.client, 77);
    expect(res.data.id).toBe(77);
  });

  it('listVariants nested under product', async () => {
    ctx.mock.onGet('/com/products/5/variants.json').reply(200, { variants: [{ id: 99 }] });
    const res = await listVariants(ctx.client, 5);
    expect(res.data[0]?.id).toBe(99);
  });

  it('getVariant standalone path', async () => {
    ctx.mock.onGet('/com/variants/99.json').reply(200, { variant: { id: 99 } });
    const res = await getVariant(ctx.client, 99);
    expect(res.data.id).toBe(99);
  });
});

describe('customers resource', () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => { ctx = setup(); });

  it('listCustomers unwraps array', async () => {
    ctx.mock.onGet('/com/customers.json').reply(200, {
      customers: [{ id: 1, email: 'a@b.c', created_at: 'x', updated_at: 'y' }],
    });
    const res = await listCustomers(ctx.client);
    expect(res.data).toHaveLength(1);
  });

  it('searchCustomers passes query param', async () => {
    ctx.mock.onGet('/com/customers/search.json').reply((cfg) => {
      expect(cfg.params?.['query']).toBe('thinh');
      return [200, { customers: [] }];
    });
    await searchCustomers(ctx.client, 'thinh');
  });

  it('getCustomer hits id path', async () => {
    ctx.mock.onGet('/com/customers/77.json').reply(200, {
      customer: { id: 77, email: 'a@b.c', created_at: 'x', updated_at: 'y' },
    });
    const res = await getCustomer(ctx.client, 77);
    expect(res.data.id).toBe(77);
  });

  it('listCustomerAddresses unwraps addresses', async () => {
    ctx.mock.onGet('/com/customers/1/addresses.json').reply(200, {
      addresses: [{ id: 10, customer_id: 1 }],
    });
    const res = await listCustomerAddresses(ctx.client, 1);
    expect(res.data[0]?.id).toBe(10);
  });
});

describe('inventory resource', () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => { ctx = setup(); });

  it('listLocations unwraps array', async () => {
    ctx.mock.onGet('/com/locations.json').reply(200, {
      locations: [{ id: 1, name: 'Kho HCM' }, { id: 2, name: 'Kho HN' }],
    });
    const res = await listLocations(ctx.client);
    expect(res.data).toHaveLength(2);
    expect(res.data[1]?.name).toBe('Kho HN');
  });
});
