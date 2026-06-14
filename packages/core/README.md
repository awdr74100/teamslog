# @teams-logger/core

> Framework-agnostic core that reports errors and custom logs to a Microsoft Teams workflow webhook as Adaptive Cards.

This is the transport layer behind [teams-logger](https://github.com/awdr74100/teams-logger). It builds Adaptive Cards, delivers them to a Teams **Workflow webhook**, and handles batching, retries, dedupe and redaction. Framework adapters (`@teams-logger/vue`, `@teams-logger/react`, …) wrap this package.

- **Zero runtime dependencies** — uses the native `fetch`.
- **Reliable** — serialized delivery, exponential-backoff retries (honoring `429 Retry-After`), per-request timeout, and dedupe throttling.
- **Secure by default** — configurable field redaction keeps sensitive values out of the channel.
- **Non-blocking** — logging is fire-and-forget; delivery failures never throw into your app.

## Install

```bash
pnpm add @teams-logger/core
```

Requires Node.js >= 20 (or any runtime with a global `fetch`).

## Quick start

```ts
import { createLogger } from '@teams-logger/core';

const log = createLogger({
  webhook: 'https://prod-00.westus.logic.azure.com/workflows/...', // Teams workflow webhook URL
  appName: 'checkout-service',
  level: 'info',
});

log.info('Order placed', { orderId: 'A-1024', amount: 4200 });
log.error(new Error('Payment gateway timeout'), { orderId: 'A-1024' });

// Before shutdown, wait for pending messages to flush.
await log.flush();
```

`error()` accepts an `Error` (its stack is included on the card) or a string. `child()` returns a logger that carries extra shared context:

```ts
const reqLog = log.child({ requestId: 'req-99' });
reqLog.warn('Slow response', { ms: 1800 });
```

## Options

| Option         | Type                               | Default                | Description                                                            |
| -------------- | ---------------------------------- | ---------------------- | ---------------------------------------------------------------------- |
| `webhook`      | `string`                           | —                      | Teams workflow webhook URL (**required**).                             |
| `enabled`      | `boolean`                          | `true`                 | When `false`, every call is a no-op.                                   |
| `level`        | `'debug'\|'info'\|'warn'\|'error'` | `'info'`               | Minimum level to send.                                                 |
| `sampleRate`   | `number`                           | `1`                    | Sampling rate 0–1. `error` is never sampled out.                       |
| `appName`      | `string`                           | —                      | Shown in the card title.                                               |
| `environment`  | `string`                           | `process.env.NODE_ENV` | Shown as a card fact.                                                  |
| `context`      | `Record<string, unknown>`          | —                      | Globally shared fields on every card.                                  |
| `redact`       | `string[]`                         | built-in list          | Extra field names to redact (case-insensitive).                        |
| `retry`        | `RetryOptions \| undefined`        | 3 retries              | Backoff policy (`retries`, `minDelayMs`, `maxDelayMs`).                |
| `timeoutMs`    | `number`                           | `10000`                | Per-request timeout; a hung request is aborted and retried.            |
| `batch`        | `BatchOptions \| false`            | `maxSize: 10`          | Accumulate records into one message; `false` sends each immediately.   |
| `dedupe`       | `DedupeOptions \| false`           | `windowMs: 10000`      | Drop identical records within a window; `false` to disable.            |
| `fetch`        | `FetchLike`                        | `globalThis.fetch`     | Custom fetch implementation.                                           |
| `headers`      | `Record<string, string>`           | —                      | Extra headers merged into every request; can override `content-type`.  |
| `maxQueueSize` | `number`                           | `10000`                | Cap on queued records (buffered + in-flight); excess is dropped.       |
| `flushOnExit`  | `boolean`                          | `true`                 | Auto-flush on `pagehide` (browser) / `beforeExit` (Node).              |
| `renderCard`   | `CardRenderer`                     | `defaultCard`          | Render each record into an Adaptive Card (see below).                  |
| `transform`    | `(message, records) => message`    | —                      | Customize each outgoing message before it is sent.                     |
| `onSend`       | `(records) => void`                | —                      | Called after a message is delivered.                                   |
| `onError`      | `(error, records) => void`         | —                      | Called when delivery fails after retries; receives the failed records. |
| `onDrop`       | `(record, reason) => void`         | —                      | Called when a record is dropped (`'sampled'`, `'deduped'`, `'queue'`). |

Sensitive fields such as `password`, `token`, `authorization` and `cookie` are redacted out of the box; pass `redact` to add more. Note that redaction only applies to structured `fields` and `context` — it does **not** scrub the `message` string or an error's stack trace, so avoid putting secrets there.

## Card appearance

Each record is rendered into an Adaptive Card by `renderCard`. Three templates ship in the box:

| Template       | Look                                                        |
| -------------- | ----------------------------------------------------------- |
| `defaultCard`  | Title, message, facts and a truncated stack, at full width. |
| `compactCard`  | Drops the stack block and full width for a denser feed.     |
| `detailedCard` | Severity-tinted panel and a longer stack, at full width.    |

```ts
import { createLogger, compactCard } from '@teams-logger/core';

const log = createLogger({ webhook, renderCard: compactCard });
```

For full control, pass your own `CardRenderer` — `(record, ctx) => AdaptiveCard`:

```ts
import type { CardRenderer } from '@teams-logger/core';

const renderCard: CardRenderer = (record, ctx) => ({
  $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
  type: 'AdaptiveCard',
  version: '1.5',
  body: [{ type: 'TextBlock', text: `[${record.level}] ${record.message}`, wrap: true }],
});
```

`renderCard` controls a single card; use `transform` to rewrite the whole message (e.g. a batch of cards) right before it is sent.

## License

[MIT](./LICENSE)
