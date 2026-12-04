/**
 * Deterministic JSON used for hashing (approval payloads, audit entries).
 * Object keys are sorted recursively so two logically equal payloads always
 * produce the same digest, which is what makes an approval hash verifiable.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortDeep(value));
}

function sortDeep(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(sortDeep);
  if (value instanceof Date) return value.toISOString();
  const source = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(source).sort()) {
    const child = source[key];
    if (child === undefined) continue;
    out[key] = sortDeep(child);
  }
  return out;
}
