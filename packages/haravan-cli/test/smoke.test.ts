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
});
