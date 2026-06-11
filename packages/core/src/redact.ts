/** Sensitive field names always redacted by default (case-insensitive). */
export const DEFAULT_REDACT_KEYS = [
  'password',
  'passwd',
  'secret',
  'token',
  'accesstoken',
  'refreshtoken',
  'apikey',
  'authorization',
  'cookie',
  'creditcard',
] as const;

const REDACTED = '[REDACTED]';

/**
 * Deeply redact values whose key names match, returning a new structure (the original is left
 * untouched). Safe against circular references, and depth-limited to guard against pathological
 * input.
 */
export function redactValue(
  value: unknown,
  keys: ReadonlySet<string>,
  seen: WeakSet<object> = new WeakSet(),
  depth = 0,
): unknown {
  if (depth > 8 || value === null || typeof value !== 'object') {
    return value;
  }

  if (seen.has(value)) {
    return '[Circular]';
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, keys, seen, depth + 1));
  }

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    out[key] = keys.has(key.toLowerCase()) ? REDACTED : redactValue(val, keys, seen, depth + 1);
  }
  return out;
}

/** Merge user-configured keys with the default list into a set of lowercased keys. */
export function buildRedactKeys(extra: readonly string[] = []): Set<string> {
  const set = new Set<string>();
  for (const k of DEFAULT_REDACT_KEYS) set.add(k);
  for (const k of extra) set.add(k.toLowerCase());
  return set;
}
