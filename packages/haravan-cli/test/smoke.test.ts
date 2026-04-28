import { describe, it, expect } from 'vitest';
import { buildProgram } from '../src/index.js';
import { ExitCode } from '../src/lib/exit-codes.js';

describe('haravan-cli smoke', () => {
  it('builds program with name `haravan`', () => {
    const program = buildProgram();
    expect(program.name()).toBe('haravan');
  });

  it('reports version 0.1.0', () => {
    const program = buildProgram();
    expect(program.version()).toBe('0.1.0');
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

  it('registers auth subcommand with login/status/logout', () => {
    const program = buildProgram();
    const auth = program.commands.find((c) => c.name() === 'auth');
    expect(auth).toBeDefined();
    const subs = auth?.commands.map((c) => c.name()) ?? [];
    expect(subs).toContain('login');
    expect(subs).toContain('status');
    expect(subs).toContain('logout');
  });

  it('registers shop subcommand with get', () => {
    const program = buildProgram();
    const shop = program.commands.find((c) => c.name() === 'shop');
    expect(shop).toBeDefined();
    const subs = shop?.commands.map((c) => c.name()) ?? [];
    expect(subs).toContain('get');
  });
});
