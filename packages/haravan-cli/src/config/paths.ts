import { homedir } from 'node:os';
import { join } from 'node:path';

export interface ConfigPaths {
  configDir: string;
  configFile: string;
  cacheDir: string;
}

export function resolveConfigPaths(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): ConfigPaths {
  let configDir: string;
  let cacheDir: string;

  if (platform === 'win32') {
    const appData = env['APPDATA'] ?? join(homedir(), 'AppData', 'Roaming');
    const localAppData = env['LOCALAPPDATA'] ?? join(homedir(), 'AppData', 'Local');
    configDir = join(appData, 'haravan-cli');
    cacheDir = join(localAppData, 'haravan-cli', 'cache');
  } else {
    const xdgConfig = env['XDG_CONFIG_HOME'] ?? join(homedir(), '.config');
    const xdgCache = env['XDG_CACHE_HOME'] ?? join(homedir(), '.cache');
    configDir = join(xdgConfig, 'haravan-cli');
    cacheDir = join(xdgCache, 'haravan-cli');
  }

  return {
    configDir,
    configFile: join(configDir, 'config.yml'),
    cacheDir,
  };
}
