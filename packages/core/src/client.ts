import type { FetchLike, RetryOptions, TeamsMessage } from './types.js';

const DEFAULT_RETRY: Required<RetryOptions> = {
  retries: 3,
  minDelayMs: 500,
  maxDelayMs: 10_000,
};

const DEFAULT_TIMEOUT_MS = 10_000;

/**
 * Error raised when a delivery attempt fails. `retryable` indicates whether the failure is one the
 * client retries (5xx, 429, network errors, timeouts) versus a permanent one (4xx).
 */
export class TeamsDeliveryError extends Error {
  /** HTTP status code, when the failure originated from an HTTP response. */
  readonly status: number | undefined;
  /** Whether this class of failure is retried before giving up. */
  readonly retryable: boolean;

  constructor(message: string, options: { status?: number; retryable: boolean }) {
    super(message);
    this.name = 'TeamsDeliveryError';
    this.status = options.status;
    this.retryable = options.retryable;
  }
}

export interface ClientOptions {
  webhook: string;
  fetch?: FetchLike;
  retry?: RetryOptions;
  /**
   * Per-request timeout in milliseconds; defaults to 10000. On timeout the request is aborted and
   * retried.
   */
  timeoutMs?: number;
  /** Extra HTTP headers merged into the request; can override the default `content-type`. */
  headers?: Record<string, string>;
  /** Set `keepalive` on the request so it can outlive a page unload (browser flush-on-exit). */
  keepalive?: boolean;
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
    '[teams-logger] No global fetch in this runtime; pass a custom fetch implementation via options.',
  );
}

/** Compute the exponential backoff with full jitter. */
function backoffDelay(attempt: number, retry: Required<RetryOptions>): number {
  const expo = retry.minDelayMs * 2 ** attempt;
  const capped = Math.min(expo, retry.maxDelayMs);
  return Math.random() * capped;
}

/**
 * Send a message to the Teams webhook, with built-in retries.
 *
 * - 5xx, network errors and timeouts are retried with exponential backoff
 * - 429 waits according to Retry-After first
 * - 4xx (other than 429) is permanent and thrown immediately as a non-retryable
 *   {@link TeamsDeliveryError}
 *
 * Each attempt is bounded by `timeoutMs`; a hung request is aborted and retried rather than
 * blocking forever.
 */
export async function postToTeams(message: TeamsMessage, options: ClientOptions): Promise<void> {
  const fetchImpl = resolveFetch(options.fetch);
  const retry = { ...DEFAULT_RETRY, ...options.retry };
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const headers = { 'content-type': 'application/json', ...options.headers };
  const body = JSON.stringify(message);

  let lastError: unknown;

  for (let attempt = 0; attempt <= retry.retries; attempt++) {
    if (attempt > 0) {
      await sleep(backoffDelay(attempt - 1, retry));
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    timer.unref?.();

    try {
      const init = {
        method: 'POST',
        headers,
        body,
        signal: controller.signal,
      } as Parameters<FetchLike>[1];
      if (options.keepalive) init.keepalive = true;

      const res = await fetchImpl(options.webhook, init);

      if (res.ok) return;

      if (res.status === 429) {
        const retryAfter = parseRetryAfter(res.headers.get('retry-after'));
        if (retryAfter !== null) await sleep(retryAfter);
        lastError = new TeamsDeliveryError('[teams-logger] Teams responded 429 (rate limited)', {
          status: 429,
          retryable: true,
        });
        continue;
      }

      const text = await safeText(res);
      const detail = `[teams-logger] Teams responded ${res.status}: ${text.slice(0, 500)}`;
      // 4xx (other than 429) usually means the request itself is bad; retrying won't help.
      if (res.status >= 400 && res.status < 500) {
        throw new TeamsDeliveryError(detail, { status: res.status, retryable: false });
      }
      lastError = new TeamsDeliveryError(detail, { status: res.status, retryable: true });
    } catch (err) {
      // Permanent failures surface immediately; network errors and timeouts (AbortError) are retried.
      if (err instanceof TeamsDeliveryError && !err.retryable) throw err;
      lastError = err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw (
    lastError ??
    new TeamsDeliveryError('[teams-logger] Failed to send (retries exhausted)', { retryable: true })
  );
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
