import { Command } from 'commander';
import { buildAuthLoginCommand } from './login.js';
import { buildAuthStatusCommand } from './status.js';
import { buildAuthLogoutCommand } from './logout.js';

export function buildAuthCommand(): Command {
  return new Command('auth')
    .description('Manage Haravan authentication')
    .addCommand(buildAuthLoginCommand())
    .addCommand(buildAuthStatusCommand())
    .addCommand(buildAuthLogoutCommand());
}
