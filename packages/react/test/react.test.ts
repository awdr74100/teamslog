import type { FetchLike, Logger, LogFields, TeamsMessage } from '@teams-logger/core';
import { describe, expect, it, vi } from 'vitest';

import { createTeamsLogger } from '../src/context.js';
import { TeamsLoggerErrorBoundary } from '../src/error-boundary.js';
import { subscribeGlobalErrors } from '../src/provider.js';

function mockFetch() {
  const calls: TeamsMessage[] = [];
  const fetchImpl: FetchLike = vi.fn<FetchLike>(async (_url, init) => {
    calls.push(JSON.parse(init.body) as TeamsMessage);
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => '' };
  });
  return { calls, fetchImpl };
}

/** A logger whose error() records what it was given. */
function mockLogger() {
  const errors: { error: unknown; fields: LogFields | undefined }[] = [];
  const logger = {
    debug: vi.fn<Logger['debug']>(),
    info: vi.fn<Logger['info']>(),
    warn: vi.fn<Logger['warn']>(),
    error: vi.fn<Logger['error']>((error: unknown, fields?: LogFields) => {
      errors.push({ error, fields });
    }),
    child: vi.fn<Logger['child']>(),
    flush: vi.fn<Logger['flush']>(async () => {}),
  } as unknown as Logger;
  return { logger, errors };
}

/** Minimal event-target stub for exercising subscribeGlobalErrors without a real DOM. */
function fakeTarget() {
  const listeners: Record<string, Set<EventListener>> = {};
  const target = {
    addEventListener: (type: string, cb: EventListener) => {
      (listeners[type] ??= new Set()).add(cb);
    },
    removeEventListener: (type: string, cb: EventListener) => {
      listeners[type]?.delete(cb);
    },
  };
  return {
    target: target as unknown as Parameters<typeof subscribeGlobalErrors>[1],
    emit: (type: string, event: unknown) => {
      for (const cb of listeners[type] ?? []) cb(event as Event);
    },
    count: (type: string) => listeners[type]?.size ?? 0,
  };
}

describe('createTeamsLogger', () => {
  it('returns a working core logger', async () => {
    const { calls, fetchImpl } = mockFetch();
    const log = createTeamsLogger({ webhook: 'https://example.com/hook', fetch: fetchImpl });

    log.info('hello from react');
    await log.flush();

    expect(calls).toHaveLength(1);
    expect(JSON.stringify(calls[0])).toContain('hello from react');
  });
});

describe('subscribeGlobalErrors', () => {
  it('forwards window errors and rejections, then detaches on unsubscribe', () => {
    const { logger, errors } = mockLogger();
    const host = fakeTarget();

    const unsubscribe = subscribeGlobalErrors(logger, host.target);
    expect(host.count('error')).toBe(1);
    expect(host.count('unhandledrejection')).toBe(1);

    host.emit('error', { error: new Error('boom') });
    host.emit('unhandledrejection', { reason: new Error('nope') });
    expect(errors).toHaveLength(2);
    expect(errors[0]?.fields).toEqual({ source: 'window.onerror' });
    expect(errors[1]?.fields).toEqual({ source: 'unhandledrejection' });

    unsubscribe();
    expect(host.count('error')).toBe(0);
    expect(host.count('unhandledrejection')).toBe(0);
  });

  it('is a no-op when there is no target', () => {
    const { logger } = mockLogger();
    expect(() => subscribeGlobalErrors(logger)()).not.toThrow();
  });
});

describe('TeamsLoggerErrorBoundary', () => {
  it('derives error state from a thrown error', () => {
    const error = new Error('render failed');
    expect(TeamsLoggerErrorBoundary.getDerivedStateFromError(error)).toEqual({ error });
  });

  it('reports caught errors to the logger with the component stack', () => {
    const { logger, errors } = mockLogger();
    const onError = vi.fn<(...args: unknown[]) => void>();
    const boundary = new TeamsLoggerErrorBoundary({
      logger,
      onError,
      fields: { area: 'checkout' },
    });

    const error = new Error('boom');
    boundary.componentDidCatch(error, { componentStack: '\n  at Foo\n  at Bar' });

    expect(errors).toHaveLength(1);
    expect(errors[0]?.error).toBe(error);
    expect(errors[0]?.fields).toMatchObject({
      source: 'react-error-boundary',
      area: 'checkout',
      componentStack: '\n  at Foo\n  at Bar',
    });
    expect(onError).toHaveBeenCalledWith(error, { componentStack: '\n  at Foo\n  at Bar' });
  });
});
