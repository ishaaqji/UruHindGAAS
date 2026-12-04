import { createHash, randomBytes, randomUUID } from 'node:crypto';

/** 256 bits of entropy, base64url: 43 characters, safe in a header. */
export const SESSION_TOKEN_BYTES = 32;

export function generateSessionToken(): string {
  return randomBytes(SESSION_TOKEN_BYTES).toString('base64url');
}

/** Only the hash is ever persisted, so a database dump yields no live sessions. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function newId(): string {
  return randomUUID();
}
