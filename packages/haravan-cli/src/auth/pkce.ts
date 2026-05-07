import crypto from 'node:crypto';

export interface PkcePair {
  verifier: string;
  challenge: string;
  method: 'S256';
}

/**
 * Generate PKCE code_verifier + code_challenge per RFC 7636.
 * Verifier: 32 random bytes base64url-encoded (43 chars).
 * Challenge: SHA-256 of verifier, base64url-encoded.
 */
export function generatePkce(): PkcePair {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge, method: 'S256' };
}
