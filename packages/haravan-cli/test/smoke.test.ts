import { describe, it, expect } from 'vitest';
import { buildProgram } from '../src/index.js';
import { ExitCode } from '../src/lib/exit-codes.js';

describe('haravan-cli smoke', () => {
  it('builds program with name `haravan`', () => {
    const program = buildProgram();
    expect(program.name()).toBe('haravan');
  });

  it('reports version 0.1.1', () => {
    const program = buildProgram();
    expect(program.version()).toBe('0.1.1');
  });

  it('exit codes have correct semantic values', () => {
    expect(ExitCode.OK).toBe(0);
    expect(ExitCode.API_ERROR).toBe(1);
    expect(ExitCode.AUTH_ERROR).toBe(2);
    expect(ExitCode.INPUT_ERROR).toBe(3);
    expect(ExitCode.NETWORK_ERROR).toBe(4);
    expect(ExitCode.INTERNAL).toBe(5);
    expect(ExitCode.SIGINT).toBe(130);
  });

  it('registers all top-level topics', () => {
    const program = buildProgram();
    const topics = program.commands.map((c) => c.name());
    expect(topics).toEqual(expect.arrayContaining([
      'auth', 'profile', 'config', 'shop', 'orders', 'products', 'customers', 'inventory',
    ]));
  });

  it('auth has login/status/logout/refresh', () => {
    const program = buildProgram();
    const auth = program.commands.find((c) => c.name() === 'auth');
    const subs = auth?.commands.map((c) => c.name()) ?? [];
    expect(subs).toEqual(expect.arrayContaining(['login', 'status', 'logout', 'refresh']));
  });

  it('auth login has both --token and --oauth flags', () => {
    const program = buildProgram();
    const login = program.commands.find((c) => c.name() === 'auth')?.commands.find((c) => c.name() === 'login');
    expect(login).toBeDefined();
    const flagNames = (login?.options ?? []).map((o) => o.long);
    expect(flagNames).toEqual(expect.arrayContaining(['--token', '--shop', '--oauth', '--app-id', '--app-secret']));
  });

  it('orders has list/get/count', () => {
    const program = buildProgram();
    const orders = program.commands.find((c) => c.name() === 'orders');
    const subs = orders?.commands.map((c) => c.name()) ?? [];
    expect(subs).toEqual(expect.arrayContaining(['list', 'get', 'count']));
  });

  it('products has list/get/count + variants subtree', () => {
    const program = buildProgram();
    const products = program.commands.find((c) => c.name() === 'products');
    const subs = products?.commands.map((c) => c.name()) ?? [];
    expect(subs).toEqual(expect.arrayContaining(['list', 'get', 'count', 'variants']));
    const variants = products?.commands.find((c) => c.name() === 'variants');
    const variantSubs = variants?.commands.map((c) => c.name()) ?? [];
    expect(variantSubs).toEqual(expect.arrayContaining(['list', 'get', 'count']));
  });

  it('customers has list/search/get/count/groups + addresses subtree', () => {
    const program = buildProgram();
    const customers = program.commands.find((c) => c.name() === 'customers');
    const subs = customers?.commands.map((c) => c.name()) ?? [];
    expect(subs).toEqual(expect.arrayContaining(['list', 'search', 'get', 'count', 'groups', 'addresses']));
  });

  it('profile has list/current/switch/remove', () => {
    const program = buildProgram();
    const profile = program.commands.find((c) => c.name() === 'profile');
    const subs = profile?.commands.map((c) => c.name()) ?? [];
    expect(subs).toEqual(expect.arrayContaining(['list', 'current', 'switch', 'remove']));
  });
});
