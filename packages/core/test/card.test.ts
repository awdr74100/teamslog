import { describe, expect, it, vi } from 'vitest';

import { compactCard, defaultCard, detailedCard } from '../src/card.js';
import { createLogger } from '../src/logger.js';
import type { CardRenderer, FetchLike, LogRecord, TeamsMessage } from '../src/types.js';

function record(partial: Partial<LogRecord> = {}): LogRecord {
  return {
    level: 'error',
    message: 'boom',
    context: {},
    timestamp: Date.parse('2026-01-01T00:00:00Z'),
    error: Object.assign(new Error('boom'), { stack: 'Error: boom\n  at somewhere' }),
    ...partial,
  };
}

function mockFetch() {
  const calls: TeamsMessage[] = [];
  const fetchImpl: FetchLike = vi.fn<FetchLike>(async (_url, init) => {
    calls.push(JSON.parse(init.body) as TeamsMessage);
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => '' };
  });
  return { calls, fetchImpl };
}

describe('built-in templates', () => {
  it('defaultCard: full width with a monospace stack block', () => {
    const card = defaultCard(record(), { appName: 'app' });
    expect(card.msteams?.width).toBe('Full');
    expect(JSON.stringify(card)).toContain('Monospace');
  });

  it('compactCard: no full width and no stack block', () => {
    const card = compactCard(record(), {});
    expect(card.msteams).toBeUndefined();
    expect(JSON.stringify(card)).not.toContain('Monospace');
  });

  it('detailedCard: wraps the body in a severity-tinted container', () => {
    const card = detailedCard(record(), {});
    const container = card.body[0] as { type: string; style: string };
    expect(container.type).toBe('Container');
    expect(container.style).toBe('attention');
    expect(card.msteams?.width).toBe('Full');
  });
});

const custom: CardRenderer = (rec) => ({
  $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
  type: 'AdaptiveCard',
  version: '1.5',
  body: [{ type: 'TextBlock', text: `CUSTOM:${rec.message}` }],
});

describe('renderCard option', () => {
  it('routes records through a custom renderer', async () => {
    const { calls, fetchImpl } = mockFetch();
    const log = createLogger({
      webhook: 'https://example.com/hook',
      fetch: fetchImpl,
      renderCard: custom,
    });

    log.error(new Error('xyz'));
    await log.flush();

    expect(JSON.stringify(calls[0])).toContain('CUSTOM:xyz');
  });
});
