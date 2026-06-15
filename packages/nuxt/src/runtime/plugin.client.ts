import { createLogger } from '@teams-logger/core';
import { defineNuxtPlugin, useRuntimeConfig } from 'nuxt/app';

import { buildLoggerOptions, type SerializableLoggerOptions } from './shared';

export default defineNuxtPlugin((nuxtApp) => {
  const cfg = useRuntimeConfig().public.teamsLogger;
  // In proxy mode the client posts to the same-origin server route; in public mode, straight to Teams.
  const target = cfg.mode === 'proxy' ? cfg.proxyRoute : cfg.webhook;
  const logger = createLogger(buildLoggerOptions(target, cfg.options as SerializableLoggerOptions));

  nuxtApp.hook('vue:error', (error, _instance, info) => {
    logger.error(error, { source: 'vue:error', info });
  });
  nuxtApp.hook('app:error', (error) => {
    logger.error(error, { source: 'nuxt:app:error' });
  });

  if (typeof window !== 'undefined') {
    window.addEventListener('error', (event) => {
      logger.error(event.error ?? event.message, { source: 'window.onerror' });
    });
    window.addEventListener('unhandledrejection', (event) => {
      logger.error(event.reason, { source: 'unhandledrejection' });
    });
  }

  return { provide: { teamsLogger: logger } };
});
