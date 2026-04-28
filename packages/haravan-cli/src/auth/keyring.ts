const SERVICE = 'haravan-cli';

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
    return creds.map((c) => c.account);
  } catch {
    return [];
  }
}

export function resetKeyringCacheForTesting(): void {
  cachedKeytar = undefined;
}
