import { describe, it, expect } from 'vitest';
import { pluckFields } from '../src/lib/output-fields.js';

describe('pluckFields', () => {
  it('returns data unchanged when no fields', () => {
    const data = { a: 1, b: 2 };
    expect(pluckFields(data, undefined)).toEqual(data);
    expect(pluckFields(data, '')).toEqual(data);
  });

  it('plucks top-level keys', () => {
    const data = { id: 1, name: 'A', secret: 'x' };
    expect(pluckFields(data, 'id,name')).toEqual({ id: 1, name: 'A' });
  });

  it('plucks across array', () => {
    const data = [{ id: 1, name: 'A' }, { id: 2, name: 'B' }];
    expect(pluckFields(data, 'id')).toEqual([{ id: 1 }, { id: 2 }]);
  });

  it('plucks nested dot path', () => {
    const data = { id: 1, customer: { email: 'a@b.c', secret: 'x' } };
    expect(pluckFields(data, 'id,customer.email')).toEqual({
      id: 1,
      customer: { email: 'a@b.c' },
    });
  });
});
