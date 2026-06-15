import {
  addImports,
  addPlugin,
  addServerHandler,
  addServerPlugin,
  createResolver,
  defineNuxtModule,
  useLogger,
} from '@nuxt/kit';
import type {
  BatchOptions,
  DedupeOptions,
  LogFields,
  LogLevel,
  RetryOptions,
} from '@teams-logger/core';
import { defu } from 'defu';

export interface ModuleOptions {
  /** Teams workflow webhook URL. */
  webhook?: string;
  /**
   * `public`: client and server both post to Teams directly (webhook ships in the client bundle —
   * fine for internal apps). `proxy`: the webhook stays server-only and the client posts to an
   * auto-registered server route instead. Proxy mode needs a server at runtime (not static).
   * Defaults to `public`.
   */
  mode?: 'public' | 'proxy';
  /** Route registered for the client transport in proxy mode. Defaults to `/api/__teams_logger`. */
  proxyRoute?: string;

  // --- Core logger options (serializable subset) ---
  enabled?: boolean;
  level?: LogLevel;
  sampleRate?: number;
  appName?: string;
  environment?: string;
  context?: LogFields;
  redact?: string[];
  batch?: BatchOptions | false;
  dedupe?: DedupeOptions | false;
  retry?: RetryOptions;
  timeoutMs?: number;
  maxQueueSize?: number;
  flushOnExit?: boolean;
  headers?: Record<string, string>;

  // --- Capture toggles ---
  /** Capture Vue/Nuxt component errors and browser `window` errors. Defaults to true. */
  captureClientErrors?: boolean;
  /** Capture Nitro request, API route and SSR render errors. Defaults to true. */
  captureServerErrors?: boolean;
  /** Capture Node `unhandledRejection` (log only). Defaults to true; skipped on edge runtimes. */
  captureUnhandledRejections?: boolean;
  /**
   * Capture Node `uncaughtException`. The process is left to crash after logging (never resumed).
   * Defaults to false.
   */
  captureUncaughtExceptions?: boolean;
  /** Attach `{ requestId, method, url }` to a per-request child logger on the server. Default true. */
  requestContext?: boolean;
}

export default defineNuxtModule<ModuleOptions>({
  meta: {
    name: '@teams-logger/nuxt',
    configKey: 'teamsLogger',
    compatibility: { nuxt: '>=3.0.0' },
  },
  defaults: {
    mode: 'public',
    proxyRoute: '/api/__teams_logger',
    captureClientErrors: true,
    captureServerErrors: true,
    captureUnhandledRejections: true,
    captureUncaughtExceptions: false,
    requestContext: true,
  },
  setup(options, nuxt) {
    const logger = useLogger('@teams-logger/nuxt');
    const resolver = createResolver(import.meta.url);

    const {
      webhook = '',
      mode = 'public',
      proxyRoute = '/api/__teams_logger',
      captureClientErrors,
      captureServerErrors,
      captureUnhandledRejections,
      captureUncaughtExceptions,
      requestContext,
      ...loggerOptions
    } = options;

    if (!webhook) {
      logger.warn('No `webhook` configured; teams-logger will be a no-op until one is set.');
    }

    // Client-visible config. The webhook is only exposed in public mode.
    nuxt.options.runtimeConfig.public.teamsLogger = defu(
      nuxt.options.runtimeConfig.public.teamsLogger,
      {
        mode,
        proxyRoute,
        webhook: mode === 'public' ? webhook : '',
        options: loggerOptions,
      },
    );

    // Server-only config; always holds the real webhook plus the server capture toggles.
    nuxt.options.runtimeConfig.teamsLogger = defu(nuxt.options.runtimeConfig.teamsLogger, {
      webhook,
      options: loggerOptions,
      captureServerErrors,
      captureUnhandledRejections,
      captureUncaughtExceptions,
      requestContext,
    });

    nuxt.options.build.transpile.push(resolver.resolve('./runtime'));

    if (captureClientErrors) {
      addPlugin({ src: resolver.resolve('./runtime/plugin.client'), mode: 'client' });
      addImports({ name: 'useTeamsLogger', from: resolver.resolve('./runtime/composables') });
    }

    if (
      captureServerErrors ||
      captureUnhandledRejections ||
      captureUncaughtExceptions ||
      requestContext
    ) {
      addServerPlugin(resolver.resolve('./runtime/server/nitro-plugin'));
    }

    if (mode === 'proxy') {
      addServerHandler({
        route: proxyRoute,
        method: 'post',
        handler: resolver.resolve('./runtime/server/proxy.post'),
      });
      // `nitro` typing drifts across @nuxt/schema versions; read it through a narrow cast.
      const nitroStatic = (nuxt.options as { nitro?: { static?: boolean } }).nitro?.static;
      if (nitroStatic) {
        logger.warn(
          "proxy mode needs a server at runtime, but the build is static; switch to mode: 'public' or deploy with a server.",
        );
      }
    }
  },
});

declare module '@nuxt/schema' {
  interface RuntimeConfig {
    teamsLogger: {
      webhook: string;
      options: Record<string, unknown>;
      captureServerErrors: boolean;
      captureUnhandledRejections: boolean;
      captureUncaughtExceptions: boolean;
      requestContext: boolean;
    };
  }
  interface PublicRuntimeConfig {
    teamsLogger: {
      mode: 'public' | 'proxy';
      proxyRoute: string;
      webhook: string;
      options: Record<string, unknown>;
    };
  }
}
