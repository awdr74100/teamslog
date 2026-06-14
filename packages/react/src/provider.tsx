import type { Logger } from '@teams-logger/core';
import { useEffect, type ReactElement, type ReactNode } from 'react';

import { TeamsLoggerContext } from './context.js';

/** Minimal event-target surface the global-error subscription needs (defaults to `window`). */
interface GlobalErrorTarget {
  addEventListener: Window['addEventListener'];
  removeEventListener: Window['removeEventListener'];
}

/**
 * Forward uncaught `error` events and unhandled promise rejections on the target (default `window`)
 * to the logger. Returns an unsubscribe function; a no-op outside the browser. Exported so the
 * provider's effect can attach and, importantly, detach it symmetrically under React StrictMode.
 */
export function subscribeGlobalErrors(logger: Logger, target?: GlobalErrorTarget): () => void {
  const host = target ?? (typeof window === 'undefined' ? undefined : window);
  if (!host) return () => {};

  const onError = (event: ErrorEvent): void => {
    logger.error(event.error ?? event.message, { source: 'window.onerror' });
  };
  const onRejection = (event: PromiseRejectionEvent): void => {
    logger.error(event.reason, { source: 'unhandledrejection' });
  };

  host.addEventListener('error', onError as EventListener);
  host.addEventListener('unhandledrejection', onRejection as EventListener);

  return () => {
    host.removeEventListener('error', onError as EventListener);
    host.removeEventListener('unhandledrejection', onRejection as EventListener);
  };
}

export interface TeamsLoggerProviderProps {
  /** The logger created via {@link createTeamsLogger}; provided to `useTeamsLogger()`. */
  logger: Logger;
  /**
   * Also capture uncaught `window` errors and unhandled promise rejections (browser only). The
   * listeners are removed on unmount, so this is safe under React StrictMode. Defaults to true.
   */
  captureGlobalErrors?: boolean;
  children?: ReactNode;
}

/**
 * Provide a teams-logger logger to the component tree and (optionally) capture uncaught global
 * errors for its lifetime.
 */
export function TeamsLoggerProvider({
  logger,
  captureGlobalErrors = true,
  children,
}: TeamsLoggerProviderProps): ReactElement {
  useEffect(() => {
    if (!captureGlobalErrors) return undefined;
    return subscribeGlobalErrors(logger);
  }, [logger, captureGlobalErrors]);

  return <TeamsLoggerContext.Provider value={logger}>{children}</TeamsLoggerContext.Provider>;
}
