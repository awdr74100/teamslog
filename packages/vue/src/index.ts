export { createTeamsLogger } from './plugin.js';
export { useTeamsLogger } from './composables.js';
export { TEAMS_LOGGER_KEY } from './injection.js';

export type { TeamsLogger, TeamsLoggerOptions } from './types.js';

// Re-export the core logger surface so adapter users don't need a second import.
export { defaultCard, compactCard, detailedCard } from '@teams-logger/core';
export type {
  Logger,
  LoggerOptions,
  LogLevel,
  LogFields,
  CardRenderer,
  CardRenderContext,
} from '@teams-logger/core';
