import { describe, expect, it, vi } from 'vitest';

import { createLogger } from '../src/logger.js';
import { redactValue, buildRedactKeys } from '../src/redact.js';
import type { DropReason, FetchLike, LogRecord, TeamsMessage } from '../src/types.js';

function mockFetch() {
  const calls: TeamsMessage[] = [];
  const fetchImpl: FetchLike = vi.fn<FetchLike>(async (_url, init) => {
    calls.push(JSON.parse(init.body) as TeamsMessage);
    return {
      ok: true,
      status: 200,
      headers: { get: () => null },
      text: async () => '',
    };
  });
  return { calls, fetchImpl };
}

/** A fetch that never resolves, keeping records in flight so the queue stays full. */
const hangingFetch: FetchLike = () => new Promise(() => {});

describe('createLogger', () => {
  it('sends an info message as an Adaptive Card', async () => {
    const { calls, fetchImpl } = mockFetch();
    const log = createLogger({
      webhook: 'https://example.com/hook',
      fetch: fetchImpl,
      appName: 'test-app',
    });

    log.info('hello', { user: 'alice' });
    await log.flush();

    expect(calls).toHaveLength(1);
    const msg = calls[0]!;
    expect(msg.type).toBe('message');
    expect(msg.attachments[0]!.contentType).toBe('application/vnd.microsoft.card.adaptive');
    expect(JSON.stringify(msg)).toContain('hello');
    expect(JSON.stringify(msg)).toContain('alice');
  });

  it('skips levels below the threshold', async () => {
    const { calls, fetchImpl } = mockFetch();
    const log = createLogger({
      webhook: 'https://example.com/hook',
      fetch: fetchImpl,
      level: 'warn',
    });

    log.info('skipped');
    log.debug('skipped');
    log.warn('sent');
    await log.flush();

    expect(calls).toHaveLength(1);
  });

  it('error carries a stack and includes the error type', async () => {
    const { calls, fetchImpl } = mockFetch();
    const log = createLogger({
      webhook: 'https://example.com/hook',
      fetch: fetchImpl,
    });

    log.error(new TypeError('boom'));
    await log.flush();

    const json = JSON.stringify(calls[0]);
    expect(json).toContain('TypeError');
    expect(json).toContain('boom');
  });

  it('dedupe: identical messages within the window are sent only once', async () => {
    const { calls, fetchImpl } = mockFetch();
    const log = createLogger({
      webhook: 'https://example.com/hook',
      fetch: fetchImpl,
      dedupe: { windowMs: 10_000 },
    });

    for (let i = 0; i < 5; i++) log.error(new Error('same'));
    await log.flush();

    expect(calls).toHaveLength(1);
  });

  it('is a no-op when enabled=false', async () => {
    const { calls, fetchImpl } = mockFetch();
    const log = createLogger({
      webhook: 'https://example.com/hook',
      fetch: fetchImpl,
      enabled: false,
    });

    log.error(new Error('ignored'));
    await log.flush();

    expect(calls).toHaveLength(0);
  });

  it('batch: merges multiple records into a single message with multiple attachments', async () => {
    const { calls, fetchImpl } = mockFetch();
    const log = createLogger({
      webhook: 'https://example.com/hook',
      fetch: fetchImpl,
      batch: { maxSize: 3, intervalMs: 50 },
      dedupe: false,
    });

    log.info('a');
    log.info('b');
    log.info('c');
    await log.flush();

    expect(calls).toHaveLength(1);
    expect(calls[0]!.attachments).toHaveLength(3);
  });

  it('splits an oversized batch across multiple messages, delivering each record once', async () => {
    const { calls, fetchImpl } = mockFetch();
    const log = createLogger({
      webhook: 'https://example.com/hook',
      fetch: fetchImpl,
      batch: { maxSize: 100, intervalMs: 50 },
      dedupe: false,
    });

    const big = 'x'.repeat(5000);
    for (let i = 0; i < 10; i++) log.info(big, { i });
    await log.flush();

    expect(calls.length).toBeGreaterThan(1);
    const delivered = calls.reduce((n, msg) => n + msg.attachments.length, 0);
    expect(delivered).toBe(10);
  });

  it('reports sampled drops via onDrop, but never samples out errors', async () => {
    const { calls, fetchImpl } = mockFetch();
    const drops: DropReason[] = [];
    const log = createLogger({
      webhook: 'https://example.com/hook',
      fetch: fetchImpl,
      sampleRate: 0,
      onDrop: (_record, reason) => drops.push(reason),
    });

    log.info('dropped');
    log.error(new Error('kept'));
    await log.flush();

    expect(drops).toEqual(['sampled']);
    expect(calls).toHaveLength(1);
  });

  it('reports deduped drops via onDrop', async () => {
    const { calls, fetchImpl } = mockFetch();
    const drops: DropReason[] = [];
    const log = createLogger({
      webhook: 'https://example.com/hook',
      fetch: fetchImpl,
      dedupe: { windowMs: 10_000 },
      onDrop: (_record, reason) => drops.push(reason),
    });

    log.error(new Error('same'));
    log.error(new Error('same'));
    await log.flush();

    expect(calls).toHaveLength(1);
    expect(drops).toEqual(['deduped']);
  });

  it('drops records and reports onDrop once the queue is full', () => {
    const drops: DropReason[] = [];
    const log = createLogger({
      webhook: 'https://example.com/hook',
      // A fetch that never resolves keeps records in flight so the queue stays full.
      fetch: hangingFetch,
      dedupe: false,
      batch: false,
      maxQueueSize: 2,
      onDrop: (_record, reason) => drops.push(reason),
    });

    log.info('a');
    log.info('b');
    log.info('c');

    expect(drops).toEqual(['queue']);
  });

  it('onError receives the records that failed to deliver', async () => {
    // 400 is non-retryable, so delivery fails immediately.
    const fetchImpl = vi.fn<FetchLike>(async () => ({
      ok: false,
      status: 400,
      headers: { get: () => null },
      text: async () => 'bad request',
    }));
    let failed: LogRecord[] | undefined;
    const log = createLogger({
      webhook: 'https://example.com/hook',
      fetch: fetchImpl,
      retry: { retries: 0, minDelayMs: 1, maxDelayMs: 1 },
      dedupe: false,
      onError: (_error, records) => {
        failed = records;
      },
    });

    log.info('will fail', { id: 1 });
    await log.flush();

    expect(failed).toHaveLength(1);
    expect(failed?.[0]?.message).toBe('will fail');
  });

  it('does not require a webhook when disabled', async () => {
    const log = createLogger({ webhook: '', enabled: false });
    expect(() => log.info('noop')).not.toThrow();
    await log.flush();
  });

  it('throws when webhook is missing and the logger is enabled', () => {
    expect(() => createLogger({ webhook: '' })).toThrow('webhook');
  });
});

describe('redactValue', () => {
  it('redacts default and custom sensitive fields', () => {
    const keys = buildRedactKeys(['customSecret']);
    const out = redactValue(
      { password: 'p', token: 't', customSecret: 'x', keep: 'ok' },
      keys,
    ) as Record<string, unknown>;

    expect(out['password']).toBe('[REDACTED]');
    expect(out['token']).toBe('[REDACTED]');
    expect(out['customSecret']).toBe('[REDACTED]');
    expect(out['keep']).toBe('ok');
  });

  it('is safe against circular references', () => {
    const obj: Record<string, unknown> = { a: 1 };
    obj['self'] = obj;
    const out = redactValue(obj, buildRedactKeys()) as Record<string, unknown>;
    expect(out['a']).toBe(1);
    expect(out['self']).toBe('[Circular]');
  });
});
