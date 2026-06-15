import type { Logger } from '@teams-logger/core';
import { useNuxtApp } from 'nuxt/app';

/**
 * Return the teams-logger logger provided by the module's client plugin. Available wherever Nuxt
 * composables are (component `setup`, other composables). Requires `captureClientErrors`
 * (default).
 */
export function useTeamsLogger(): Logger {
  return useNuxtApp().$teamsLogger as Logger;
}
