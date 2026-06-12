import type { Logger } from '@teams-logger/core';
import type { InjectionKey } from 'vue';

/** Injection key the plugin provides the logger under; consumed by `useTeamsLog()`. */
export const TEAMSLOG_KEY: InjectionKey<Logger> = Symbol('teams-logger');
