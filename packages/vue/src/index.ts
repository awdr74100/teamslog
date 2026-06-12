export { createTeamsLog } from './plugin.js';
export { useTeamsLog } from './composables.js';
export { TEAMSLOG_KEY } from './injection.js';

export type { TeamsLog, TeamsLogOptions } from './types.js';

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
