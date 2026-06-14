import type { Logger } from '@teams-logger/core';
import { useContext } from 'react';

import { TeamsLoggerContext } from './context.js';

/**
 * Return the logger provided by {@link TeamsLoggerProvider}. Must be called from a component; throws
 * if no provider is mounted above it.
 */
export function useTeamsLogger(): Logger {
  const logger = useContext(TeamsLoggerContext);
  if (!logger) {
    throw new Error(
      '[teams-logger] useTeamsLogger() was called without a <TeamsLoggerProvider> above it. Did you forget to wrap your app?',
    );
  }
  return logger;
}
