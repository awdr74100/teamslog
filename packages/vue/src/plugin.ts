import { createLogger } from '@teams-logger/core';
import type { LogFields } from '@teams-logger/core';
import type { App, ComponentPublicInstance } from 'vue';

import { TEAMS_LOGGER_KEY } from './injection.js';
import type { TeamsLogger, TeamsLoggerOptions } from './types.js';

function componentName(instance: ComponentPublicInstance | null): string | undefined {
  if (!instance) return undefined;
  // `__name` is the compiler-injected name for `<script setup>` components.
  const options = instance.$options as Record<string, unknown>;
  const name = options['name'] ?? options['__name'];
  return typeof name === 'string' ? name : undefined;
}

/**
 * Create a teams-logger logger wired into Vue. The returned object is both a {@link Logger} (so it
 * can be used directly outside components) and a Vue plugin:
 *
 * ```ts
 * const log = createTeamsLogger({ webhook, appName: 'my-app' });
 * app.use(log);
 * log.info('app started');
 * ```
 *
 * Once installed it captures component errors via `app.config.errorHandler`, optionally captures
 * uncaught window errors, and provides the logger to `useTeamsLogger()`.
 */
export function createTeamsLogger(options: TeamsLoggerOptions): TeamsLogger {
  const { captureGlobalErrors = true, globalProperty = '$log', ...loggerOptions } = options;
  const logger = createLogger(loggerOptions);

  const onWindowError = (event: ErrorEvent): void => {
    logger.error(event.error ?? event.message, { source: 'window.onerror' });
  };
  const onUnhandledRejection = (event: PromiseRejectionEvent): void => {
    logger.error(event.reason, { source: 'unhandledrejection' });
  };

  let globalHandlersAttached = false;

  const install = (app: App): void => {
    const previousErrorHandler = app.config.errorHandler;
    app.config.errorHandler = (err, instance, info) => {
      const fields: LogFields = { lifecycle: info };
      const name = componentName(instance);
      if (name) fields.component = name;
      logger.error(err, fields);
      previousErrorHandler?.(err, instance, info);
    };

    app.provide(TEAMS_LOGGER_KEY, logger);
    if (globalProperty) {
      app.config.globalProperties[globalProperty] = logger;
    }

    if (captureGlobalErrors && !globalHandlersAttached && typeof window !== 'undefined') {
      window.addEventListener('error', onWindowError);
      window.addEventListener('unhandledrejection', onUnhandledRejection);
      globalHandlersAttached = true;
    }
  };

  return Object.assign(logger, { install });
}
