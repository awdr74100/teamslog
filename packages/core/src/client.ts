import type { FetchLike, RetryOptions, TeamsMessage } from './types.js';

const DEFAULT_RETRY: Required<RetryOptions> = {
  retries: 3,
  minDelayMs: 500,
  maxDelayMs: 10_000,
};

export interface ClientOptions {
  webhook: string;
  fetch?: FetchLike;
  retry?: RetryOptions;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolveFetch(custom?: FetchLike): FetchLike {
  if (custom) return custom;
  if (typeof globalThis.fetch === 'function') {
    return globalThis.fetch as unknown as FetchLike;
  }
  throw new Error(
    '[teamslog] No global fetch in this runtime; pass a custom fetch implementation via options.',
  );
}

/** Compute the exponential backoff with full jitter. */
function backoffDelay(attempt: number, retry: Required<RetryOptions>): number {
  const expo = retry.minDelayMs * 2 ** attempt;
  const capped = Math.min(expo, retry.maxDelayMs);
  return Math.random() * capped;
}

/**
 * Send a message to the Teams webhook, with built-in retries. - 5xx and network errors are retried
 * - 429 waits according to Retry-After first - 4xx (other than 429) is treated as non-retryable and
 * thrown
 */
export async function postToTeams(message: TeamsMessage, options: ClientOptions): Promise<void> {
  const fetchImpl = resolveFetch(options.fetch);
  const retry = { ...DEFAULT_RETRY, ...options.retry };
  const body = JSON.stringify(message);

  let lastError: unknown;

  for (let attempt = 0; attempt <= retry.retries; attempt++) {
    if (attempt > 0) {
      await sleep(backoffDelay(attempt - 1, retry));
    }

    try {
      const res = await fetchImpl(options.webhook, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
      });

      if (res.ok) return;

      if (res.status === 429) {
        const retryAfter = parseRetryAfter(res.headers.get('retry-after'));
        if (retryAfter !== null) await sleep(retryAfter);
        lastError = new Error('[teamslog] Teams responded 429 (rate limited)');
        continue;
      }

      const text = await safeText(res);
      const err = new Error(`[teamslog] Teams responded ${res.status}: ${text.slice(0, 500)}`);
      // 4xx (other than 429) usually means the request itself is bad; retrying won't help.
      if (res.status >= 400 && res.status < 500) throw err;
      lastError = err;
    } catch (err) {
      // Re-throw non-retryable errors directly.
      if (err instanceof Error && err.message.includes('Teams responded 4')) {
        throw err;
      }
      lastError = err;
    }
  }

  throw lastError ?? new Error('[teamslog] Failed to send (retries exhausted)');
}

function parseRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  if (Number.isFinite(date)) return Math.max(0, date - Date.now());
  return null;
}

async function safeText(res: { text(): Promise<string> }): Promise<string> {
  try {
    return await res.text();
  } catch {
    return '';
  }
}
