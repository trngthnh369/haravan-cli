const SERVICE = 'haravan-cli';
const REFRESH_SUFFIX = ':refresh';
const APP_SECRET_SUFFIX = ':app-secret';

interface KeytarLike {
  setPassword(service: string, account: string, password: string): Promise<void>;
  getPassword(service: string, account: string): Promise<string | null>;
  deletePassword(service: string, account: string): Promise<boolean>;
  findCredentials(service: string): Promise<Array<{ account: string; password: string }>>;
}

let cachedKeytar: KeytarLike | null | undefined;

async function loadKeytar(): Promise<KeytarLike | null> {
  if (cachedKeytar !== undefined) return cachedKeytar;
  try {
    const mod = (await import('keytar')) as unknown as { default?: KeytarLike } & KeytarLike;
    cachedKeytar = (mod.default ?? mod) as KeytarLike;
    return cachedKeytar;
  } catch {
    cachedKeytar = null;
    return null;
  }
}

export async function isKeyringAvailable(): Promise<boolean> {
  const k = await loadKeytar();
  if (!k) return false;
  try {
    await k.findCredentials(SERVICE);
    return true;
  } catch {
    return false;
  }
}

export async function setKeyringToken(profileName: string, token: string): Promise<void> {
  const k = await loadKeytar();
  if (!k) throw new Error('keytar unavailable on this platform — fallback to env var or config');
  await k.setPassword(SERVICE, profileName, token);
}

export async function getKeyringToken(profileName: string): Promise<string | null> {
  const k = await loadKeytar();
  if (!k) return null;
  try {
    return await k.getPassword(SERVICE, profileName);
  } catch {
    return null;
  }
}

export async function deleteKeyringToken(profileName: string): Promise<boolean> {
  const k = await loadKeytar();
  if (!k) return false;
  try {
    return await k.deletePassword(SERVICE, profileName);
  } catch {
    return false;
  }
}

export async function listKeyringAccounts(): Promise<string[]> {
  const k = await loadKeytar();
  if (!k) return [];
  try {
    const creds = await k.findCredentials(SERVICE);
    return creds
      .map((c) => c.account)
      .filter((acc) => !acc.endsWith(REFRESH_SUFFIX) && !acc.endsWith(APP_SECRET_SUFFIX));
  } catch {
    return [];
  }
}

export async function setKeyringRefreshToken(profileName: string, refreshToken: string): Promise<void> {
  const k = await loadKeytar();
  if (!k) throw new Error('keytar unavailable on this platform');
  await k.setPassword(SERVICE, `${profileName}${REFRESH_SUFFIX}`, refreshToken);
}

export async function getKeyringRefreshToken(profileName: string): Promise<string | null> {
  const k = await loadKeytar();
  if (!k) return null;
  try {
    return await k.getPassword(SERVICE, `${profileName}${REFRESH_SUFFIX}`);
  } catch {
    return null;
  }
}

export async function deleteKeyringRefreshToken(profileName: string): Promise<boolean> {
  const k = await loadKeytar();
  if (!k) return false;
  try {
    return await k.deletePassword(SERVICE, `${profileName}${REFRESH_SUFFIX}`);
  } catch {
    return false;
  }
}

export async function setKeyringAppSecret(profileName: string, appSecret: string): Promise<void> {
  const k = await loadKeytar();
  if (!k) throw new Error('keytar unavailable on this platform');
  await k.setPassword(SERVICE, `${profileName}${APP_SECRET_SUFFIX}`, appSecret);
}

export async function getKeyringAppSecret(profileName: string): Promise<string | null> {
  const k = await loadKeytar();
  if (!k) return null;
  try {
    return await k.getPassword(SERVICE, `${profileName}${APP_SECRET_SUFFIX}`);
  } catch {
    return null;
  }
}

export async function deleteKeyringAppSecret(profileName: string): Promise<boolean> {
  const k = await loadKeytar();
  if (!k) return false;
  try {
    return await k.deletePassword(SERVICE, `${profileName}${APP_SECRET_SUFFIX}`);
  } catch {
    return false;
  }
}

/** Delete primary token + refresh + app-secret for a profile. */
export async function deleteAllKeyringEntriesForProfile(profileName: string): Promise<{ token: boolean; refresh: boolean; appSecret: boolean }> {
  const [token, refresh, appSecret] = await Promise.all([
    deleteKeyringToken(profileName),
    deleteKeyringRefreshToken(profileName),
    deleteKeyringAppSecret(profileName),
  ]);
  return { token, refresh, appSecret };
}

export function resetKeyringCacheForTesting(): void {
  cachedKeytar = undefined;
}
