import { createLogger } from '@teams-logger/core';
import type { Logger } from '@teams-logger/core';
import { defineNitroPlugin, useRuntimeConfig } from 'nitropack/runtime';

import { buildLoggerOptions, type SerializableLoggerOptions } from '../shared';

function requestId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** Log a fatal error, best-effort flush, then let the process crash as it normally would. */
function onFatal(logger: Logger, error: unknown): void {
  logger.error(error, { source: 'uncaughtException' });
  void flushThenExit(logger);
}

async function flushThenExit(logger: Logger): Promise<void> {
  try {
    await logger.flush();
  } catch {
    // Ignore flush failures during shutdown.
  }
  process.exit(1);
}

export default defineNitroPlugin((nitroApp) => {
  const cfg = useRuntimeConfig().teamsLogger;
  // One shared logger (one dispatcher: shared batching, dedupe and queue) for the whole server.
  const logger = createLogger(
    buildLoggerOptions(cfg.webhook, cfg.options as SerializableLoggerOptions),
  );

  if (cfg.captureServerErrors) {
    nitroApp.hooks.hook('error', (error, ctx) => {
      const fields: Record<string, unknown> = { source: 'nitro' };
      const event = ctx?.event;
      if (event) {
        fields['method'] = event.method;
        fields['url'] = event.path;
      }
      logger.error(error, fields);
    });
  }

  if (cfg.requestContext) {
    // Per-request child logger; child() shares the dispatcher but carries request-scoped context, so
    // it never leaks across concurrent requests.
    nitroApp.hooks.hook('request', (event) => {
      event.context['teamsLogger'] = logger.child({
        requestId: requestId(),
        method: event.method,
        url: event.path,
      });
    });
  }

  // Flush pending deliveries without blocking the response, keeping serverless functions alive until
  // the send completes (where the platform supports waitUntil).
  nitroApp.hooks.hook('afterResponse', (event) => {
    event.waitUntil?.(logger.flush());
  });

  if (cfg.captureUnhandledRejections && typeof process !== 'undefined') {
    process.on('unhandledRejection', (reason) => {
      logger.error(reason, { source: 'unhandledRejection' });
    });
  }

  if (cfg.captureUncaughtExceptions && typeof process !== 'undefined') {
    process.on('uncaughtException', (error) => onFatal(logger, error));
  }
});
