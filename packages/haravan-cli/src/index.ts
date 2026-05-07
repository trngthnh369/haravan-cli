#!/usr/bin/env node
import { Command } from 'commander';
import { ExitCode } from './lib/exit-codes.js';
import { buildAuthCommand } from './commands/auth/index.js';
import { buildShopCommand } from './commands/shop/index.js';
import { buildProfileCommand } from './commands/profile/index.js';
import { buildConfigCommand } from './commands/config/index.js';
import { buildOrdersCommand } from './commands/orders/index.js';
import { buildProductsCommand } from './commands/products/index.js';
import { buildCustomersCommand } from './commands/customers/index.js';
import { buildInventoryCommand } from './commands/inventory/index.js';
import { buildSmartCommand } from './commands/smart/index.js';
import { buildDoctorCommand } from './commands/doctor.js';

const VERSION = '0.1.1';

export function buildProgram(): Command {
  const program = new Command();

  program
    .name('haravan')
    .description('Agent-only CLI for Haravan e-commerce')
    .version(VERSION, '-v, --version', 'output the current version')
    .helpOption('-h, --help', 'display help for command')
    .showHelpAfterError(false)
    .exitOverride();

  program.addCommand(buildAuthCommand());
  program.addCommand(buildProfileCommand());
  program.addCommand(buildConfigCommand());
  program.addCommand(buildShopCommand());
  program.addCommand(buildOrdersCommand());
  program.addCommand(buildProductsCommand());
  program.addCommand(buildCustomersCommand());
  program.addCommand(buildInventoryCommand());
  program.addCommand(buildSmartCommand());
  program.addCommand(buildDoctorCommand());

  return program;
}

async function main(argv: string[]): Promise<number> {
  const program = buildProgram();

  try {
    await program.parseAsync(argv);
    return ExitCode.OK;
  } catch (err: unknown) {
    const e = err as { code?: string; exitCode?: number; message?: string };

    if (e.code === 'commander.version' || e.code === 'commander.helpDisplayed' || e.code === 'commander.help') {
      return ExitCode.OK;
    }
    if (
      e.code === 'commander.unknownCommand' ||
      e.code === 'commander.missingArgument' ||
      e.code === 'commander.invalidArgument' ||
      e.code === 'commander.missingMandatoryOptionValue'
    ) {
      process.stderr.write(JSON.stringify({ event: 'error', level: 'error', code: 'E_CLI_INPUT', message: e.message ?? 'invalid input' }) + '\n');
      return ExitCode.INPUT_ERROR;
    }
    process.stderr.write(JSON.stringify({ event: 'error', level: 'error', code: 'E_INTERNAL', message: e.message ?? String(err) }) + '\n');
    return ExitCode.INTERNAL;
  }
}

const isMainModule = import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('haravan-cli/dist/index.js') || process.argv[1]?.endsWith('haravan-cli\\dist\\index.js');

if (isMainModule) {
  main(process.argv).then((code) => process.exit(code));
}
