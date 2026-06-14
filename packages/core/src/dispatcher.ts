import { buildMessages, defaultCard } from './card.js';
import { postToTeams, type ClientOptions } from './client.js';
import type {
  BatchOptions,
  CardRenderer,
  DedupeOptions,
  LogRecord,
  LoggerOptions,
} from './types.js';

const DEFAULT_DEDUPE: Required<DedupeOptions> = {
  windowMs: 10_000,
  maxKeys: 200,
};

const DEFAULT_BATCH: Required<BatchOptions> = {
  intervalMs: 0,
  maxSize: 10,
};

const DEFAULT_MAX_QUEUE_SIZE = 10_000;

/**
 * Handles dedupe, batching, serialized delivery and flush. All sends are chained into a single
 * promise chain, ensuring only one request is in flight at a time to respect the Teams webhook rate
 * limit.
 */
export class Dispatcher {
  private readonly buffer: LogRecord[] = [];
  private readonly seen = new Map<string, number>();
  private readonly dedupe: Required<DedupeOptions> | null;
  private readonly batch: Required<BatchOptions> | null;
  private readonly render: CardRenderer;
  private readonly maxQueueSize: number;
  /** Records currently buffered or in flight; bounded by maxQueueSize. */
  private queued = 0;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private chain: Promise<void> = Promise.resolve();

  constructor(
    private readonly options: LoggerOptions,
    private readonly cardCtx: { appName?: string; environment?: string },
  ) {
    this.dedupe = options.dedupe === false ? null : { ...DEFAULT_DEDUPE, ...options.dedupe };
    this.batch = options.batch === false ? null : { ...DEFAULT_BATCH, ...options.batch };
    this.render = options.renderCard ?? defaultCard;
    this.maxQueueSize = options.maxQueueSize ?? DEFAULT_MAX_QUEUE_SIZE;
  }

  /** Enqueue a record for delivery; returns false when dropped (deduplicated or queue full). */
  enqueue(record: LogRecord): boolean {
    if (this.dedupe && this.isDuplicate(record)) {
      this.options.onDrop?.(record, 'deduped');
      return false;
    }

    if (this.queued >= this.maxQueueSize) {
      this.options.onDrop?.(record, 'queue');
      return false;
    }

    this.queued++;
    this.buffer.push(record);

    if (!this.batch || this.buffer.length >= this.batch.maxSize) {
      this.flushBuffer();
    } else if (this.flushTimer === null && this.batch.intervalMs > 0) {
      this.flushTimer = setTimeout(() => this.flushBuffer(), this.batch.intervalMs);
      // Don't keep the Node process alive.
      this.flushTimer.unref?.();
    } else if (this.batch.intervalMs === 0) {
      this.flushBuffer();
    }

    return true;
  }

  /** Wait for all pending and in-flight requests to complete. */
  async flush(): Promise<void> {
    this.flushBuffer();
    await this.chain;
  }

  /**
   * Fire-and-forget flush for runtime exit: drains the buffer with `keepalive` sends so they can
   * survive a browser page unload. Does not await, since the document may be tearing down.
   */
  flushExit(): void {
    this.flushBuffer(true);
  }

  private isDuplicate(record: LogRecord): boolean {
    const key = `${record.level}:${record.message}:${record.error?.name ?? ''}`;
    const now = record.timestamp;
    const first = this.seen.get(key);

    if (first !== undefined && now - first < this.dedupe!.windowMs) {
      return true;
    }

    this.seen.set(key, now);
    this.evictExpired(now);
    return false;
  }

  private evictExpired(now: number): void {
    if (this.seen.size <= this.dedupe!.maxKeys) return;
    for (const [key, ts] of this.seen) {
      if (now - ts >= this.dedupe!.windowMs) this.seen.delete(key);
      if (this.seen.size <= this.dedupe!.maxKeys) break;
    }
    // Still over capacity: remove the oldest (Map preserves insertion order).
    while (this.seen.size > this.dedupe!.maxKeys) {
      const oldest = this.seen.keys().next().value;
      if (oldest === undefined) break;
      this.seen.delete(oldest);
    }
  }

  private flushBuffer(keepalive = false): void {
    if (this.flushTimer !== null) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.buffer.length === 0) return;

    const records = this.buffer.splice(0, this.buffer.length);
    this.chain = this.chain.then(() => this.send(records, keepalive));
  }

  private async send(records: LogRecord[], keepalive: boolean): Promise<void> {
    try {
      const clientOptions: ClientOptions = { webhook: this.options.webhook };
      if (this.options.fetch) clientOptions.fetch = this.options.fetch;
      if (this.options.retry) clientOptions.retry = this.options.retry;
      if (this.options.timeoutMs !== undefined) clientOptions.timeoutMs = this.options.timeoutMs;
      if (this.options.headers) clientOptions.headers = this.options.headers;
      if (keepalive) clientOptions.keepalive = true;

      // A large batch is split into several messages to stay under the Teams payload limit.
      for (const group of buildMessages(records, this.cardCtx, this.render)) {
        const message = this.options.transform
          ? this.options.transform(group.message, group.records)
          : group.message;
        await postToTeams(message, clientOptions);
      }
      this.options.onSend?.(records);
    } catch (err) {
      this.options.onError?.(err, records);
    } finally {
      this.queued -= records.length;
    }
  }
}
