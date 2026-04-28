import { describe, it, expect } from 'vitest';
import { VERSION, packageName } from '../src/index.js';

describe('haravan-api-client smoke', () => {
  it('exports VERSION', () => {
    expect(VERSION).toBe('0.1.0');
  });

  it('exports packageName()', () => {
    expect(packageName()).toBe('@trngthnh369/haravan-api-client');
  });
});
