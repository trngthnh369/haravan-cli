import { Command } from 'commander';
import { buildAuthLoginCommand } from './login.js';
import { buildAuthStatusCommand } from './status.js';
import { buildAuthLogoutCommand } from './logout.js';
import { buildAuthRefreshCommand } from './refresh.js';

export function buildAuthCommand(): Command {
  return new Command('auth')
    .description('Manage Haravan authentication (private app token or OAuth 2.0)')
    .addCommand(buildAuthLoginCommand())
    .addCommand(buildAuthStatusCommand())
    .addCommand(buildAuthLogoutCommand())
    .addCommand(buildAuthRefreshCommand());
}
