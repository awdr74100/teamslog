import { describe, expect, it, vi } from 'vitest';

import { postToTeams, TeamsDeliveryError } from '../src/client.js';
import type { FetchLike, TeamsMessage } from '../src/types.js';

const MESSAGE: TeamsMessage = { type: 'message', attachments: [] };

/** Build a minimal fetch response stub. */
function response(status: number, headers: Record<string, string> = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
    text: async () => '',
  };
}

// Tiny delays keep the retry/backoff tests fast.
const FAST = { retries: 3, minDelayMs: 1, maxDelayMs: 1 };

describe('postToTeams', () => {
  it('resolves on a 2xx response without retrying', async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => response(200));
    await postToTeams(MESSAGE, { webhook: 'https://hook', fetch: fetchImpl, retry: FAST });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('merges custom headers and allows overriding content-type', async () => {
    let sentHeaders: Record<string, string> = {};
    const fetchImpl = vi.fn<FetchLike>(async (_url, init) => {
      sentHeaders = init.headers;
      return response(200);
    });
    await postToTeams(MESSAGE, {
      webhook: 'https://hook',
      fetch: fetchImpl,
      retry: FAST,
      headers: { authorization: 'Bearer t', 'content-type': 'application/json; charset=utf-8' },
    });
    expect(sentHeaders['authorization']).toBe('Bearer t');
    expect(sentHeaders['content-type']).toBe('application/json; charset=utf-8');
  });

  it('sets keepalive on the request when requested', async () => {
    let sent: Parameters<FetchLike>[1] | undefined;
    const fetchImpl = vi.fn<FetchLike>(async (_url, init) => {
      sent = init;
      return response(200);
    });
    await postToTeams(MESSAGE, {
      webhook: 'https://hook',
      fetch: fetchImpl,
      retry: FAST,
      keepalive: true,
    });
    expect(sent?.keepalive).toBe(true);
  });

  it('retries on 5xx and resolves once it succeeds', async () => {
    let n = 0;
    const fetchImpl = vi.fn<FetchLike>(async () => (++n < 3 ? response(503) : response(200)));
    await postToTeams(MESSAGE, { webhook: 'https://hook', fetch: fetchImpl, retry: FAST });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('honors Retry-After on 429 then resolves', async () => {
    let n = 0;
    const fetchImpl = vi.fn<FetchLike>(async () =>
      ++n === 1 ? response(429, { 'retry-after': '0' }) : response(200),
    );
    await postToTeams(MESSAGE, { webhook: 'https://hook', fetch: fetchImpl, retry: FAST });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('throws a non-retryable TeamsDeliveryError on 4xx without retrying', async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => response(400));
    const err = await postToTeams(MESSAGE, {
      webhook: 'https://hook',
      fetch: fetchImpl,
      retry: FAST,
    }).catch((e: unknown) => e);

    expect(err).toBeInstanceOf(TeamsDeliveryError);
    expect((err as TeamsDeliveryError).status).toBe(400);
    expect((err as TeamsDeliveryError).retryable).toBe(false);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('retries network errors and throws after exhausting retries', async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => {
      throw new Error('ECONNRESET');
    });
    await expect(
      postToTeams(MESSAGE, {
        webhook: 'https://hook',
        fetch: fetchImpl,
        retry: { retries: 2, minDelayMs: 1, maxDelayMs: 1 },
      }),
    ).rejects.toThrow('ECONNRESET');
    expect(fetchImpl).toHaveBeenCalledTimes(3); // initial + 2 retries
  });

  it('aborts a hung request after the timeout and retries', async () => {
    const fetchImpl = vi.fn<FetchLike>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          );
        }),
    );
    const err = await postToTeams(MESSAGE, {
      webhook: 'https://hook',
      fetch: fetchImpl,
      retry: { retries: 1, minDelayMs: 1, maxDelayMs: 1 },
      timeoutMs: 10,
    }).catch((e: unknown) => e);

    expect(err).toBeInstanceOf(DOMException);
    expect((err as DOMException).name).toBe('AbortError');
    expect(fetchImpl).toHaveBeenCalledTimes(2); // initial + 1 retry, each timed out
  });
});
