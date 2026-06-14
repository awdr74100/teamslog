/** Log level, ordered from least to most severe. */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

/** Structured fields attached to a message; rendered as the Adaptive Card's FactSet. */
export type LogFields = Record<string, unknown>;

/**
 * Why a record was dropped before delivery, reported via `onDrop`: - `sampled`: removed by
 * `sampleRate`. - `deduped`: an identical record was already sent within the dedupe window. -
 * `queue`: the delivery queue was full (`maxQueueSize`), so the record was discarded.
 */
export type DropReason = 'sampled' | 'deduped' | 'queue';

/** A single log record awaiting delivery. */
export interface LogRecord {
  level: LogLevel;
  /** Human-readable primary message. */
  message: string;
  /** When produced by error(), the original error is kept so its stack can be emitted. */
  error?: Error;
  /** Extra fields specific to this record. */
  fields?: LogFields;
  /** Shared context fields accumulated via child(). */
  context: LogFields;
  /** Time the record was created (epoch ms). */
  timestamp: number;
}

/** Retry policy (exponential backoff + jitter, honoring 429 Retry-After). */
export interface RetryOptions {
  /** Maximum number of retries; defaults to 3. */
  retries?: number;
  /** Initial backoff in milliseconds; defaults to 500. */
  minDelayMs?: number;
  /** Backoff ceiling in milliseconds; defaults to 10000. */
  maxDelayMs?: number;
}

/** Batch policy: accumulate records within a time window and send them as one message. */
export interface BatchOptions {
  /** Accumulation window in milliseconds; defaults to 0 (no wait, send each record). */
  intervalMs?: number;
  /** Send immediately once this many records accumulate; defaults to 10. */
  maxSize?: number;
}

/** Dedupe policy: send identical records only once within a window to avoid flooding the channel. */
export interface DedupeOptions {
  /** Dedupe window in milliseconds; defaults to 10000. */
  windowMs?: number;
  /** Maximum number of tracked keys (LRU cap); defaults to 200. */
  maxKeys?: number;
}

/**
 * Minimal fetch interface for injecting test doubles or a custom HTTP implementation. Compatible
 * with the standard `fetch`.
 */
export type FetchLike = (
  input: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body: string;
    signal?: AbortSignal;
    /** Set on the final flush before page unload so the request can outlive the document. */
    keepalive?: boolean;
  },
) => Promise<{
  ok: boolean;
  status: number;
  headers: { get(name: string): string | null };
  text(): Promise<string>;
}>;

/** Outer message envelope accepted by a Teams workflow webhook. */
export interface TeamsMessage {
  type: 'message';
  attachments: TeamsAttachment[];
}

export interface TeamsAttachment {
  contentType: 'application/vnd.microsoft.card.adaptive';
  contentUrl: null;
  content: AdaptiveCard;
}

/** Slimmed-down Adaptive Card structure (only the fields this package uses). */
export interface AdaptiveCard {
  $schema: 'http://adaptivecards.io/schemas/adaptive-card.json';
  type: 'AdaptiveCard';
  version: string;
  body: unknown[];
  msteams?: { width?: 'Full' };
}

/** Context passed to a {@link CardRenderer}, carrying logger-level metadata. */
export interface CardRenderContext {
  /** Application name from `LoggerOptions.appName`. */
  appName?: string;
  /** Resolved environment name (explicit or `process.env.NODE_ENV`). */
  environment?: string;
}

/**
 * Renders a single log record into an Adaptive Card. Pass one via `renderCard` to fully control the
 * card layout; the built-in `defaultCard`, `compactCard` and `detailedCard` renderers are exported
 * for reuse or as a starting point.
 */
export type CardRenderer = (record: LogRecord, ctx: CardRenderContext) => AdaptiveCard;

export interface LoggerOptions {
  /** Teams workflow webhook URL (required). */
  webhook: string;
  /** Whether logging is enabled; defaults to true. When false, every call is a no-op. */
  enabled?: boolean;
  /** Minimum level to send; records below this level are skipped. Defaults to "info". */
  level?: LogLevel;
  /** Sampling rate 0–1; defaults to 1 (send all). The error level is never sampled out. */
  sampleRate?: number;
  /** Application name, shown in the card title. */
  appName?: string;
  /** Environment name; defaults to process.env.NODE_ENV. */
  environment?: string;
  /** Globally shared context fields. */
  context?: LogFields;
  /** Field names to redact (case-insensitive); their values are replaced with [REDACTED]. */
  redact?: string[];
  /** Dedupe settings; pass false to disable. */
  dedupe?: DedupeOptions | false;
  /** Retry settings. */
  retry?: RetryOptions;
  /**
   * Per-request timeout in milliseconds; defaults to 10000. On timeout the request is aborted and
   * retried.
   */
  timeoutMs?: number;
  /** Batch settings; pass false to disable (send each record). */
  batch?: BatchOptions | false;
  /** Custom fetch implementation; defaults to globalThis.fetch. */
  fetch?: FetchLike;
  /**
   * Extra HTTP headers merged into every webhook request (e.g. when the webhook sits behind an
   * authenticating proxy). `content-type` defaults to `application/json` but can be overridden.
   */
  headers?: Record<string, string>;
  /**
   * Upper bound on records held in the delivery queue (buffered plus in-flight). Once reached, new
   * records are dropped (reported via `onDrop` with reason `queue`) to bound memory when the
   * webhook is slow or unreachable. Defaults to 10000.
   */
  maxQueueSize?: number;
  /**
   * Automatically flush buffered records when the runtime is about to exit: `pagehide` in the
   * browser (sends use `keepalive` so they survive unload) and `beforeExit` in Node. Defaults to
   * true; pass false to opt out of the global listeners.
   */
  flushOnExit?: boolean;
  /**
   * Callback invoked when delivery fails after retries are exhausted. Receives the records that
   * were not delivered, so they can be persisted or sent elsewhere.
   */
  onError?: (error: unknown, records: LogRecord[]) => void;
  /** Callback invoked after a message is sent successfully. */
  onSend?: (records: LogRecord[]) => void;
  /** Callback invoked when a record is dropped before delivery. See {@link DropReason}. */
  onDrop?: (record: LogRecord, reason: DropReason) => void;
  /**
   * Render each record into an Adaptive Card. Defaults to `defaultCard`; pass `compactCard`,
   * `detailedCard`, or your own {@link CardRenderer}. For batch-level rewriting use `transform`.
   */
  renderCard?: CardRenderer;
  /** Customize the final message before it is sent. */
  transform?: (message: TeamsMessage, records: LogRecord[]) => TeamsMessage;
}

/** Teams-logger's public logger interface. */
export interface Logger {
  debug(message: string, fields?: LogFields): void;
  info(message: string, fields?: LogFields): void;
  warn(message: string, fields?: LogFields): void;
  /** Accepts an Error or a string; an Error also carries its stack. */
  error(error: unknown, fields?: LogFields): void;
  /** Create a child logger carrying additional shared context. */
  child(context: LogFields): Logger;
  /** Wait for all pending messages to finish (e.g. call before app shutdown). */
  flush(): Promise<void>;
}
