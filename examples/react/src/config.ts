import type { LogLevel } from '@teams-logger/react';

export type Template = 'default' | 'compact' | 'detailed';

export interface PlaygroundConfig {
  /** Teams workflow webhook URL. Empty until you paste yours. */
  webhook: string;
  appName: string;
  environment: string;
  level: LogLevel;
  template: Template;
}

const STORAGE_KEY = 'teams-logger-playground';

const DEFAULTS: PlaygroundConfig = {
  webhook: '',
  appName: 'react-playground',
  environment: 'development',
  level: 'debug',
  template: 'default',
};

export function loadConfig(): PlaygroundConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw
      ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<PlaygroundConfig>) }
      : { ...DEFAULTS };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveConfig(config: PlaygroundConfig): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}
