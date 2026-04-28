import { describe, it, expect } from 'vitest';
import { resolveConfigPaths } from '../src/config/paths.js';
import { setProfile, removeProfile, getProfile, type HaravanConfig } from '../src/config/loader.js';

describe('resolveConfigPaths', () => {
  it('uses XDG on linux (regex match — path.join uses platform separator)', () => {
    const paths = resolveConfigPaths({ XDG_CONFIG_HOME: '/x/cfg', XDG_CACHE_HOME: '/x/cache' }, 'linux');
    expect(paths.configDir).toMatch(/[\\/]x[\\/]cfg[\\/]haravan-cli$/);
    expect(paths.configFile).toMatch(/haravan-cli[\\/]config\.yml$/);
    expect(paths.cacheDir).toMatch(/[\\/]x[\\/]cache[\\/]haravan-cli$/);
  });

  it('falls back to ~/.config on linux without XDG', () => {
    const paths = resolveConfigPaths({}, 'linux');
    expect(paths.configDir).toMatch(/[\\/]\.config[\\/]haravan-cli$/);
  });

  it('uses APPDATA on win32', () => {
    const paths = resolveConfigPaths({ APPDATA: 'C:\\Users\\u\\AppData\\Roaming', LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local' }, 'win32');
    expect(paths.configDir).toMatch(/AppData[\\/]Roaming[\\/]haravan-cli$/);
    expect(paths.cacheDir).toMatch(/AppData[\\/]Local[\\/]haravan-cli[\\/]cache$/);
  });
});

describe('config profile helpers', () => {
  it('setProfile sets current_profile when none', () => {
    const cfg: HaravanConfig = {};
    const updated = setProfile(cfg, 'pc', { shop_domain: 'pc.myharavan.com', auth_method: 'private_app' });
    expect(updated.current_profile).toBe('pc');
    expect(updated.profiles?.['pc']?.shop_domain).toBe('pc.myharavan.com');
  });

  it('setProfile keeps existing current_profile', () => {
    const cfg: HaravanConfig = { current_profile: 'pc', profiles: { pc: { shop_domain: 'pc.myharavan.com', auth_method: 'private_app' } } };
    const updated = setProfile(cfg, 'test', { shop_domain: 'test.myharavan.com', auth_method: 'oauth' });
    expect(updated.current_profile).toBe('pc');
    expect(updated.profiles?.['test']?.auth_method).toBe('oauth');
  });

  it('removeProfile removes & clears current if matched', () => {
    const cfg: HaravanConfig = { current_profile: 'pc', profiles: { pc: { shop_domain: 'pc.myharavan.com', auth_method: 'private_app' } } };
    const updated = removeProfile(cfg, 'pc');
    expect(updated.current_profile).toBeUndefined();
    expect(updated.profiles?.['pc']).toBeUndefined();
  });

  it('getProfile returns named or current', () => {
    const cfg: HaravanConfig = { current_profile: 'pc', profiles: { pc: { shop_domain: 'pc.myharavan.com', auth_method: 'private_app' } } };
    expect(getProfile(cfg)?.name).toBe('pc');
    expect(getProfile(cfg, 'unknown')).toBeNull();
  });
});
