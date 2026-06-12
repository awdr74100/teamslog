import type { Logger } from '@teams-logger/core';
import type { InjectionKey } from 'vue';

/** Injection key the plugin provides the logger under; consumed by `useTeamsLogger()`. */
export const TEAMS_LOGGER_KEY: InjectionKey<Logger> = Symbol('teams-logger');
