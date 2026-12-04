import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { badRequest } from '@gaas/shared';

/**
 * Password hashing with scrypt from Node core: no native dependency, no bcrypt
 * build step, and a documented parameter block stored alongside the hash so
 * parameters can be raised later without a flag day.
 */
const N = 16_384;
const R = 8;
const P = 1;
const KEY_LENGTH = 32;
const SALT_BYTES = 16;

export const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 200;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;

export interface ScryptParams {
  N: number;
  r: number;
  p: number;
}

function derive(password: string, salt: Buffer, keyLength: number, params: ScryptParams): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password.normalize('NFKC'),
      salt,
      keyLength,
      { N: params.N, r: params.r, p: params.p, maxmem: SCRYPT_MAXMEM },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
}

export function assertPasswordStrength(password: string): void {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw badRequest(`password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    throw badRequest(`password must be at most ${MAX_PASSWORD_LENGTH} characters`);
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    throw badRequest('password must contain at least one letter and one digit');
  }
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await derive(password, salt, KEY_LENGTH, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${key.toString('base64')}`;
}

interface ParsedHash {
  params: ScryptParams;
  salt: Buffer;
  expected: Buffer;
}

/** Rejects bounds that would make scrypt throw (or allocate absurd memory). */
function validParams(params: ScryptParams): boolean {
  const { N: n, r, p } = params;
  return (
    Number.isInteger(n) &&
    n >= 1024 &&
    n <= 1_048_576 &&
    (n & (n - 1)) === 0 &&
    Number.isInteger(r) &&
    r >= 1 &&
    r <= 32 &&
    Number.isInteger(p) &&
    p >= 1 &&
    p <= 16
  );
}

function parseHash(stored: string): ParsedHash | null {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return null;

  const [, nRaw, rRaw, pRaw, saltB64, keyB64] = parts as [
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  const params: ScryptParams = { N: Number(nRaw), r: Number(rRaw), p: Number(pRaw) };
  if (!validParams(params)) return null;

  const salt = Buffer.from(saltB64, 'base64');
  const expected = Buffer.from(keyB64, 'base64');
  if (salt.length < 8 || expected.length < 16 || expected.length > 64) return null;

  return { params, salt, expected };
}

/**
 * Verifies against a stored hash. When there is no user, no hash, or a hash
 * that does not parse, a dummy derivation still runs so the caller cannot
 * distinguish those cases from a wrong password by result or by timing.
 */
export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const parsed = stored === null ? null : parseHash(stored);
  if (!parsed) {
    await derive(password, Buffer.alloc(SALT_BYTES, 1), KEY_LENGTH, { N, r: R, p: P });
    return false;
  }

  try {
    const actual = await derive(password, parsed.salt, parsed.expected.length, parsed.params);
    return actual.length === parsed.expected.length && timingSafeEqual(actual, parsed.expected);
  } catch {
    return false;
  }
}
