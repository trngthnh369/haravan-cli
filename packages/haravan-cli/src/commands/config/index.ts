import { Command } from 'commander';
import { resolveConfigPaths } from '../../config/paths.js';
import { loadConfig } from '../../config/loader.js';
import { emitErrorEnvelope } from '../../lib/error-envelope.js';
import { ExitCode } from '../../lib/exit-codes.js';

export function buildConfigCommand(): Command {
  const cfg = new Command('config').description('Inspect Haravan-CLI configuration paths and values');

  cfg
    .command('list')
    .description('Show config file path + parsed config + cache dir')
    .action(async () => {
      try {
        const paths = resolveConfigPaths();
        const config = await loadConfig(paths);
        process.stdout.write(JSON.stringify({
          paths,
          config,
        }, null, 2) + '\n');
        process.exit(ExitCode.OK);
      } catch (err: unknown) {
        emitErrorEnvelope('E_INTERNAL', (err as Error).message ?? 'config list failed');
        process.exit(ExitCode.INTERNAL);
      }
    });

  cfg
    .command('paths')
    .description('Show config + cache directory paths only')
    .action(() => {
      const paths = resolveConfigPaths();
      process.stdout.write(JSON.stringify(paths, null, 2) + '\n');
      process.exit(ExitCode.OK);
    });

  return cfg;
}
