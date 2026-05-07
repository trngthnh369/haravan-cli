/**
 * Per-profile refresh mutex — prevents concurrent refresh storm.
 * If 10 commands hit 401 simultaneously, only 1 actual refresh request fires.
 */

const inflight = new Map<string, Promise<string | null>>();

/**
 * Run `doRefresh` exactly once per profile while a previous attempt is in-flight.
 * All concurrent callers await the same Promise.
 */
export async function refreshOnce(
  profileName: string,
  doRefresh: () => Promise<string | null>,
): Promise<string | null> {
  const existing = inflight.get(profileName);
  if (existing) return existing;

  const promise = (async () => {
    try {
      return await doRefresh();
    } finally {
      inflight.delete(profileName);
    }
  })();
  inflight.set(profileName, promise);
  return promise;
}

/** Test helper — clear all in-flight refresh promises. */
export function _resetRefreshMutexForTesting(): void {
  inflight.clear();
}
