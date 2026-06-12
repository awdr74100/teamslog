import type { Logger } from '@teams-logger/core';
import { inject } from 'vue';

import { TEAMSLOG_KEY } from './injection.js';

/**
 * Return the teams-logger logger provided by the plugin. Must be called from a component `setup`
 * (or another injection context). Throws if the plugin has not been installed.
 */
export function useTeamsLog(): Logger {
  const logger = inject(TEAMSLOG_KEY);
  if (!logger) {
    throw new Error(
      '[teams-logger] useTeamsLog() was called before the plugin was installed. Did you forget app.use(createTeamsLog(...))?',
    );
  }
  return logger;
}
