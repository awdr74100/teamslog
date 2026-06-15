import { describe, expect, it } from 'vitest';

import { buildLoggerOptions } from '../src/runtime/shared.js';

describe('buildLoggerOptions', () => {
  it('uses the target as the webhook and stays enabled when one is set', () => {
    const opts = buildLoggerOptions('https://example.com/hook', { level: 'warn', appName: 'app' });
    expect(opts.webhook).toBe('https://example.com/hook');
    expect(opts.enabled).toBe(true);
    expect(opts.level).toBe('warn');
    expect(opts.appName).toBe('app');
  });

  it('disables the logger when there is no target', () => {
    expect(buildLoggerOptions('', {}).enabled).toBe(false);
  });

  it('respects an explicit enabled:false even with a target', () => {
    expect(buildLoggerOptions('https://example.com/hook', { enabled: false }).enabled).toBe(false);
  });
});
