import { Dispatcher } from './dispatcher.js';
import { registerExitFlush } from './exit.js';
import { meetsLevel } from './level.js';
import { buildRedactKeys, redactValue } from './redact.js';
import type { Logger, LoggerOptions, LogFields, LogLevel, LogRecord } from './types.js';

function resolveEnvironment(explicit?: string): string | undefined {
  if (explicit) return explicit;
  if (typeof process !== 'undefined' && process.env?.['NODE_ENV']) {
    return process.env['NODE_ENV'];
  }
  return undefined;
}

function toError(value: unknown): { error: Error; message: string } {
  if (value instanceof Error) {
    return { error: value, message: value.message };
  }
  const message = typeof value === 'string' ? value : String(value);
  return { error: new Error(message), message };
}

/** Create a teams-logger logger. Framework adapters (vue/react/...) wrap on top of this. */
export function createLogger(options: LoggerOptions): Logger {
  const enabled = options.enabled ?? true;
  // A disabled logger never sends, so it does not need a webhook.
  if (enabled && !options.webhook) {
    throw new Error('[teams-logger] Missing required webhook URL.');
  }

  const minLevel: LogLevel = options.level ?? 'info';
  const sampleRate = options.sampleRate ?? 1;
  const environment = resolveEnvironment(options.environment);
  const redactKeys = buildRedactKeys(options.redact);

  const cardCtx: { appName?: string; environment?: string } = {};
  if (options.appName !== undefined) cardCtx.appName = options.appName;
  if (environment !== undefined) cardCtx.environment = environment;

  const dispatcher = new Dispatcher(options, cardCtx);

  if (enabled && options.flushOnExit !== false) {
    registerExitFlush(dispatcher);
  }

  function sanitize(fields: LogFields | undefined): LogFields | undefined {
    if (!fields) return undefined;
    return redactValue(fields, redactKeys) as LogFields;
  }

  function makeLogger(context: LogFields): Logger {
    const safeContext = (sanitize(context) ?? {}) as LogFields;

    function emit(
      level: LogLevel,
      message: string,
      fields: LogFields | undefined,
      error: Error | undefined,
    ): void {
      if (!enabled) return;
      if (!meetsLevel(level, minLevel)) return;

      const record: LogRecord = {
        level,
        message,
        context: safeContext,
        timestamp: Date.now(),
      };
      const safeFields = sanitize(fields);
      if (safeFields) record.fields = safeFields;
      if (error) record.error = error;

      // The error level is never sampled out, so errors are never dropped.
      if (level !== 'error' && sampleRate < 1 && Math.random() > sampleRate) {
        options.onDrop?.(record, 'sampled');
        return;
      }

      dispatcher.enqueue(record);
    }

    return {
      debug: (message, fields) => emit('debug', message, fields, undefined),
      info: (message, fields) => emit('info', message, fields, undefined),
      warn: (message, fields) => emit('warn', message, fields, undefined),
      error: (input, fields) => {
        const { error, message } = toError(input);
        emit('error', message, fields, error);
      },
      child: (childContext) => makeLogger({ ...safeContext, ...childContext }),
      flush: () => dispatcher.flush(),
    };
  }

  return makeLogger(options.context ?? {});
}
