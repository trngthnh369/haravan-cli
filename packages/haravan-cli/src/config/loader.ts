import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname } from 'node:path';
import yaml from 'js-yaml';
import { resolveConfigPaths, type ConfigPaths } from './paths.js';

export interface ProfileConfig {
  shop_domain: string;
  auth_method: 'private_app' | 'oauth';
  app_id?: string;
}

export interface HaravanConfig {
  current_profile?: string;
  profiles?: Record<string, ProfileConfig>;
}

const EMPTY_CONFIG: HaravanConfig = { current_profile: undefined, profiles: {} };

export async function loadConfig(paths: ConfigPaths = resolveConfigPaths()): Promise<HaravanConfig> {
  if (!existsSync(paths.configFile)) return { ...EMPTY_CONFIG };
  const raw = await readFile(paths.configFile, 'utf-8');
  const parsed = yaml.load(raw);
  if (parsed == null || typeof parsed !== 'object') return { ...EMPTY_CONFIG };
  const cfg = parsed as HaravanConfig;
  return {
    current_profile: cfg.current_profile,
    profiles: cfg.profiles ?? {},
  };
}

export async function saveConfig(config: HaravanConfig, paths: ConfigPaths = resolveConfigPaths()): Promise<void> {
  await mkdir(dirname(paths.configFile), { recursive: true });
  const yml = yaml.dump(config, { lineWidth: 120, noRefs: true, sortKeys: false });
  const tmp = `${paths.configFile}.tmp`;
  await writeFile(tmp, yml, { encoding: 'utf-8', mode: 0o600 });
  await rename(tmp, paths.configFile);
}

export function getProfile(config: HaravanConfig, name?: string): { name: string; profile: ProfileConfig } | null {
  const profileName = name ?? config.current_profile;
  if (!profileName) return null;
  const profile = config.profiles?.[profileName];
  if (!profile) return null;
  return { name: profileName, profile };
}

export function setProfile(config: HaravanConfig, name: string, profile: ProfileConfig): HaravanConfig {
  return {
    ...config,
    current_profile: config.current_profile ?? name,
    profiles: {
      ...(config.profiles ?? {}),
      [name]: profile,
    },
  };
}

export function removeProfile(config: HaravanConfig, name: string): HaravanConfig {
  const profiles = { ...(config.profiles ?? {}) };
  delete profiles[name];
  const current = config.current_profile === name ? undefined : config.current_profile;
  return { current_profile: current, profiles };
}
