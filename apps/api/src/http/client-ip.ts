import { isIP } from 'node:net';

/**
 * Client address resolution for requests behind a reverse proxy.
 *
 * `X-Forwarded-For` is client-controlled unless the immediate peer is a proxy
 * we trust. Trusting the header unconditionally (as the first version of the
 * lead endpoint did) lets any caller pick their own rate-limit identity.
 *
 * Rule: read the header only when the socket peer is in TRUSTED_PROXIES, then
 * walk the chain from the right, skipping trusted hops. The first untrusted
 * address is the client; anything the client itself prepended is never used.
 */
export function parseTrustedProxies(raw: string | undefined): string[] {
  const value = raw === undefined || raw.trim() === '' ? '127.0.0.1,::1' : raw;
  return value
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

export function normalizeAddress(value: string | null | undefined): string | null {
  if (!value) return null;
  let address = value.trim();
  if (address.startsWith('::ffff:')) address = address.slice(7);
  if (address.startsWith('[') && address.endsWith(']')) address = address.slice(1, -1);
  return isIP(address) === 0 ? null : address;
}

export function isTrustedAddress(address: string | null, trusted: readonly string[]): boolean {
  if (!address) return false;
  return trusted.some((entry) => entry === address || matchesIpv4Cidr(address, entry));
}

export function resolveClientIp(
  peer: string | null | undefined,
  forwarded: string | string[] | undefined,
  trusted: readonly string[],
): string | null {
  const peerIp = normalizeAddress(peer);
  if (!peerIp) return null;

  // A direct caller cannot influence its own identity.
  if (!isTrustedAddress(peerIp, trusted)) return peerIp;

  const header = Array.isArray(forwarded) ? forwarded.join(',') : (forwarded ?? '');
  const chain = header
    .split(',')
    .map((part) => normalizeAddress(part))
    .filter((part): part is string => part !== null);

  // Walk right to left: the hop our trusted proxy appended is the closest
  // truthful statement about the peer.
  for (let index = chain.length - 1; index >= 0; index -= 1) {
    const candidate = chain[index]!;
    if (!isTrustedAddress(candidate, trusted)) return candidate;
  }
  return peerIp;
}

function matchesIpv4Cidr(address: string, entry: string): boolean {
  const slash = entry.indexOf('/');
  if (slash === -1) return false;
  const base = entry.slice(0, slash);
  const bits = Number(entry.slice(slash + 1));
  if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false;

  const value = ipv4ToInt(address);
  const network = ipv4ToInt(base);
  if (value === null || network === null) return false;
  if (bits === 0) return true;
  const mask = (0xffffffff << (32 - bits)) >>> 0;
  return (value & mask) === (network & mask);
}

function ipv4ToInt(address: string): number | null {
  const parts = address.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = value * 256 + octet;
  }
  return value >>> 0;
}
