import { createLogger } from '@teams-logger/core';
import type { Logger, LoggerOptions } from '@teams-logger/core';
import { createContext } from 'react';

/** React context carrying the teams-logger logger; `null` until a provider supplies one. */
export const TeamsLoggerContext = createContext<Logger | null>(null);

/**
 * Create a teams-logger logger for use with {@link TeamsLoggerProvider}. This is the core
 * `createLogger` under a brand-consistent name; create it once outside render and pass it to the
 * provider:
 *
 * ```tsx
 * const logger = createTeamsLogger({ webhook, appName: 'my-app' });
 * <TeamsLoggerProvider logger={logger}>...</TeamsLoggerProvider>;
 * ```
 */
export function createTeamsLogger(options: LoggerOptions): Logger {
  return createLogger(options);
}
