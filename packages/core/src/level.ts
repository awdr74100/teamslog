import type { LogLevel } from './types.js';

/** Level weights; a larger number is more severe. */
export const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

/** Whether `level` meets (>=) the minimum threshold `min`. */
export function meetsLevel(level: LogLevel, min: LogLevel): boolean {
  return LEVEL_WEIGHT[level] >= LEVEL_WEIGHT[min];
}
