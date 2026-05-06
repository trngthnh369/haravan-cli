import { Command } from 'commander';
import { listLocations, getLocation } from '@trngthnh369/haravan-api-client';
import { runWithClient, handleCommandError, type CommonAuthOptions } from '../../lib/run-with-client.js';
import { withAuthFlags } from '../../lib/common-flags.js';
import { ExitCode } from '../../lib/exit-codes.js';
import { buildInventoryAdjustCommand } from './adjust.js';

export function buildInventoryCommand(): Command {
  const inventory = new Command('inventory').description('Inventory & locations');

  const locationsCmd = withAuthFlags(new Command('locations'))
    .description('List all stock locations')
    .action(async (opts: CommonAuthOptions) => {
      try {
        const data = await runWithClient(opts, async (client) => {
          const res = await listLocations(client);
          return res.data;
        });
        process.stdout.write(JSON.stringify(data, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });

  const locationGetCmd = withAuthFlags(new Command('location-get'))
    .description('Get a single location by ID')
    .argument('<id>', 'location ID', (v: string) => Number.parseInt(v, 10))
    .action(async (id: number, opts: CommonAuthOptions) => {
      try {
        const data = await runWithClient(opts, async (client) => {
          const res = await getLocation(client, id);
          return res.data;
        });
        process.stdout.write(JSON.stringify(data, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err) { handleCommandError(err); }
    });

  inventory.addCommand(locationsCmd);
  inventory.addCommand(locationGetCmd);
  inventory.addCommand(buildInventoryAdjustCommand());
  return inventory;
}
