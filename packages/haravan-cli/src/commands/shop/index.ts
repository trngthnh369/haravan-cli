import { Command } from 'commander';
import { buildShopGetCommand } from './get.js';

export function buildShopCommand(): Command {
  return new Command('shop')
    .description('Shop information')
    .addCommand(buildShopGetCommand());
}
