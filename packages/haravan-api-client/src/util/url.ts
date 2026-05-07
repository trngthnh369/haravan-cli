/**
 * Validate Haravan shop domain to prevent token exfiltration.
 * Rejects arbitrary URLs — Bearer token must only go to Haravan-controlled hosts.
 */

const HARAVAN_API_HOST = 'apis.haravan.com';
const MYHARAVAN_SUFFIX = '.myharavan.com';

export interface ValidatedShopDomain {
  /** Canonical lowercase domain (e.g. "shop.myharavan.com"). */
  canonical: string;
  /** Base URL for HaravanClient (always https://apis.haravan.com). */
  baseUrl: string;
}

export class ShopDomainError extends Error {
  constructor(message: string, public readonly input: string) {
    super(message);
    this.name = 'ShopDomainError';
  }
}

/**
 * Accept:
 *  - "shop.myharavan.com" (preferred)
 *  - "https://shop.myharavan.com" (scheme stripped)
 *  - "apis.haravan.com" (rare, for direct API host)
 *  - Trailing slash, mixed case → normalized
 *
 * Reject:
 *  - http:// (plaintext)
 *  - Other hosts (evil.com, attacker.example, etc.)
 *  - javascript:, file:, data: schemes
 *  - Whitespace, control chars, NULL bytes
 */
export function validateShopDomain(input: string): ValidatedShopDomain {
  if (typeof input !== 'string') {
    throw new ShopDomainError('shop must be a string', String(input));
  }
  if (input.length === 0) {
    throw new ShopDomainError('shop is empty', input);
  }
  // Reject control chars, NULL, whitespace
  if (/[\x00-\x1F\x7F\s]/.test(input)) {
    throw new ShopDomainError('shop contains control or whitespace characters', input);
  }

  let normalized = input.trim().toLowerCase();

  // Reject dangerous schemes
  if (/^(javascript|file|data|ftp|gopher):/i.test(normalized)) {
    throw new ShopDomainError(`shop scheme not allowed: ${normalized.split(':')[0]}`, input);
  }

  // Reject http:// (plaintext token leak)
  if (normalized.startsWith('http://')) {
    throw new ShopDomainError('shop must use https — http:// would leak token in plaintext', input);
  }

  // Strip https:// scheme if present
  if (normalized.startsWith('https://')) {
    normalized = normalized.slice('https://'.length);
  }

  // Strip trailing slash + path
  const slashIdx = normalized.indexOf('/');
  if (slashIdx >= 0) normalized = normalized.slice(0, slashIdx);

  // Reject userinfo (check before port — userinfo contains : too)
  if (normalized.includes('@')) {
    throw new ShopDomainError('shop must not include userinfo', input);
  }

  // Strip port (we don't allow custom ports)
  const colonIdx = normalized.indexOf(':');
  if (colonIdx >= 0) {
    throw new ShopDomainError('shop must not include a port', input);
  }

  // Final check: domain must end with .myharavan.com OR be exactly apis.haravan.com
  const isMyharavan = normalized.endsWith(MYHARAVAN_SUFFIX) && normalized.length > MYHARAVAN_SUFFIX.length;
  const isApiHost = normalized === HARAVAN_API_HOST;

  if (!isMyharavan && !isApiHost) {
    throw new ShopDomainError(
      `shop must end with "${MYHARAVAN_SUFFIX}" or be "${HARAVAN_API_HOST}" — got "${normalized}"`,
      input,
    );
  }

  // Reject empty subdomain like ".myharavan.com"
  if (isMyharavan) {
    const sub = normalized.slice(0, normalized.length - MYHARAVAN_SUFFIX.length);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(sub)) {
      throw new ShopDomainError(
        `invalid subdomain "${sub}" — must match [a-z0-9][a-z0-9-]*`,
        input,
      );
    }
  }

  return {
    canonical: normalized,
    baseUrl: `https://${HARAVAN_API_HOST}`,
  };
}
