export { createTeamsLogger, TeamsLoggerContext } from './context.js';
export { useTeamsLogger } from './use-teams-logger.js';
export { TeamsLoggerProvider, type TeamsLoggerProviderProps } from './provider.js';
export { TeamsLoggerErrorBoundary, type TeamsLoggerErrorBoundaryProps } from './error-boundary.js';

// Re-export the core surface so adapter users don't need a second import.
export { defaultCard, compactCard, detailedCard } from '@teams-logger/core';
export type {
  Logger,
  LoggerOptions,
  LogLevel,
  LogFields,
  LogRecord,
  DropReason,
  CardRenderer,
  CardRenderContext,
} from '@teams-logger/core';
