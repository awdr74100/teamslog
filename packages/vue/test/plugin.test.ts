import type { FetchLike, TeamsMessage } from '@teams-logger/core';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from 'vue';

import { compactCard, createTeamsLogger, useTeamsLogger } from '../src/index.js';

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

describe('createTeamsLogger', () => {
  it('forwards Vue component errors to the core logger with lifecycle context', async () => {
    const { calls, fetchImpl } = mockFetch();
    const log = createTeamsLogger({ webhook: 'https://example.com/hook', fetch: fetchImpl });
    const app = createApp({});
    app.use(log);

    app.config.errorHandler?.(new Error('render failed'), null, 'render function');
    await log.flush();

    expect(calls).toHaveLength(1);
    const json = JSON.stringify(calls[0]);
    expect(json).toContain('render failed');
    expect(json).toContain('render function');
  });

  it('preserves a previously registered errorHandler', async () => {
    const { fetchImpl } = mockFetch();
    const log = createTeamsLogger({ webhook: 'https://example.com/hook', fetch: fetchImpl });
    const app = createApp({});
    const previous = vi.fn<(...args: unknown[]) => void>();
    app.config.errorHandler = previous;
    app.use(log);

    const err = new Error('boom');
    app.config.errorHandler?.(err, null, 'setup function');
    await log.flush();

    expect(previous).toHaveBeenCalledWith(err, null, 'setup function');
  });

  it('exposes the logger as $log by default', () => {
    const log = createTeamsLogger({ webhook: 'https://example.com/hook' });
    const app = createApp({});
    app.use(log);

    expect(app.config.globalProperties['$log']).toBe(log);
  });

  it('skips the global property when globalProperty is false', () => {
    const log = createTeamsLogger({ webhook: 'https://example.com/hook', globalProperty: false });
    const app = createApp({});
    app.use(log);

    expect(app.config.globalProperties['$log']).toBeUndefined();
  });

  it('forwards a renderCard template through to the core logger', async () => {
    const { calls, fetchImpl } = mockFetch();
    const log = createTeamsLogger({
      webhook: 'https://example.com/hook',
      fetch: fetchImpl,
      renderCard: compactCard,
    });

    log.error(new Error('boom'));
    await log.flush();

    // compactCard omits the monospace stack block.
    expect(JSON.stringify(calls[0])).not.toContain('Monospace');
  });

  it('the returned logger can be used directly outside components', async () => {
    const { calls, fetchImpl } = mockFetch();
    const log = createTeamsLogger({ webhook: 'https://example.com/hook', fetch: fetchImpl });

    log.info('hello from outside');
    await log.flush();

    expect(calls).toHaveLength(1);
    expect(JSON.stringify(calls[0])).toContain('hello from outside');
  });
});

describe('useTeamsLogger', () => {
  it('returns the installed logger from an injection context', () => {
    const log = createTeamsLogger({ webhook: 'https://example.com/hook' });
    const app = createApp({});
    app.use(log);

    const injected = app.runWithContext(() => useTeamsLogger());
    expect(injected).toBe(log);
  });

  it('throws when the plugin is not installed', () => {
    expect(() => useTeamsLogger()).toThrow('useTeamsLogger');
  });
});
