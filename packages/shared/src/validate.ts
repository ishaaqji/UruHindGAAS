import { badRequest } from './errors.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function requireObject(body: unknown): Record<string, unknown> {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('body must be a JSON object');
  }
  return body as Record<string, unknown>;
}

export function requireString(
  value: unknown,
  field: string,
  opts: { min?: number; max?: number; trim?: boolean } = {},
): string {
  const { min = 1, max = 500, trim = true } = opts;
  if (typeof value !== 'string') throw badRequest(`${field} must be a string`);
  const text = trim ? value.trim() : value;
  if (text.length < min) throw badRequest(`${field} must be at least ${min} characters`);
  if (text.length > max) throw badRequest(`${field} must be at most ${max} characters`);
  return text;
}

export function requireEmail(value: unknown, field = 'email'): string {
  const email = requireString(value, field, { max: 254 }).toLowerCase();
  if (!EMAIL_RE.test(email)) throw badRequest(`${field} must be a valid email address`);
  return email;
}

export function optionalString(value: unknown, field: string, max = 500): string | null {
  if (value === undefined || value === null) return null;
  return requireString(value, field, { max });
}

export function requireOneOf<T extends string>(value: unknown, field: string, allowed: readonly T[]): T {
  const text = requireString(value, field, { max: 100 });
  if (!(allowed as readonly string[]).includes(text)) {
    throw badRequest(`${field} must be one of: ${allowed.join(', ')}`);
  }
  return text as T;
}

export function requireUuid(value: unknown, field: string): string {
  const text = requireString(value, field, { max: 64 });
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text)) {
    throw badRequest(`${field} must be a uuid`);
  }
  return text.toLowerCase();
}

/** Slugs are URL-safe and stable; they are the human handle for an org. */
export function requireSlug(value: unknown, field: string): string {
  const text = requireString(value, field, { max: 60 }).toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])$/.test(text)) {
    throw badRequest(`${field} must be 3-60 chars of lowercase letters, digits or hyphens`);
  }
  return text;
}
