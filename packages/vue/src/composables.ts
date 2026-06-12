import type { Logger } from '@teams-logger/core';
import { inject } from 'vue';

import { TEAMS_LOGGER_KEY } from './injection.js';

/**
 * Return the teams-logger logger provided by the plugin. Must be called from a component `setup`
 * (or another injection context). Throws if the plugin has not been installed.
 */
export function useTeamsLogger(): Logger {
  const logger = inject(TEAMS_LOGGER_KEY);
  if (!logger) {
    throw new Error(
      '[teams-logger] useTeamsLogger() was called before the plugin was installed. Did you forget app.use(createTeamsLogger(...))?',
    );
  }
  return logger;
}
